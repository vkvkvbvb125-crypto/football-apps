import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import * as Crypto from 'expo-crypto';
import { forgetLogin, supabase } from '../../../lib/supabase';
import { askingLogin } from '../../../lib/handoff';
import { passwordFor } from '../../../lib/online';
import { authError, isOffline, LINK_EXPIRED, OFFLINE, RECOVERY_LOST } from '../authErrors';
import { EMAIL_CONFIRM_REDIRECT, PASSWORD_RESET_REDIRECT, signUpMetadata } from '../authRedirects';

// 웹에서 팝업으로 열린 카카오 인증 창이 리다이렉트 완료를 opener 창에 알리기 위해 필요 (네이티브에서는 no-op)
WebBrowser.maybeCompleteAuthSession();

const KAKAO_REST_API_KEY = process.env.EXPO_PUBLIC_KAKAO_REST_API_KEY;
const NAVER_CLIENT_ID = process.env.EXPO_PUBLIC_NAVER_CLIENT_ID;
const redirectTo = Linking.createURL('auth-callback');

/** OAuth state — 맞히면 남의 code를 끼워 넣을 수 있으니 암호학적 난수로 만든다(128비트, hex) */
function randomState() {
  return Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/*
  가입 확인 메일만 **웹 주소로** 받는다.

  ⚠ 위의 redirectTo(`kickday://auth-callback`)를 쓰면 안 되는 이유:
    커스텀 스킴이라 **브라우저가 열 수 있는 주소가 아니다.** 폰에서 메일을 열면 앱이
    열리지만 **데스크톱에서 열면 흰 화면**이다. 확인 처리 자체는 그 전에 Supabase가
    끝내므로 계정은 확인되지만, 사용자 눈에는 「가입했는데 아무 일도 안 일어났다」다.
    2026-09-16에 실제로 겪었고, 심사자가 데스크톱에서 누르면 같은 것을 본다.

  ⚠ **위 상수를 통째로 바꾸면 안 된다.** redirectTo는 카카오·네이버·구글의
    등록된 redirect_uri이기도 하다(아래 105·155·189행). 그쪽은 각 제공자 콘솔에
    등록된 값이라 앱에서 바꾸면 로그인이 깨진다. **이 한 줄만 갈라낸다.**

  ⚠ 비밀번호 재설정(passwordResetRedirectTo)은 **안 바꿨다.** 같은 흰 화면 문제가
    있지만 모양이 다르다 — 재설정은 링크의 토큰으로 **앱이 세션을 세워야** 해서
    (completeRecovery) 웹 페이지가 대신 끝낼 수 없다. 따로 다룬다.

  ⚠ **값 자체는 `../authRedirects`에 있다.** 여기 두면 스크립트가 못 읽는다 —
    이 파일은 expo-linking·supabase를 import해서 node에서 안 열린다. 시험용 재발송이
    같은 redirect를 넘겨야 해서 import 없는 파일로 갈라 뒀다(2026-09-18).
*/
const emailConfirmRedirectTo = EMAIL_CONFIRM_REDIRECT;

/**
 * 네이버에 넘기는 콜백 주소.
 *
 * 네이버는 Callback URL로 http/https만 받는다. 앱(kickday://)은 등록 자체가 안 되므로
 * 실기기에서는 https 중계 페이지(web/auth/naver/index.html)를 거쳐 앱 스킴으로 돌아온다.
 * 웹에서는 지금 열려 있는 주소가 이미 http라 중계가 필요 없다.
 *
 * ⚠ 이 두 주소는 네이버 개발자센터 Callback URL에 모두 등록되어 있어야 한다.
 */
const naverRedirectUri = Platform.OS === 'web' ? redirectTo : 'https://kickday.app/auth/naver';

/**
 * 카카오에 넘기는 콜백 주소 — 네이버와 같은 이유·같은 방식이다.
 *
 * 카카오 콘솔의 Redirect URI도 http/https만 받는다. 예전엔 kickday://auth-callback을
 * 직접 넘겨서 콘솔에 등록이 안 되거나(KOE006) Android에서 앱으로 돌아오지 않았다.
 * 실기기에서는 https 중계 페이지(web/auth/kakao/index.html)를 거쳐 앱 스킴으로 돌아온다.
 *
 * ⚠ 이 두 주소는 카카오 개발자 콘솔 [카카오 로그인 > Redirect URI]에 모두 등록되어 있어야 한다.
 */
const kakaoRedirectUri = Platform.OS === 'web' ? redirectTo : 'https://kickday.app/auth/kakao';

/**
 * Edge Function 오류를 읽을 수 있는 문구로 바꾼다.
 *
 * supabase-js는 함수가 4xx/5xx를 주면 "Edge Function returned a non-2xx status code"만 던진다.
 * 정작 함수는 본문에 사유를 담아 보내는데(네이버 토큰 교환 실패 같은) 그게 통째로 버려져서,
 * 화면에도 로그에도 원인이 남지 않았다. 응답 본문을 꺼내 붙인다.
 */
async function functionError(err: unknown): Promise<Error> {
  const res = (err as { context?: Response }).context;
  if (res && typeof res.json === 'function') {
    try {
      const body = await res.json();
      // detail은 문자열일 때도, 공급자가 준 객체일 때도 있다
      const detail =
        typeof body?.detail === 'string'
          ? body.detail
          : body?.detail?.error_description ?? body?.detail?.error ?? null;
      const message = [body?.error, detail].filter(Boolean).join(' — ');
      if (message) return new Error(message);
    } catch {
      // 본문이 JSON이 아니면 원래 오류를 그대로 쓴다
    }
  }
  return err instanceof Error ? err : new Error(String(err));
}

/**
 * 비밀번호 재설정 링크가 돌아올 곳 — 요청한 그 환경으로 돌아온다.
 *
 * 한때 웹에서 요청해도 앱 스킴(kickday://)을 쓰도록 고정했었는데, 그러면 PC에서는
 * 링크를 눌러도 그 스킴을 아는 앱이 없어 빈 화면만 남는다. 개발 중 확인할 방법이 사라진다.
 *
 * Linking.createURL은 실행 환경에 맞는 주소를 만들어준다:
 *   웹        http://localhost:8082/auth-callback   → 그 브라우저에서 바로 이어진다
 *   Expo Go   exp://192.168.x.x:8081/--/auth-callback
 *   설치된 앱  kickday://auth-callback
 *
 * 실사용에서는 사용자가 폰 앱에서 요청하므로 앱 스킴이 박힌다.
 */
/*
  ⚠ **2026-09-19에 https로 바꿨다.** 위 주석은 `redirectTo`(앱 스킴)를 쓰던 시절의
    근거이고, 그때는 「개발 중 확인할 방법」이 이유였다. 실사용에서 갈린 것은 다른
    자리였다 — **데스크톱에서 메일을 열면 흰 화면**이었다(커스텀 스킴은 브라우저가
    못 연다). 폰에서는 앱이 열리므로 **폰만 보면 멀쩡해 보인다.**

  이제 https 페이지가 받아서 프래그먼트를 `kickday://auth-callback`으로 넘긴다.
  앱이 받는 주소는 결국 같으므로 completeRecovery 쪽은 안 바뀐다.
  ⚠ 이 주소는 Supabase의 **Redirect URLs 허용목록**에 있어야 한다(2026-09-19에 등록).
    없으면 오류가 아니라 **조용히 Site URL로 떨어진다.**
*/
const passwordResetRedirectTo = PASSWORD_RESET_REDIRECT;

/** edge function이 돌려준 token_hash로 실제 Supabase 세션을 발급받는다 — 웹/네이티브 공통 마지막 단계 */
async function verifyWithTokenHash(tokenHash: string) {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  if (error) throw error;
  if (!data.session) throw new Error('no session');
  return data.session;
}

/** 간편 로그인 창이 떠 있는 동안 — 돌아오는 주소를 앱의 링크 처리(incomingUrl)가 메일 링크로 오해하지 않게 */
let waiting = 0; // 요청마다 하나씩 세고 각자 푼다 — 앞 요청의 늦은 정리가 다음 요청을 풀지 않게
export const socialPending = () => waiting > 0;

/** 간편 로그인 창을 열고 돌아온 값을 받는다. 닫았거나 동의하지 않았을 때만 null, 나머지는 던진다 */
async function askProvider(url: string): Promise<Record<string, string> | null> {
  waiting++;
  try {
    // 브라우저가 돌아오길 기다리는 주소는 앱 스킴이다 — 중계 페이지가 https로 받아 kickday://로 넘긴다
    const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
    if (result.type === 'cancel' || result.type === 'dismiss') return null;
    if (result.type !== 'success') throw new Error(`browser ${result.type}`);
    const { params, errorCode } = QueryParams.getQueryParams(result.url);
    if ([params.error, errorCode].includes('access_denied')) return null;
    if (params.type === 'recovery') throw new Error('recovery link'); // 기다리는 사이 누른 재설정 링크 — 그 계정으로 로그인시키지 않는다
    if (params.error || errorCode) throw new Error(params.error_description || params.error || errorCode!);
    return params;
  } finally {
    // 주소가 바뀌었다는 알림이 이 응답보다 조금 늦게 올 수 있다
    setTimeout(() => { waiting--; }, 1000);
  }
}

/** 받은 code 를 우리 함수로 보내 로그인한다 — 카카오·네이버 공통 */
async function exchange(fn: 'kakao-login' | 'naver-login', authUrl: string, state: string, redirect_uri: string) {
  const params = await askProvider(authUrl);
  if (!params) return null;
  // 콜백에서 돌아온 state가 보낸 값과 같아야 받는다(CSRF·남이 보낸 code 주입 방지)
  if (params.state !== state) throw new Error('state mismatch');
  if (!params.code) throw new Error('no code');
  // 토큰 교환의 redirect_uri는 인가 때 쓴 값과 글자 하나까지 같아야 한다
  const { data, error } = await supabase.functions.invoke(fn, { body: { code: params.code, state, redirect_uri } });
  if (error) throw isOffline(error) ? error : await functionError(error);
  if (!data?.token_hash) throw new Error('no token_hash');
  return verifyWithTokenHash(data.token_hash);
}

/**
 * 카카오 — 브라우저로 카카오 인가 페이지를 연다(웹·네이티브 공통).
 *
 * ponytail: 네이티브 카카오 SDK(@react-native-seoul/kakao-login, 앱-투-앱 로그인)는
 * 이 브랜치에 넣지 않았다 — 새 네이티브 의존성·app.json 플러그인·네이티브 앱 키·prebuild가
 * 필요하다. 넣을 때는 kakao-login 함수도 access_token 입력을 받게 같이 바꿔야 한다
 * (feature/nav-and-announcements에 그 판이 있다).
 * Supabase 내장 Kakao provider는 account_email 스코프를 강제로 포함시켜서
 * (비즈 인증 없이는 카카오 콘솔에서 설정 자체가 불가능) 직접 카카오와 인가 코드를 교환한다.
 */
function signInWithKakao() {
  const state = randomState();
  const query = new URLSearchParams({ response_type: 'code', client_id: KAKAO_REST_API_KEY!, redirect_uri: kakaoRedirectUri, scope: 'profile_nickname profile_image', state });
  return exchange('kakao-login', `https://kauth.kakao.com/oauth/authorize?${query}`, state, kakaoRedirectUri);
}

/**
 * 네이버 — Supabase 내장 provider가 아니라 카카오와 같은 방식으로 직접 처리한다.
 * 동작 조건: EXPO_PUBLIC_NAVER_CLIENT_ID(.env) + naver-login 함수 배포 + NAVER_CLIENT_ID/NAVER_CLIENT_SECRET 시크릿.
 */
function signInWithNaver() {
  const state = randomState();
  const query = new URLSearchParams({ response_type: 'code', client_id: NAVER_CLIENT_ID!, redirect_uri: naverRedirectUri, state });
  return exchange('naver-login', `https://nid.naver.com/oauth2.0/authorize?${query}`, state, naverRedirectUri);
}

/** 구글 — Supabase 내장 OAuth. 대시보드의 Authentication > Providers 에서 켜면 동작한다. 애플은 iOS 단계에서 같은 길로 붙인다 */
async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  const params = await askProvider(data.url!);
  // 설정에 따라 토큰이 바로 오거나 코드로 온다 — 둘 다 받는다
  if (!params) return null;
  const session = await openSession(params);
  if (!session) throw new Error('no session');
  return session;
}

