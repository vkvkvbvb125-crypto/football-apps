import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { forgetLogin, storedUserId, supabase } from '../../../lib/supabase';
import { errorText } from '../../../lib/useLock';
import { tellTop } from '../../../components/Toast';
import { askingLogin, loginAsked, useHandoff } from '../../../lib/handoff';
import { LINK_EXPIRED, OFFLINE, RECOVERY_LOST } from '../authErrors';
import { completeRecovery, currentSession, signOut as signOutService, updatePassword as updatePasswordService } from '../services/authService';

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
  /** 링크로 확인한, 비밀번호를 바꿀 계정. 지금 로그인과 다르면 바꾸지 않는다 */
  recoveryFor: string | null;
  /** 링크를 처리했으면 true. 연결이 끊겼거나 다른 로그인을 기다리느라 확인하지 못했으면 false — 같은 링크를 다시 쓸 수 있다 */
  startRecovery: (url: string) => Promise<boolean>;
  /** 새 비밀번호를 저장하고 앱으로 들어간다. 실패하면 던진다 */
  finishRecovery: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  let changes = 0; // 세션이 바뀐 횟수 — 확인하는 사이 바뀌었으면 늦은 답 대신 알림으로 받은 세션(latest)을 쓴다
  let latest: Session | null = null;
  /**
   * 재설정하던 계정(RECOVERY_KEY). 있는 동안은 다른 계정의 로그인을 앱에 들이지 않는다 — 기기에 남아 있던 만료 세션이
   * 저장 중이나 다시 연결될 때, 앱을 다시 켤 때 갱신되어 그 계정의 홈이 열리지 않게. 다 바꿨거나, 로그아웃했거나,
   * 사용자가 직접 로그인하면 푼다. undefined = 아직 안 읽음
   */
  let target: string | null | undefined;
  let missed = false; // 링크를 확인하는 동안 대상이 아닌 로그인이 섰다. 링크의 계정일 수 있어 결과가 나온 뒤 정한다
  const DONE = { recovery: null, recoveryFor: null };
  const forget = () => {
    target = null;
    void AsyncStorage.removeItem(RECOVERY_KEY).catch(() => {});
  };
  const aim = async (id: string) => {
    target = id;
    await AsyncStorage.setItem(RECOVERY_KEY, id).catch(() => {});
  };
  const stranger = (id: string | null | undefined) => !!target && !!id && id !== target;
  /** 사용자가 로그인·가입의 답을 기다리는 중 */
  const loggingIn = () => loginAsked() && useHandoff.getState().asking !== 'recovery';
  /** 확인한 계정이 아니어서 재설정을 멈춘다. 앱에서 먼저 내보내고 기기의 로그인도 지운다. 지우지 못했으면 RECOVERY_KEY 를 남겨 다음에 켤 때 다시 막는다 */
  const stopRecovery = async () => {
    const was = target;
    set({ ...DONE, session: null, lastUserId: null, initialized: true, unreachable: false, notice: RECOVERY_LOST }); // 재설정 화면이 닫히므로 로그인 화면이 보여 준다
    try {
      await forgetLogin();
      if (!(await storedUserId()) && target === was) await AsyncStorage.removeItem(RECOVERY_KEY); // 지워진 것을 확인했다. 켜져 있는 동안은 target 이 계속 막는다
    } catch {}
  };
  /** 재설정하던 계정의 로그인이면 재설정 화면부터 이어 간다 */
  const resume = (session: Session | null) =>
    !get().recovery && target && session?.user.id === target ? { recovery: 'ready' as const, recoveryFor: target } : {};

  const checkSession = async () => {
    const seen = changes;
    try {
      const kept = await AsyncStorage.getItem(RECOVERY_KEY).catch(() => null);
      if (target === undefined) target = kept;
      const checking = () => get().recovery === 'checking';
      const stored = await storedUserId();
      // 끊겨 있으면 SDK 는 만료된 로그인이 누구 것인지 말해 주지 않는다 — 갱신되기 전에 기기에 적힌 것으로 막는다
      if (stranger(stored) && !checking() && !loggingIn()) await stopRecovery();
      else if (get().lastUserId === undefined) set({ lastUserId: stranger(stored) ? null : stored });
      const { data, error } = await supabase.auth.getSession();
      const session = seen === changes ? data.session : latest;
      if (stranger(session?.user.id)) {
        if (checking()) missed = true;
        else await stopRecovery();
        return set({ initialized: true });
      }
      set({ session, initialized: true, unreachable: !session && isAuthRetryableFetchError(error), ...resume(session) });
    } catch {
      set({ initialized: true });
    }
  };
  void checkSession();

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return; // 첫 상태는 checkSession 이 연결 실패와 로그아웃을 나눠서 정한다
    changes++;
    latest = session;
    if (event === 'SIGNED_OUT') forget(); // 기기에서 지워진 것이 확인됐다
    else if (target === undefined) return; // 대상을 읽기 전 — 곧 checkSession 이 latest 로 정한다
    if (event === 'SIGNED_IN' && loggingIn()) forget();
    if (stranger(session?.user.id)) {
      if (get().recovery === 'checking') missed = true;
      else void stopRecovery();
      return;
    }
    set({
      session, initialized: true, unreachable: false, lastUserId: session?.user.id ?? null,
      ...(session ? { notice: null, ...resume(session) } : DONE),
    });
  });

  return {
    session: null,
    initialized: false,
    unreachable: false,
    lastUserId: undefined,
    checkSession,
    notice: null,
    recovery: null,
    recoveryFor: null,

    startRecovery: async (url) => {
      if (get().recovery === 'ready' && !loginAsked()) {
        tellTop('이미 새 비밀번호를 정하고 있어요. 이 화면에서 마저 바꿔 주세요');
        return false;
      }
      if (loginAsked()) {
        tellTop('다른 로그인을 확인하고 있어요. 끝난 뒤 메일의 링크를 다시 눌러 주세요');
        return false;
      }
      return askingLogin('recovery', async () => {
        missed = false;
        set({ recovery: 'checking', recoveryFor: null });
        try {
          const opened = await completeRecovery(url);
          const id = opened.user.id;
          await aim(id);
          // 링크의 계정과 supabase 의 로그인이 같을 때만 새 비밀번호를 받는다. 끊겨서 모르면 저장할 때 다시 확인한다
          const session = await currentSession().catch(() => opened);
          if (session?.user.id !== id) throw new Error(RECOVERY_LOST);
          set({ session, unreachable: false, lastUserId: id, recovery: 'ready', recoveryFor: id });
          return true;
        } catch (err) {
          const notice = errorText(err, LINK_EXPIRED);
          if (notice === RECOVERY_LOST || missed) await stopRecovery();
          else if (target && target === get().session?.user.id) {
            // 앱을 켜면서 받은 링크가 실패했다 — 전에 확인해 둔 재설정을 이어 간다
            set({ recovery: 'ready', recoveryFor: target });
            tellTop(notice);
          } else set({ recovery: null, notice });
          return notice !== OFFLINE;
        }
      });
    },

    finishRecovery: async (newPassword) => {
      await askingLogin('recovery', async () => {
        const { recovery, recoveryFor, session } = get();
        try {
          // 세션이 비어 있으면 끊겨서 모르는 것이다 — updatePassword 가 supabase 의 로그인으로 확인한다
          if (recovery !== 'ready' || !recoveryFor || (session && session.user.id !== recoveryFor)) throw new Error(RECOVERY_LOST);
          await updatePasswordService(newPassword, recoveryFor);
        } catch (err) {
          if ((err as Error).message === RECOVERY_LOST) await stopRecovery();
          throw err;
        }
        forget();
        set(DONE);
      });
    },

    signOut: async () => {
      const { serverRevoked } = await signOutService();
      // 보통은 SIGNED_OUT 이 이미 비웠다. 만료된 채 끊겨 있으면 SDK 가 알리지 않는다
      if (get().session || get().recovery || get().unreachable) {
        forget();
        set({ ...DONE, session: null, lastUserId: null, unreachable: false });
      }
      if (!serverRevoked) set({ notice: '이 기기에서는 로그아웃했어요. 연결이 끊겨 다른 기기의 로그인은 그대로예요' });
    },
  };
});
