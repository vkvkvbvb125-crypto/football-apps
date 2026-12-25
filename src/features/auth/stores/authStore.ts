import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { storedUserId, supabase } from '../../../lib/supabase';
import { errorText } from '../../../lib/useLock';
import { tellTop } from '../../../components/Toast';
import { askingLogin, loginAsked } from '../../../lib/handoff';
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
  let changes = 0; // 세션이 바뀐 횟수 — 확인하는 사이 바뀌었으면 늦은 답 대신 알림으로 받은 세션을 쓴다
  const checkSession = async () => {
    const seen = changes;
    try {
      const [{ data, error }, changing] = await Promise.all([supabase.auth.getSession(), AsyncStorage.getItem(RECOVERY_KEY).catch(() => null)]);
      const session = seen === changes ? data.session : get().session;
      const unreachable = !session && isAuthRetryableFetchError(error);
      const swapped = lost(session) && !unreachable;
      // 다른 계정 것으로 남은 표시도 지운다 — 나중에 그 계정으로 로그인했을 때 되살아나지 않게
      if (swapped || (changing && !get().recovery && !unreachable && changing !== session?.user.id)) forget();
      set((s) => ({
        session, initialized: true, unreachable,
        ...(swapped && DONE),
        ...(!s.recovery && changing && changing === session?.user.id && { recovery: 'ready' as const, recoveryFor: changing }),
      }));
    } catch {
      set({ initialized: true });
    }
  };
  const DONE = { recovery: null, recoveryFor: null };
  const forget = () => void AsyncStorage.removeItem(RECOVERY_KEY).catch(() => {});
  /** 확인한 계정이 아니어서 재설정을 멈춘다. 앱과 supabase 의 로그인이 서로 다르면 둘 다 로그아웃한다 — 앞 계정의 홈을 다른 계정의 로그인으로 열지 않게 */
  const stopRecovery = async () => {
    const now = await currentSession().catch(() => undefined);
    const agree = now !== undefined && now?.user.id === get().session?.user.id;
    if (!agree) await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    forget();
    set({ ...DONE, notice: RECOVERY_LOST, ...(!agree && { session: null, lastUserId: null }) }); // 재설정 화면이 닫히므로 다음 화면이 보여 준다
  };
  /** 새 비밀번호를 기다리는데 로그인이 그 계정의 것이 아니다 */
  const lost = (session: Session | null) => get().recovery === 'ready' && session?.user.id !== get().recoveryFor;
  void checkSession();
  void storedUserId().then((lastUserId) => set({ lastUserId }));

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return; // 첫 상태는 checkSession 이 연결 실패와 로그아웃을 나눠서 정한다
    changes++;
    const swapped = lost(session);
    const over = swapped || event === 'SIGNED_OUT';
    if (over) forget();
    set({ ...(over && DONE), session, initialized: true, unreachable: false, lastUserId: session?.user.id ?? null, ...(session && { notice: swapped ? RECOVERY_LOST : null }) });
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
        set({ recovery: 'checking', recoveryFor: null });
        try {
          const id = await completeRecovery(url);
          await AsyncStorage.setItem(RECOVERY_KEY, id).catch(() => {});
          // 링크의 계정, supabase 의 로그인, 앱이 아는 로그인이 모두 같을 때만 새 비밀번호를 받는다
          if ((await currentSession())?.user.id !== id || get().session?.user.id !== id) throw new Error(RECOVERY_LOST);
          set({ recovery: 'ready', recoveryFor: id });
          return true;
        } catch (err) {
          const notice = errorText(err, LINK_EXPIRED);
          if (notice === RECOVERY_LOST) await stopRecovery();
          else {
            // 앱을 켜면서 받은 링크가 실패했다 — 전에 확인해 둔 재설정이 있으면 이어 간다
            const kept = await AsyncStorage.getItem(RECOVERY_KEY).catch(() => null);
            if (kept && kept === get().session?.user.id) {
              set({ recovery: 'ready', recoveryFor: kept });
              tellTop(notice);
            } else set({ recovery: null, notice });
          }
          return notice !== OFFLINE;
        }
      });
    },

    finishRecovery: async (newPassword) => {
      await askingLogin('recovery', async () => {
        const { recovery, recoveryFor, session } = get();
        try {
          if (recovery !== 'ready' || !recoveryFor || session?.user.id !== recoveryFor) throw new Error(RECOVERY_LOST);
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
      // 로그아웃 자체는 이미 끝났다(SIGNED_OUT 이 세션을 비운다). 여기서는 못 한 것만 알린다
      if (!serverRevoked) set({ notice: '이 기기에서는 로그아웃했어요. 연결이 끊겨 다른 기기의 로그인은 그대로예요' });
    },
  };
});
