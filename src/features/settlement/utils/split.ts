// 정산 금액 계산 — 화면 미리보기·정산 생성·예약 시트가 같은 규칙을 쓴다.
// 서버 create_settlement / save_match_booking 도 같은 규칙(10원 단위 올림)이다.

/** 금액 칸 — 적은 글에서 숫자만 남긴다(최대 8자리). 저장하고 계산하는 값은 이것이고, 콤마는 보일 때만 붙인다 */
export const moneyDigits = (text: string) => text.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 8);
export const moneyText = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, ',');

/**
 * 총액 ÷ 인원, 1인당 금액은 10원 단위 올림. 올림으로 더 걷히는 돈은 surplus(차액).
 * 인원이 0명이면 나눌 수 없으니 1인당 0원·차액 0원 (화면은 "참석자가 정해지면 계산" 으로 안내).
 */
export function splitAmount(total: number, count: number) {
  if (count <= 0) return { perPerson: 0, surplus: 0 };
  const perPerson = Math.ceil(total / count / 10) * 10;
  return { perPerson, surplus: perPerson * count - total };
}

/** 정산을 나눈 인원 — 팀원은 자기 행만 받으므로 걷는 돈 ÷ 1인당으로 센다 */
export const headCount = (s: { totalAmount: number; surplus: number; perPerson: number; shares: unknown[] }) =>
  s.perPerson > 0 ? Math.round((s.totalAmount + s.surplus) / s.perPerson) : s.shares.length;

/** 예약 링크는 외부 브라우저로만 연다 — http/https 만 허용 (javascript:, intent: 등 차단). DB check 와 같은 규칙 */
export function isHttpUrl(text: string) {
  const s = text.trim();
  if (s.length > 500 || /\s/.test(s)) return false;
  return /^https?:\/\/[^/?#\s]+\.[^/?#\s]+/i.test(s);
}
