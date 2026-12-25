import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { onlineFetch, useOnline } from './online';
import { sessionStore, sessionTrouble } from './sessionStore';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY 환경변수가 없습니다. .env 파일을 확인하세요.'
  );
}

// supabase-js 의 기본값과 같은 이름이다 — 바꾸면 모두 로그아웃된다
const AUTH_KEY = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
/** 기기에 남아 있는 로그인의 계정 번호. 로그아웃하거나 서버가 로그인을 거절하면 supabase-js 가 지운다. 저장소가 답하지 않으면 던진다 — 로그인이 없는 것과 다르다 */
export const storedUserId = async (): Promise<string | null> => {
  const stored = await sessionStore.getItem(AUTH_KEY);
  try {
    return JSON.parse(stored ?? 'null')?.user?.id ?? null;
  } catch {
    return null;
  }
};
/** 저장된 로그인을 쓰지 못하는 까닭. 없으면 null */
export const loginTrouble = () => sessionTrouble(AUTH_KEY);

/** 이 기기의 로그인을 지운다. SDK 의 signOut 은 만료된 채 끊겨 있으면 지우지 않고 오류만 준다. SDK 는 세션을 늘 저장소에서 읽고, 갱신 중에 지워졌으면 받은 토큰을 버린다.
 * 지워진 것을 다시 읽어 확인하고, 남아 있거나 읽지 못하면 던진다 */
export const forgetLogin = async () => {
  await sessionStore.removeItem(AUTH_KEY);
  if (await sessionStore.getItem(AUTH_KEY)) throw new Error('login still stored');
};

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: sessionStore,
    storageKey: AUTH_KEY,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: { fetch: onlineFetch },
});

/** supabase-js 는 갱신에 실패하면 60초 동안 서버에 묻지 않고 그 실패를 되풀이한다. 다시 시도를 눌렀거나 연결이 돌아왔으면 바로 다시 묻게 한다
 * ponytail: SDK 안쪽 값(auth-js 2.110)이다. 이름이 바뀌면 예전처럼 최대 60초 늦을 뿐이다 — 점검: check-auth-relaunch */
export const retryRefresh = () => { (supabase.auth as unknown as { lastRefreshFailure: null }).lastRefreshFailure = null; };
// SDK 는 구독할 때마다 첫 상태(INITIAL_SESSION)를 알리려고 저장소를 읽는데, 저장소가 답하지 않으면 그 오류를 아무도 잡지 않는다.
// 첫 상태는 authStore 의 checkSession 이 정하고 이 알림은 앱도 SDK 도 쓰지 않으므로 끈다. SDK 안쪽 이름(auth-js 2.110)이다 — 점검: check-auth-relaunch
(supabase.auth as unknown as { _emitInitialSession: () => Promise<void> })._emitInitialSession = async () => {};
useOnline.subscribe((now, prev) => {
  if (!now.online || prev.online) return;
  retryRefresh();
  supabase.auth.getSession().catch(() => {}); // 끊긴 사이 만료됐으면 여기서 갱신된다
});

// 앱이 백그라운드로 가면 토큰 자동 갱신을 멈추고, 포그라운드로 돌아오면 재개 (Supabase RN 권장 패턴)
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
