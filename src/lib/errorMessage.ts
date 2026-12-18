// 서버·네트워크 오류를 사용자에게 보여 줄 한국어 문장으로 바꾼다.
// Supabase 오류 원문(영어, RLS·제약 이름 등)이 화면에 그대로 나오던 것을 막는다.
// 우리 RPC 가 raise 하는 한국어 메시지는 그대로 쓴다.
const HANGUL = /[가-힣]/;

export function toUserMessage(err: unknown, fallback: string): string {
  const e = (err ?? {}) as { message?: unknown; code?: unknown; status?: unknown; name?: unknown };
  const message = typeof e.message === 'string' ? e.message : '';
  const code = typeof e.code === 'string' ? e.code : '';
  if (/failed to fetch|network request failed|networkerror|load failed|timeout|fetch failed/i.test(message)) {
    return '인터넷 연결을 확인한 뒤 다시 시도해주세요';
  }
  if (code === 'PGRST301' || /jwt expired|invalid jwt|not authenticated/i.test(message)) {
    return '로그인이 만료됐어요. 다시 로그인해주세요';
  }
  if (code === '42501' || /row-level security|permission denied/i.test(message)) {
    return '권한이 없어요. 총무에게 확인해주세요';
  }
  if (code === '23505') return '이미 등록돼 있어요';
  if (message && HANGUL.test(message)) return message;
  return fallback;
}
