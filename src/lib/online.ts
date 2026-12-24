// 인터넷 연결 상태 한 곳. 새 패키지 없이 supabase 로 나가는 모든 요청(onlineFetch)의 성공·실패로 안다.
// 요청이 실패해도 서버를 한 번 더 두드려 보고(probe) 정말 닿지 않을 때만 오프라인으로 본다.
// 점검: node scripts/check-offline.mjs
import { AppState } from 'react-native';
import { create } from 'zustand';

export const OFFLINE_MESSAGE = '인터넷에 연결되지 않아 보내지 못했어요. 연결되면 다시 눌러 주세요.';
const RETRY_MS = 15_000;
const PROBE_TIMEOUT_MS = 5_000;

export const useOnline = create(() => ({ online: true }));
const isOnline = () => useOnline.getState().online;

let timer: ReturnType<typeof setInterval> | undefined;
function setOnline(online: boolean) {
  if (online === isOnline()) return;
  clearInterval(timer);
  if (!online) timer = setInterval(() => void probe(), RETRY_MS);
  useOnline.setState({ online });
}

let probing: Promise<boolean> | null = null;
/** 서버에 닿는지 지금 확인한다. 어떤 응답이든 오면 연결된 것이다 */
export function probe(): Promise<boolean> {
  probing ??= (async () => {
    const ctl = new AbortController();
    const stop = setTimeout(() => ctl.abort(), PROBE_TIMEOUT_MS);
    try {
      await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/health`, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' }, signal: ctl.signal });
      setOnline(true);
    } catch {
      setOnline(false);
    } finally {
      clearTimeout(stop);
      probing = null;
    }
    return isOnline();
  })();
  return probing;
}

/** 자료를 바꾸는 요청 — 로그인(auth)은 막지 않는다 */
const isWrite = (url: string, method: string) => !/^(GET|HEAD)$/i.test(method) && /\/(rest|functions)\/v1\//.test(url);

/** supabase 클라이언트가 쓰는 fetch. 오프라인이면 저장을 보내지 않는다 — 언제 도착할지 모르는 저장을 남기지 않게 */
export const onlineFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!isOnline() && isWrite(url, init?.method ?? 'GET') && !(await probe())) throw new Error(OFFLINE_MESSAGE);
  try {
    const res = await fetch(input, init);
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
