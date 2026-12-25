import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { forgetLogin, loginTrouble, retryRefresh, storedUserId, supabase } from '../../../lib/supabase';
import { errorText } from '../../../lib/useLock';
import { tellTop } from '../../../components/Toast';
import { askingLogin, loginAsked, useHandoff } from '../../../lib/handoff';
import { refresh } from '../../../lib/online';
import { LINK_EXPIRED, LOGIN_EXPIRED, LOGIN_LOST, LOGIN_OLD, OFFLINE, RECOVERY_LOST, type UNDELETED } from '../authErrors';
import { completeRecovery, currentSession, signOut as signOutService, updatePassword as updatePasswordService } from '../services/authService';

/** 비밀번호를 바꾸던 계정 — 끝내기 전에 앱이 꺼져도 다시 열면 재설정 화면부터 나온다 */
const RECOVERY_KEY = 'kickday.recovery';
/** RECOVERY_KEY 에 계정 대신 적는 값: 로그아웃했다. 기기에 남은 로그인이 누구 것이든 들이지 않는다 */
const NOBODY = 'signed-out';

interface AuthState {
  session: Session | null;
  initialized: boolean;
  /** 로그인은 돼 있지만 연결이 끊겨 확인하지 못했다 — 로그아웃한 것이 아니므로 로그인 화면으로 보내지 않는다 (시안 71) */
  unreachable: boolean;
  /** unreachable 인 까닭이 연결이 아니라 기기 저장소다 (휴대폰 잠금 등) */
  locked: boolean;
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
  /** 로그아웃했지만 기기에 로그인 정보가 남아 있다. 지우거나 다시 로그인할 때까지 로그인 화면이 까닭과 다시 지우기를 보여 준다 (notice 와 달리 화면을 옮겨도 남는다) */
  undeleted: keyof typeof UNDELETED | null;
  retryErase: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  let changes = 0; // 세션이 바뀐 횟수 — 확인하는 사이 바뀌었으면 늦은 답 대신 알림으로 받은 세션(latest)을 쓴다
  let latest: Session | null = null;
  /**
   * 재설정하던 계정(RECOVERY_KEY). 있는 동안은 다른 계정의 로그인을 앱에 들이지 않는다 — 기기에 남아 있던 만료 세션이
   * 저장 중이나 다시 연결될 때, 앱을 다시 켤 때 갱신되어 그 계정의 홈이 열리지 않게. 로그아웃하면 NOBODY 로 바꾼다.
   * 비밀번호를 다 바꿨거나 사용자가 직접 로그인하면 푼다. undefined = 아직 안 읽음
   */
  let target: string | null | undefined;
  let missed = false; // 링크를 확인하는 동안 대상이 아닌 로그인이 섰다. 링크의 계정일 수 있어 결과가 나온 뒤 정한다
  const DONE = { recovery: null, recoveryFor: null };
  /** 지우지 못하면 빈 값으로 덮는다 — 옛 표식이 다음 로그인을 막지 않게 */
  const dropMark = () => AsyncStorage.removeItem(RECOVERY_KEY).then(() => AsyncStorage.getItem(RECOVERY_KEY)).then((left) => { if (left) throw left; }).catch(() => AsyncStorage.setItem(RECOVERY_KEY, '')).catch(() => {});
  const forget = () => {
    target = null;
    void dropMark();
  };
  const aim = async (id: string) => {
    target = id;
    await AsyncStorage.setItem(RECOVERY_KEY, id).catch(() => {});
  };
  const stranger = (id: string | null | undefined) => !!target && !!id && id !== target;
  /** 사용자가 로그인·가입의 답을 기다리는 중 */
  const loggingIn = () => loginAsked() && useHandoff.getState().asking !== 'recovery';
  /**
   * 앱에서 먼저 내보내고 기기의 로그인을 지운다. 지워진 것을 확인해야 표식(RECOVERY_KEY)을 뗀다 — 못 지웠으면 NOBODY 로 적어 두고 다음에 켤 때 다시 막고 지운다.
   * 켜져 있는 동안은 target 이 계속 막는다(갱신하던 답이 늦게 와도). reason: 로그인 화면이 보여 줄 까닭
   */
  const shutOut = async (reason: string | null) => {
    const was = target;
    set({ ...DONE, session: null, lastUserId: null, initialized: true, unreachable: false, ...(reason === RECOVERY_LOST && { notice: reason }) });
    const erased = await forgetLogin().then(() => true, () => false);
    if (target !== was) return; // 그사이 직접 로그인했다
    if (erased) {
      // 본문은 남고 열쇠만 지웠다 — 다시 켤 때 고장으로 알리지 않고 마저 지우게 표식을 남긴다
      await (loginTrouble() ? aim(NOBODY) : dropMark());
      return set({ undeleted: null, notice: reason });
    }
    // 재설정하던 계정의 표시(계정 번호)는 그 계정을 막지 못한다. NOBODY 가 적힌 것을 읽어야만 막았다고 말한다
    await aim(NOBODY);
    const marked = (await AsyncStorage.getItem(RECOVERY_KEY).catch(() => null)) === NOBODY;
    if (target === NOBODY) set({ undeleted: loginTrouble() === 'stuck' ? 'old' : marked ? 'barred' : 'open', notice: reason === RECOVERY_LOST ? reason : null }); // 못 지웠으면 '로그아웃했어요'라고 하지 않는다
  };
  /** 저장된 로그인을 쓰지 못한 까닭을 로그인 화면에 알린다 */
  const trouble = () => ({ lost: { notice: LOGIN_LOST, undeleted: null }, old: { notice: LOGIN_OLD, undeleted: null }, stuck: { undeleted: 'old' as const } })[loginTrouble() ?? ('' as 'lost')];
  const stopRecovery = () => shutOut(RECOVERY_LOST); // 확인한 계정이 아니다. 재설정 화면이 닫히므로 로그인 화면이 보여 준다
  /** 재설정하던 계정의 로그인이면 재설정 화면부터 이어 간다 */
  const resume = (session: Session | null) =>
    !get().recovery && target && session?.user.id === target ? { recovery: 'ready' as const, recoveryFor: target } : {};

