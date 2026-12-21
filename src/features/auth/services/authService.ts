import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import * as Crypto from 'expo-crypto';
import { supabase } from '../../../lib/supabase';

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
  return data.session;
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
export async function signInWithKakao() {
  if (!KAKAO_REST_API_KEY) {
    throw new Error('EXPO_PUBLIC_KAKAO_REST_API_KEY 환경변수가 없습니다.');
  }

  // 콜백에서 돌아온 state가 이 값과 같아야 받는다(CSRF·남이 보낸 code 주입 방지)
  const state = randomState();
  const authUrl =
    `https://kauth.kakao.com/oauth/authorize?response_type=code` +
    `&client_id=${encodeURIComponent(KAKAO_REST_API_KEY)}` +
    `&redirect_uri=${encodeURIComponent(kakaoRedirectUri)}` +
    `&scope=${encodeURIComponent('profile_nickname profile_image')}` +
    `&state=${encodeURIComponent(state)}`;

  // 브라우저가 돌아오길 기다리는 주소는 앱 스킴이다 — 중계 페이지가 https로 받아 kickday://로 넘긴다.
  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);
  if (result.type !== 'success' || !result.url) {
    return null;
  }

  const { params, errorCode } = QueryParams.getQueryParams(result.url);
  if (errorCode) throw new Error(errorCode);
  if (params.state !== state) throw new Error('로그인 검증에 실패했습니다.');
  // 사용자가 동의 화면에서 취소하면 access_denied가 온다 — 실패가 아니라 취소다
  if (params.error && params.error !== 'access_denied') {
    throw new Error(params.error_description || params.error);
  }

  const code = params.code;
  if (!code) return null;

  const { data: fnData, error: fnError } = await supabase.functions.invoke('kakao-login', {
    // 토큰 교환의 redirect_uri는 인가 때 쓴 값과 글자 하나까지 같아야 한다
    body: { code, redirect_uri: kakaoRedirectUri },
  });
  if (fnError) throw await functionError(fnError);

  const tokenHash = fnData?.token_hash;
  if (!tokenHash) throw new Error('로그인 처리에 실패했습니다.');
  return verifyWithTokenHash(tokenHash);
}

/**
 * 네이버 — Supabase 내장 provider가 아니라 카카오와 같은 방식으로 직접 처리한다.
 * 인가 코드를 naver-login edge function에 넘기면 token_hash를 돌려준다.
 *
 * 동작 조건: EXPO_PUBLIC_NAVER_CLIENT_ID(.env) + naver-login 함수 배포 +
 *           NAVER_CLIENT_ID/NAVER_CLIENT_SECRET 시크릿.
 */
export async function signInWithNaver() {
  if (!NAVER_CLIENT_ID) {
    throw new Error('네이버 로그인이 아직 설정되지 않았어요');
  }
  // 네이버는 state를 필수로 요구하고, 콜백에서 돌려준 값을 그대로 검증에 쓴다(CSRF 방지)
  const state = randomState();
  const authUrl =
    `https://nid.naver.com/oauth2.0/authorize?response_type=code` +
    `&client_id=${encodeURIComponent(NAVER_CLIENT_ID)}` +
    `&redirect_uri=${encodeURIComponent(naverRedirectUri)}` +
    `&state=${encodeURIComponent(state)}`;

  // 브라우저가 돌아오길 기다리는 주소는 여전히 앱 스킴이다 —
  // 중계 페이지가 https로 받아 kickday://로 넘겨주기 때문이다.
  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);
  if (result.type !== 'success' || !result.url) return null;

  const { params, errorCode } = QueryParams.getQueryParams(result.url);
  if (errorCode) throw new Error(errorCode);
  if (!params.code) return null;
  if (params.state !== state) throw new Error('로그인 검증에 실패했습니다.');

  const { data: fnData, error: fnError } = await supabase.functions.invoke('naver-login', {
    // 토큰 교환의 redirect_uri는 인가 때 쓴 값과 글자 하나까지 같아야 한다
    body: { code: params.code, state, redirect_uri: naverRedirectUri },
  });
  if (fnError) throw await functionError(fnError);

  const tokenHash = fnData?.token_hash;
  if (!tokenHash) throw new Error('로그인 처리에 실패했습니다.');
  return verifyWithTokenHash(tokenHash);
}

/**
 * Supabase 내장 OAuth(구글·애플).
 *
 * 카카오처럼 직접 인가 코드를 교환하지 않아도 되는 provider들이다 — Supabase 대시보드의
 * Authentication > Providers에서 켜고 키를 넣으면 그대로 동작한다. 그래서 SDK를 새로
 * 붙이지 않는다(설치·prebuild 없이 expo-web-browser만으로 끝난다).
 *
 * 네이버는 Supabase 내장 provider가 아니라 여기 없다 — 카카오처럼 edge function을
 * 하나 더 만들어야 붙는다.
 */
export type OAuthProvider = 'google' | 'apple';

export async function signInWithOAuth(provider: OAuthProvider) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('로그인 주소를 받지 못했습니다.');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) return null;

  const { params, errorCode } = QueryParams.getQueryParams(result.url);
  if (errorCode) throw new Error(errorCode);

  // provider에 따라 코드 교환(PKCE) 또는 토큰이 바로 온다 — 둘 다 받는다
  if (params.access_token && params.refresh_token) {
    const { data: sessionData, error: setError } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (setError) throw setError;
    return sessionData.session;
  }
  if (params.code) {
    const { data: sessionData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
    if (exchangeError) throw exchangeError;
    return sessionData.session;
  }
  return null;
}

/** 이메일 + 비밀번호 로그인 */
export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data.session;
}

/**
 * 이메일 회원가입.
 *
 * Supabase 프로젝트에서 이메일 확인이 켜져 있으면 session이 null로 온다 —
 * 그건 실패가 아니라 "메일함을 확인하라"는 뜻이라 호출부가 구분할 수 있게 알려준다.
 */
export async function signUpWithPassword(email: string, password: string, displayName: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: signUpMetadata(displayName), emailRedirectTo: emailConfirmRedirectTo },
  });
  if (error) throw error;
  return { session: data.session, needsEmailConfirm: !data.session };
}

/**
 * 비밀번호 재설정 메일의 링크로 앱이 열렸을 때 — 그 링크에 담긴 토큰으로 세션을 세운다.
 *
 * detectSessionInUrl을 꺼둔 클라이언트(lib/supabase.ts)라 자동으로 처리되지 않아 직접 읽는다.
 * provider 설정에 따라 토큰이 바로 오기도 하고(implicit) 코드로 오기도 한다(PKCE) — 둘 다 받는다.
 */
export async function completeRecovery(url: string) {
  const { params } = QueryParams.getQueryParams(url);

  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error) throw error;
    return true;
  }
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
    return true;
  }
  return false;
}

/** 재설정 화면에서 새 비밀번호를 저장한다 (세션이 이미 선 상태여야 한다) */
export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: passwordResetRedirectTo,
  });
  if (error) throw error;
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
  } catch (err) {
    console.warn('[auth] 로컬 세션도 지우지 못했다 —', err instanceof Error ? err.message : String(err));
  }
  return { serverRevoked: false };
}