async function openSession({ access_token, refresh_token, code }: Record<string, string>) {
  if (!code && !(access_token && refresh_token)) return null;
  const { data, error } = code ? await supabase.auth.exchangeCodeForSession(code) : await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw error;
  return data.session;
}

export type Social = 'kakao' | 'naver' | 'google';
const START = { kakao: signInWithKakao, naver: signInWithNaver, google: signInWithGoogle };
export const SOCIAL_NAME: Record<Social, string> = { kakao: '카카오', naver: '네이버', google: 'Google' };

/** 로그인했으면 true, 사용자가 창을 닫거나 동의하지 않았으면 false. 실패하면 할 일을 적어 던진다 */
export async function signInWithSocial(provider: Social): Promise<boolean> {
  try {
    return !!(await askingLogin(provider, START[provider]));
  } catch (err) {
    if (isOffline(err)) throw new Error(OFFLINE);
    console.warn('[auth]', provider, err instanceof Error ? err.message : String(err));
    throw new Error(`${SOCIAL_NAME[provider]}로 로그인하지 못했어요. 잠시 뒤 다시 시도하거나 이메일로 로그인해 주세요`);
  }
}

let google: boolean | undefined;
/** 기다리지 않고 지금 아는 것. sure 가 false 면 구글을 아직 묻지 못했다 — 화면은 늦게 나올 버튼의 자리를 비워 둔다 */
export const knownSocials = () => ({
  list: [KAKAO_REST_API_KEY && 'kakao', NAVER_CLIENT_ID && 'naver', google && 'google'].filter((x): x is Social => !!x),
  sure: google !== undefined,
});
/** 지금 쓸 수 있는 간편 로그인만. 카카오·네이버는 앱 키가 들어 있을 때, 구글은 서버에서 켜져 있을 때 (서버에 묻지 못했으면 빼고, 다음에 다시 묻는다) */
export async function readySocials(): Promise<Social[]> {
  if (google === undefined) {
    const on = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' } })
      .then(async (r) => (r.ok ? (await r.json())?.external?.google : undefined)).catch(() => undefined);
    if (typeof on === 'boolean') google = on;
  }
  return knownSocials().list;
}

