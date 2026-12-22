// 생체인증 잠금: 이미 저장된 세션을 앱을 열 때 Face ID·지문으로 한 번 확인한다(새 로그인 수단이 아니다).
// 켜짐 여부는 이 기기 AsyncStorage에만 둔다. 기본값 꺼짐.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { supabase } from '../../../lib/supabase';
import { clearPushToken } from '../../notifications/services/pushService';
import { gateAfterPrompt, gateOnLaunch } from '../biometricGate';

const KEY = 'futsalclub:biometric_lock';
/** 개발 모드 StrictMode의 이중 effect에도 프롬프트가 두 번 뜨지 않게 */
let launchChecked = false;

/** 하드웨어가 있고 생체가 등록돼 있어야 쓸 수 있다 (웹은 늘 false) */
async function biometricAvailable() {
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

/**
 * 잠금을 못 풀었을 때 이 기기 세션만 지운다(scope local — 다른 기기 로그인은 그대로).
 * 세션을 남겨 두고 로그인 화면만 보여주면 저장소에 토큰이 살아 있는 채라, 안전한 쪽으로 지운다.
 * 푸시 토큰도 떼서 로그인 화면 뒤로 그 계정 알림이 오지 않게 한다(실패해도 로그아웃은 진행).
 */
async function dropLocalSession() {
  const userId = (await supabase.auth.getSession()).data.session?.user.id;
  if (userId) await Promise.race([clearPushToken(userId).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}

interface BiometricState {
  /** 앱 시작 시 잠금 확인이 끝났는지 — 끝나기 전엔 어떤 화면도 세션을 쓰지 않는다 */
  unlocked: boolean;
  enabled: boolean;
  available: boolean;
  /** 앱 시작 때 딱 한 번. 생체인증은 한 번만 띄우고 실패하면 다시 묻지 않는다 */
  checkOnLaunch: (hasSession: boolean) => Promise<void>;
  setEnabled: (on: boolean) => Promise<void>;
}

export const useBiometricStore = create<BiometricState>((set) => ({
  unlocked: false,
  enabled: false,
  available: false,

  checkOnLaunch: async (hasSession) => {
    if (launchChecked) return;
    launchChecked = true;
    const [stored, available] = await Promise.all([AsyncStorage.getItem(KEY).catch(() => null), biometricAvailable()]);
    const enabled = stored === 'true';
    set({ enabled, available });
    let gate = gateOnLaunch(hasSession, enabled, available);
    if (gate === 'prompt') {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: '킥데이 잠금 해제',
        cancelLabel: '다른 방법으로 로그인',
      }).catch(() => ({ success: false }));
      gate = gateAfterPrompt(result.success);
    }
    if (gate === 'signOut') await dropLocalSession();
    set({ unlocked: true });
  },

  setEnabled: async (on) => {
    // 켤 때는 지금 한 번 확인한다 — 기기 주인이 아닌 사람이 켜 두는 일, 켰는데 안 되는 일을 막는다
    if (on) {
      const { success } = await LocalAuthentication.authenticateAsync({ promptMessage: '생체인증 잠금 켜기' }).catch(() => ({
        success: false,
      }));
      if (!success) return;
    }
    await AsyncStorage.setItem(KEY, on ? 'true' : 'false');
    set({ enabled: on });
  },
}));
