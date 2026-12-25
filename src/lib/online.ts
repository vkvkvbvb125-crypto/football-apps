// 인터넷 연결 상태 한 곳. 새 패키지 없이 supabase 로 나가는 모든 요청(onlineFetch)의 성공·실패로 안다.
// 요청이 실패해도 서버를 한 번 더 두드려 보고(probe) 정말 닿지 않을 때만 오프라인으로 본다.
// 점검: node scripts/check-offline.mjs
import { AppState } from 'react-native';
import { create } from 'zustand';

export const OFFLINE_MESSAGE = '인터넷에 연결되지 않아 보내지 못했어요. 연결되면 다시 눌러 주세요.';
const RETRY_MS = 15_000;
const PROBE_TIMEOUT_MS = [5_000, 10_000]; // 답이 늦는 것만으로는 끊긴 것이 아니다 — 더 길게 한 번 더 기다려 본다

export const useOnline = create(() => ({ online: true }));
const isOnline = () => useOnline.getState().online;

let timer: ReturnType<typeof setInterval> | undefined;
function setOnline(online: boolean) {
  if (online === isOnline()) return;
  clearInterval(timer);
  if (!online) timer = setInterval(() => void probe(), RETRY_MS);
  useOnline.setState({ online });
}

/** 서버가 답한 횟수 */
let answers = 0;
let probing: Promise<boolean> | null = null;
/** 서버에 닿는지 지금 확인한다. 어떤 응답이든 오면 연결된 것이다 */
export function probe(): Promise<boolean> {
  probing ??= (async () => {
    const seen = answers;
    for (const wait of PROBE_TIMEOUT_MS) {
      const ctl = new AbortController();
      const stop = setTimeout(() => ctl.abort(), wait);
      try {
        await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' }, signal: ctl.signal });
        setOnline(true);
        return true;
      } catch {
        if (answers !== seen) return isOnline(); // 기다리는 사이 다른 요청이 답을 받았다
        if (!ctl.signal.aborted || !isOnline()) break; // 바로 실패했거나 이미 끊긴 상태면 더 기다리지 않는다
      } finally {
        clearTimeout(stop);
      }
    }
    setOnline(false);
    return false;
  })().finally(() => { probing = null; });
  return probing;
}

/** 자료를 바꾸는 요청 — 로그인(auth)은 막지 않는다 */
const isWrite = (url: string, method: string) => !/^(GET|HEAD)$/i.test(method) && /\/(rest|functions)\/v1\//.test(url);

/** 로그인·가입·로그아웃 요청 — 답이 끝내 없으면 끊는다. 멈춘 요청 하나가 다음 로그인을 계속 막거나(askingLogin) 한참 뒤에 로그인시키지 않게 */
const isLogin = (url: string) => /\/auth\/v1\/(token\?grant_type=(password|pkce)|verify|user|signup|logout)\b|\/functions\/v1\/(kakao|naver)-login\b/.test(url);
const LOGIN_TIMEOUT_MS = 20_000;

/** 로그인 유지(토큰 갱신). 답이 없으면 끊는다 — 멈춘 갱신 하나를 supabase-js 가 끝없이 기다려 연결이 돌아와도 못 들어가지 않게 */
const isRefresh = (url: string) => /\/auth\/v1\/token\?grant_type=refresh_token\b/.test(url);
const REFRESH_TIMEOUT_MS = 15_000;
/** 마지막 갱신을 서버가 거절했다 — 로그인 화면이 까닭을 말할지 정한다 */
export const refresh = { refused: false };
/** 인증 서버가 '이 로그인은 더 이어 갈 수 없다'고 판정한 답. 모두 400 이다 (supabase/auth internal/tokens/service.go). 예전 판은 코드 없이 문장만 온다 */
const REFUSED = ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_banned'];
const refusal = (status: number, body: any) =>
  status === 400 && ([body?.error_code, body?.code].some((c) => REFUSED.includes(c)) || /^Invalid Refresh Token/.test(body?.message ?? body?.msg ?? body?.error_description ?? ''));
/** 새 로그인으로 저장해도 되는 답 — 하나라도 빠지면 supabase-js 는 있던 로그인을 지우거나 못 쓰는 값으로 덮는다 */
const renewed = (body: any) =>
  /^[\w-]+\.[\w-]+\.[\w-]+$/.test(body?.access_token) && !!body.refresh_token && typeof body.refresh_token === 'string' && body.expires_in > 0 && !!body.user?.id && typeof body.user.id === 'string';
/** supabase-js 는 500번대 말고는 모두 거절로 알고 로그인을 지운다 — 온전한 새 로그인도 인증 서버의 거절도 아닌 답(와이파이 로그인 페이지, 중간에서 막힘, 429)은 503 으로 바꿔 넘긴다 */
async function refreshFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  refresh.refused = false;
  const res = await loginFetch(input, init, REFRESH_TIMEOUT_MS);
  const text = await res.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { /* 우리 서버의 답이 아니다 */ }
  refresh.refused = refusal(res.status, body);
  if (refresh.refused || (res.ok && renewed(body))) return new Response(text, { status: res.status, headers: res.headers });
  return new Response(null, { status: 503 });
}

/** 비밀번호 변경(PUT /user)에 실려야 하는 토큰. 확인한 계정의 것이 아니면 요청을 내보내지 않는다 — supabase-js 는 보내는 순간의 세션을 다시 읽는다 */
export const passwordFor: { token: string | null; refused: boolean } = { token: null, refused: false };

/**
 * 본문까지 제한 시간 안에 다 받은 답만 넘긴다. 중단을 무시하는 요청이어도 시간이 되면 끝나고,
 * 그 뒤에 온 답은 버린다 — supabase-js 는 답을 받으면 곧바로 세션을 바꾼다.
 */
async function loginFetch(input: RequestInfo | URL, init?: RequestInit, limit = LOGIN_TIMEOUT_MS): Promise<Response> {
  const ctl = new AbortController();
  let stop: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    stop = setTimeout(() => { reject(new Error('Network request failed: login timeout')); ctl.abort(); }, limit);
  });
  const whole = async () => {
    const res = await fetch(input, { ...init, signal: ctl.signal });
    return new Response((await res.text()) || null, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
  try {
    return await Promise.race([whole(), late]);
  } finally {
    clearTimeout(stop);
  }
}

/** supabase 클라이언트가 쓰는 fetch. 오프라인이면 저장을 보내지 않는다 — 언제 도착할지 모르는 저장을 남기지 않게 */
export const onlineFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (/\/auth\/v1\/user\b/.test(url) && init?.method === 'PUT' && new Headers(init.headers).get('authorization') !== `Bearer ${passwordFor.token}`) {
    passwordFor.refused = true;
    throw new Error('password change for another account');
  }
  if (!isOnline() && isWrite(url, init?.method ?? 'GET') && !(await probe())) throw new Error(OFFLINE_MESSAGE);
  try {
    const res = await (isRefresh(url) ? refreshFetch(input, init) : isLogin(url) ? loginFetch(input, init) : fetch(input, init));
    answers++;
    setOnline(true);
    return res;
  } catch (err) {
    if (!init?.signal?.aborted) void probe();
    throw err;
  }
};

AppState.addEventListener('change', (s) => {
  if (s === 'active' && !isOnline()) void probe();
});