/** 이메일 + 비밀번호 로그인 */
export async function signInWithPassword(email: string, password: string) {
  const { error } = await askingLogin('email', () => supabase.auth.signInWithPassword({ email: email.trim(), password }));
  if (error) throw authError(error, '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요');
}

/**
 * 이메일 회원가입.
 *
 * Supabase 프로젝트에서 이메일 확인이 켜져 있으면 session이 null로 온다 —
 * 그건 실패가 아니라 "메일함을 확인하라"는 뜻이라 호출부가 구분할 수 있게 알려준다.
 */
export async function signUpWithPassword(email: string, password: string, displayName: string, agreed: string[]): Promise<{ needsEmailConfirm: boolean }> {
  const { data, error } = await askingLogin('join', () => supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: signUpMetadata(displayName, agreed), emailRedirectTo: emailConfirmRedirectTo },
  }));
  if (error) throw authError(error, '가입하지 못했어요. 잠시 뒤 다시 시도해 주세요');
  return { needsEmailConfirm: !data.session };
}

/**
 * 비밀번호 재설정 메일의 링크로 앱이 열렸을 때 — 그 링크에 담긴 토큰으로 세션을 세운다.
 *
 * detectSessionInUrl을 꺼둔 클라이언트(lib/supabase.ts)라 자동으로 처리되지 않아 직접 읽는다.
 * provider 설정에 따라 토큰이 바로 오기도 하고(implicit) 코드로 오기도 한다(PKCE) — 둘 다 받는다.
 */
