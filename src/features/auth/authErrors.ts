// 로그인·가입·재설정 오류를 사람이 할 일로 바꾼다. 원문(영어)은 화면에 내지 않고 콘솔에만 남긴다.
// 점검: node scripts/check-auth.mjs

/**
 * 틀린 비밀번호와 없는 계정은 서버가 일부러 구분해 주지 않는다 — 구분하면 남의 가입 여부를 알아낼 수 있다.
 * 그래서 둘 다 이 문구이고, 로그인 화면이 회원가입과 간편 로그인으로 가는 길을 함께 보여 준다.
 */
export const CREDENTIAL_MISMATCH = '이메일 또는 비밀번호가 맞지 않아요';
export const OFFLINE = '인터넷에 연결되지 않았어요. 연결을 확인하고 다시 시도해 주세요';
export const LINK_EXPIRED = '재설정 링크가 만료됐거나 이미 사용됐어요. 비밀번호 찾기에서 새 링크를 받아 주세요';

/** 서버가 로그인 유지를 거절했다(오래 안 씀·다른 곳에서 모두 로그아웃·정지). 연결 문제에는 쓰지 않는다 */
export const LOGIN_EXPIRED = '로그인이 만료됐어요. 다시 로그인해 주세요';
/** 기기 보안 저장소의 열쇠가 없어졌거나 내용이 상해 저장된 로그인을 열 수 없다 */
export const LOGIN_LOST = '이 기기에 저장된 로그인을 열 수 없어요. 다시 로그인해 주세요';
/** 예전 버전이 암호화하지 않고 저장한 로그인을 지웠다 */
export const LOGIN_OLD = '로그인 정보를 더 안전하게 저장하도록 바뀌었어요. 한 번만 다시 로그인해 주세요';
export const RECOVERY_LOST = '계정이 바뀌어 비밀번호를 바꾸지 않았어요. 비밀번호 찾기에서 새 링크를 받아 주세요';
/** 로그아웃했지만 기기에 로그인 정보가 남았다. barred: 표식이 적힌 것을 읽어 확인했다. open: 적지 못했거나 확인하지 못했다. old: 예전 버전이 암호화하지 않고 저장한 것이라 앱이 쓰지 않는다 */
export const UNDELETED = {
  barred: '이 기기에 남은 로그인 정보를 지우지 못했어요. 다시 로그인하기 전에는 열리지 않게 막아 두었어요',
  open: '이 기기에 남은 로그인 정보를 지우지 못했어요. 앱을 다시 켜면 로그인된 채로 열리거나 비밀번호 재설정 화면이 다시 나올 수 있으니 다시 지워 주세요',
  old: '예전 방식으로 저장된 로그인 정보를 이 기기에서 지우지 못했어요. 앱은 이 정보로 로그인하지 않아요. 다시 지우거나 다시 로그인해 주세요',
};

type Raw = { message?: string; code?: string; status?: number; name?: string };

/** 서버의 답을 받지 못했다 */
export const isOffline = (err: unknown) => {
  const { message = '', name = '', status } = (err ?? {}) as Raw;
  return (name === 'AuthRetryableFetchError' && !status) || name === 'FunctionsFetchError' || /network request failed|failed to fetch|fetch failed/i.test(message);
};

export function authError(err: unknown, fallback: string): Error {
  const { message: raw = '', code = '', status = 0 } = (err ?? {}) as Raw;
  const is = (re: RegExp) => re.test(code) || re.test(raw);
  if (isOffline(err)) return new Error(OFFLINE);
  if (is(/invalid_credentials|Invalid login credentials/i)) return new Error(CREDENTIAL_MISMATCH);
  if (is(/user_already_exists|email_exists|already registered/i)) return new Error('이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 이용해 주세요');
  if (is(/same_password|different from the old/i)) return new Error('지금 쓰던 비밀번호와 다르게 정해 주세요');
  if (is(/weak_password|Password should/i)) return new Error('더 어려운 비밀번호로 정해 주세요');
  if (is(/email_not_confirmed|Email not confirmed/i)) return new Error('가입 확인이 끝나지 않았어요. 메일함에서 확인 링크를 먼저 눌러 주세요');
  if (is(/otp_expired|session_not_found|Auth session missing|JWT|refresh.token/i)) return new Error(LINK_EXPIRED);
  if (is(/email_address_invalid|validate email/i)) return new Error('쓸 수 없는 이메일 주소예요. 다시 확인해 주세요');
  const wait = raw.match(/after (\d+) seconds?/i)?.[1];
  if (wait) return new Error(`${wait}초 뒤에 다시 시도해 주세요`);
  if (status === 429 || is(/rate.limit/i)) return new Error('짧은 시간에 여러 번 시도했어요. 잠시 뒤 다시 시도해 주세요');
  if (raw) console.warn('[auth]', raw);
  return new Error(fallback);
}
