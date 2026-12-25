// 앱을 연 주소 처리 — 초대 링크, 비밀번호 재설정 메일, 만료된 메일 링크. 간편 로그인에서 돌아온 주소는 authService 가 직접 받는다.
// 점검: node scripts/check-auth.mjs
import AsyncStorage from '@react-native-async-storage/async-storage';
import { tellTop } from '../../components/Toast';
import { keepInvite } from '../team/stores/pendingInviteStore';
import { LINK_EXPIRED } from './authErrors';
import { socialPending } from './services/authService';
import { useAuthStore } from './stores/authStore';

const DONE_KEY = 'kickday.link';
/** 주소에는 로그인 토큰이 들어 있어 그대로 적지 않는다 */
const mark = (url: string) => String([...url].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381));
/** 쿼리든 프래그먼트든 — Supabase는 둘 다 쓴다 */
const param = (url: string, key: string) => {
  const raw = url.match(new RegExp(`[#?&]${key}=([^&#]*)`))?.[1].replace(/\+/g, ' ');
  try { return raw && decodeURIComponent(raw); } catch { return raw; }
};

/** first: 앱을 켜면서 받은 주소. 안드로이드는 최근 앱에서 다시 열 때 예전 주소를 또 준다 — 이미 끝낸 메일 링크면 넘어간다 */
export async function handleIncomingUrl(url: string | null, first = false) {
  if (!url) return;
  const code = param(url, 'code');
  if (/(^|\/)join\/?\?/.test(url)) return void (code && keepInvite(code));
  if (!/auth-callback/.test(url) || socialPending()) return;
  if (first && (await AsyncStorage.getItem(DONE_KEY).catch(() => null)) === mark(url)) return;

  let done = true;
  if (param(url, 'error') || param(url, 'error_code')) {
    // 만료됐거나 이미 쓴 메일 링크는 type=recovery 없이 오류만 달고 돌아온다. 간편 로그인은 state 를 달고 온다
    if (param(url, 'state')) return;
    if (useAuthStore.getState().recovery === 'ready') tellTop(LINK_EXPIRED); // 하던 재설정은 그대로 둔다
    else useAuthStore.setState({ notice: LINK_EXPIRED });
  } else if (param(url, 'type') === 'recovery') done = await useAuthStore.getState().startRecovery(url);
  else if (code || param(url, 'access_token')) useAuthStore.setState({ notice: '로그인을 끝내지 못했어요. 다시 눌러 주세요' }); // 로그인 창이 떠 있는 사이 앱이 꺼졌다
  if (done) void AsyncStorage.setItem(DONE_KEY, mark(url)).catch(() => {});
}