export async function completeRecovery(url: string) {
  try {
    const session = await openSession(QueryParams.getQueryParams(url).params);
    if (session) return session;
  } catch (err) {
    if (isOffline(err)) throw new Error(OFFLINE);
  }
  throw new Error(LINK_EXPIRED); // 이미 쓴 링크와 만료된 링크는 서버가 같은 답을 준다
}

/** supabase 가 지금 들고 있는 로그인. 연결이 끊겨 알 수 없으면 던진다 */
export async function currentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error && isOffline(error)) throw new Error(OFFLINE);
  return data.session;
}

/** 재설정 화면에서 새 비밀번호를 저장한다. 지금 로그인이 userId 의 것일 때만 보낸다 */
export async function updatePassword(newPassword: string, userId: string) {
  const session = await currentSession();
  if (session?.user.id !== userId) throw new Error(RECOVERY_LOST);
  Object.assign(passwordFor, { token: session.access_token, refused: false });
  const { error } = await supabase.auth.updateUser({ password: newPassword }).finally(() => { passwordFor.token = null; });
  if (passwordFor.refused) throw new Error(RECOVERY_LOST);
  if (error) throw authError(error, '비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요');
}

/** 재설정 메일. 가입하지 않은 이메일이어도 똑같이 끝난다 — 화면이 가입 여부를 드러내지 않게 */
export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: passwordResetRedirectTo });
  // '몇 초 뒤에 다시'는 가입한 이메일일 때만 온다. 조금 전에 보낸 메일이 있다는 뜻이니 보낸 것으로 답한다
  if (error && !/only request this after/i.test(error.message)) throw authError(error, '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요');
}

