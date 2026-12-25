import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { onlineFetch } from './online';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY 환경변수가 없습니다. .env 파일을 확인하세요.'
  );
}

// supabase-js 의 기본값과 같은 이름이다 — 바꾸면 모두 로그아웃된다
const AUTH_KEY = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
/** 기기에 남아 있는 로그인의 계정 번호. 로그아웃하거나 서버가 로그인을 거절하면 supabase-js 가 지운다 */
export const storedUserId = async (): Promise<string | null> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(AUTH_KEY)) ?? 'null')?.user?.id ?? null;
  } catch {
    return null;
  }
};

/** 이 기기의 로그인을 지운다. SDK 의 signOut 은 만료된 채 끊겨 있으면 지우지 않고 오류만 준다. SDK 는 세션을 늘 저장소에서 읽고, 갱신 중에 지워졌으면 받은 토큰을 버린다.
 * 지워진 것을 다시 읽어 확인하고, 남아 있거나 읽지 못하면 던진다 */
export const forgetLogin = async () => {
  await AsyncStorage.removeItem(AUTH_KEY);
  if (await AsyncStorage.getItem(AUTH_KEY)) throw new Error('login still stored');
};

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    storageKey: AUTH_KEY,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: { fetch: onlineFetch },
});

// 앱이 백그라운드로 가면 토큰 자동 갱신을 멈추고, 포그라운드로 돌아오면 재개 (Supabase RN 권장 패턴)
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