  const checkSession = async () => {
    const seen = changes;
    try {
      if (target === undefined) {
        // 표식을 읽지 못하면 막아야 할 로그인인지 모른다 — 들이지 않고 '다시 시도'(시안 71)로 둔다
        const kept = await AsyncStorage.getItem(RECOVERY_KEY).catch(() => undefined);
        if (kept === undefined && target === undefined) return set({ initialized: true, unreachable: true, locked: true });
        if (target === undefined) target = kept || null;
      }
      const checking = () => get().recovery === 'checking';
      if (target === NOBODY && !checking() && !loggingIn()) return await shutOut(null);
      const stored = await storedUserId();
      // 끊겨 있으면 SDK 는 만료된 로그인이 누구 것인지 말해 주지 않는다 — 갱신되기 전에 기기에 적힌 것으로 막는다
      if (stranger(stored) && !checking() && !loggingIn()) return await shutOut(target === NOBODY ? null : RECOVERY_LOST);
      if (get().lastUserId === undefined) set({ lastUserId: stranger(stored) ? null : stored });
      if (get().unreachable) retryRefresh();
      const { data, error } = await supabase.auth.getSession();
      const session = seen === changes ? data.session : latest;
      if (stranger(session?.user.id)) {
        if (checking()) missed = true;
        else await shutOut(target === NOBODY ? null : RECOVERY_LOST);
        return set({ initialized: true });
      }
      set({ session, initialized: true, unreachable: !session && isAuthRetryableFetchError(error), locked: false, ...(!session && trouble()), ...resume(session) });
    } catch {
      set({ initialized: true, unreachable: !get().session, locked: true }); // 저장소가 답하지 않았다. 로그아웃한 것이 아니다
    }
  };
  void checkSession();

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return; // 첫 상태는 checkSession 이 연결 실패와 로그아웃을 나눠서 정한다
    changes++;
    latest = session;
    if (event !== 'SIGNED_OUT' && target === undefined) return; // 대상을 읽기 전 — 곧 checkSession 이 latest 로 정한다
    if (event === 'SIGNED_IN' && loggingIn()) forget();
    const expired = event === 'SIGNED_OUT' && target !== NOBODY && refresh.refused; // 사용자가 나간 것이 아니다 — 까닭을 알린다
    if (event === 'SIGNED_OUT' && target !== NOBODY) forget(); // 로그아웃 버튼이면 signOut 이 지워진 것을 확인하고 뗀다
    if (stranger(session?.user.id)) {
      if (get().recovery === 'checking') missed = true;
      else void shutOut(target === NOBODY ? null : RECOVERY_LOST);
      return;
    }
    set({
      session, initialized: true, unreachable: false, lastUserId: session?.user.id ?? null,
      ...(session ? { notice: null, undeleted: null, ...resume(session) } : { ...DONE, ...(expired && { notice: LOGIN_EXPIRED }) }),
    });
  });

  return {
    session: null,
    initialized: false,
    unreachable: false,
    locked: false,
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
          set({ session, unreachable: false, lastUserId: id, recovery: 'ready', recoveryFor: id, undeleted: null });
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

    undeleted: null,
    signOut: async () => {
      await aim(NOBODY); // 먼저 적는다 — 지우지 못했거나 도중에 앱이 꺼져도 다시 켤 때 로그인되지 않게
      const { serverRevoked } = await signOutService();
      await shutOut(serverRevoked ? null : '이 기기에서는 로그아웃했어요. 연결이 끊겨 다른 기기의 로그인은 그대로예요');
    },
    retryErase: async () => {
      if (loginAsked() || !get().undeleted) return;
      await shutOut(null);
      tellTop(get().undeleted ? '아직 지우지 못했어요. 잠시 뒤 다시 시도해 주세요' : '이 기기에 남은 로그인 정보를 지웠어요');
    },
  };
});