/**
 * 로그아웃.
 *
 * ⚠ 던지지 않는다. 부르는 자리 넷이 모두 await도 .catch()도 없이 부른다
 * (TabHeader · MySettings 둘 · TeamStartScreen의 onPress={signOut}).
 * 던지면 그대로 unhandled rejection이고, 릴리스에서는 RN의 거부 추적기가
 * __DEV__ 안에만 걸려 아무 데도 안 남는다.
 *
 * 사용자가 누른 것은 「이 기기에서 나가기」다. 서버 세션 무효화는 부수 효과다.
 * supabase-js도 같은 순서로 동작한다 — GoTrueClient._signOut은 서버 호출이
 * 실패해도 removeCurrentSession()을 먼저 부르고 그 뒤에 오류를 돌려준다.
 * 그리고 _removeSession은 _notifyAllSubscribers('SIGNED_OUT', null)로 끝난다.
 * 즉 네트워크가 없어도 로그아웃 자체는 성공한다 — 실패하는 것은 다른 기기의
 * 세션까지 끊는 일뿐이다.
 *
 * (예전엔 `if (error) throw error`였다. 돌려받은 오류를 던지는 것으로 바꿔서,
 *  이미 끝난 로그아웃에 대해 빨간 화면만 띄우고 정작 「다른 기기는 그대로다」는
 *  아무도 몰랐다.)
 *
 * @returns serverRevoked — 서버 세션까지 무효화됐는가.
 *          false면 다른 기기의 로그인은 살아 있다.
 */
export async function signOut(): Promise<{ serverRevoked: boolean }> {
  try {
    const { error } = await supabase.auth.signOut();
    if (!error) return { serverRevoked: true };
    console.warn('[auth] 서버 세션을 무효화하지 못했다 —', error.message);
  } catch (err) {
    console.warn('[auth] 로그아웃 요청이 실패했다 —', err instanceof Error ? err.message : String(err));
  }

  /*
    서버 쪽은 못 했다. 사용자가 누른 것은 로컬에서 나가는 것이니 그것만이라도
    확실히 한다. scope: 'local'은 서버 호출을 건너뛰고 저장소만 비운다 —
    위에서 이미 지워졌더라도 한 번 더 부르는 것은 무해하다.
  */
  try {
    await supabase.auth.signOut({ scope: 'local' });
    await forgetLogin(); // 만료된 채 끊겨 있으면 위에서는 지워지지 않는다
  } catch (err) {
    console.warn('[auth] 로컬 세션도 지우지 못했다 —', err instanceof Error ? err.message : String(err));
  }
  return { serverRevoked: false };
}
