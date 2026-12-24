import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { storedUserId, supabase } from '../../../lib/supabase';
import { errorText } from '../../../lib/useLock';
import { LINK_EXPIRED, OFFLINE } from '../authErrors';
import { completeRecovery, signOut as signOutService, updatePassword as updatePasswordService } from '../services/authService';

/** 비밀번호를 바꾸던 계정 — 끝내기 전에 앱이 꺼져도 다시 열면 재설정 화면부터 나온다 */
const RECOVERY_KEY = 'kickday.recovery';

interface AuthState {
  session: Session | null;
  initialized: boolean;
  /** 로그인은 돼 있지만 연결이 끊겨 확인하지 못했다 — 로그아웃한 것이 아니므로 로그인 화면으로 보내지 않는다 (시안 71) */
  unreachable: boolean;
  /** 연결이 없어 세션을 확인하지 못하는 동안, 기기에 남은 로그인이 누구 것인지. undefined = 아직 안 읽음 */
  lastUserId: string | null | undefined;
  /** 로그인 상태를 다시 확인한다 */
  checkSession: () => Promise<void>;
  /** 화면 밖에서 생긴 안내(링크 만료, 로그아웃 결과) — 다음에 뜨는 로그인 화면이 보여 준다 */
  notice: string | null;

  /**
   * 비밀번호 재설정 링크로 들어온 상태.
   *
   * 링크를 처리하면 세션이 서므로 평소 규칙대로면 바로 홈으로 가버린다. 그러면 정작
   * 비밀번호를 바꿀 기회가 없다 — 확인하는 동안(checking)부터 다 바꿀 때까지 앱 화면을 열지 않는다.
   */
  recovery: 'checking' | 'ready' | null;
  /** 링크를 처리했으면 true. 연결이 끊겨 확인하지 못했으면 false — 같은 링크를 다시 쓸 수 있다 */
  startRecovery: (url: string) => Promise<boolean>;
  /** 새 비밀번호를 저장하고 앱으로 들어간다. 실패하면 던진다 */
  finishRecovery: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => {
  const checkSession = async () => {
    try {
      const [{ data, error }, changing] = await Promise.all([supabase.auth.getSession(), AsyncStorage.getItem(RECOVERY_KEY).catch(() => null)]);
      set((s) => ({
        session: data.session, initialized: true, unreachable: !data.session && isAuthRetryableFetchError(error),
        recovery: s.recovery ?? (changing && changing === data.session?.user.id ? 'ready' : null),
      }));
    } catch {
      set({ initialized: true });
    }
  };
  void checkSession();
  void storedUserId().then((lastUserId) => set({ lastUserId }));

  const endRecovery = () => {
    void AsyncStorage.removeItem(RECOVERY_KEY).catch(() => {});
    set({ recovery: null });
  };

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return; // 첫 상태는 checkSession 이 연결 실패와 로그아웃을 나눠서 정한다
    set({ session, initialized: true, unreachable: false, lastUserId: session?.user.id ?? null, ...(session && { notice: null }) });
    if (event === 'SIGNED_OUT') endRecovery();
  });

  return {
    session: null,
    initialized: false,
    unreachable: false,
    lastUserId: undefined,
    checkSession,
    notice: null,
    recovery: null,

    startRecovery: async (url) => {
      set({ recovery: 'checking' });
      try {
        await AsyncStorage.setItem(RECOVERY_KEY, await completeRecovery(url)).catch(() => {});
        set({ recovery: 'ready' });
        return true;
      } catch (err) {
        const notice = errorText(err, LINK_EXPIRED);
        set({ recovery: null, notice });
        return notice !== OFFLINE;
      }
    },

    finishRecovery: async (newPassword) => {
      await updatePasswordService(newPassword);
      endRecovery();
    },

    signOut: async () => {
      const { serverRevoked } = await signOutService();
      // 로그아웃 자체는 이미 끝났다(SIGNED_OUT 이 세션을 비운다). 여기서는 못 한 것만 알린다
      if (!serverRevoked) set({ notice: '이 기기에서는 로그아웃했어요. 연결이 끊겨 다른 기기의 로그인은 그대로예요' });
    },
  };
});
