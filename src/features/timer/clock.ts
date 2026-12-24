// 쿼터 타이머 계산 — 시각을 받아 값만 돌려준다(소리·화면·저장 없음). 점검: node scripts/check-timer-clock.ts
/** 쿼터 종료 예약 알림의 번호 — 하나만 둔다 */
export const QUARTER_END = 'quarter-end';

export interface Clock {
  quarter: number;
  /** 쿼터 길이(분) */
  minutes: number;
  /** 멈춰 있을 때 남은 시간(초) */
  left: number;
  /** 가는 중이면 끝나는 시각 — 1초씩 빼지 않아 앱이 잠들어도 밀리지 않는다. 멈춰 있으면 null */
  endAt: number | null;
}

export const freshClock = (quarter: number, minutes: number): Clock => ({ quarter, minutes, left: minutes * 60, endAt: null });
/** 저장된 타이머가 지금 쿼터 것이 아니면 새 쿼터로 시작한다(길이는 이어받는다) */
export const clockFor = (saved: Clock | null | undefined, quarter: number, minutes: number): Clock =>
  saved?.quarter === quarter ? saved : freshClock(quarter, saved?.minutes ?? minutes);
export const leftOf = (c: Clock, now: number) => (c.endAt == null ? c.left : Math.max(0, Math.ceil((c.endAt - now) / 1000)));
export const isFresh = (c: Clock) => c.endAt == null && c.left === c.minutes * 60;
/** 남은 시간이 없으면 시작하지 않는다 */
export const startClock = (c: Clock, now: number): Clock => (c.endAt != null || c.left <= 0 ? c : { ...c, endAt: now + c.left * 1000 });
export const pauseClock = (c: Clock, now: number): Clock => ({ ...c, left: leftOf(c, now), endAt: null });
export const addMinute = (c: Clock): Clock => (c.endAt == null ? { ...c, left: c.left + 60 } : { ...c, endAt: c.endAt + 60_000 });

/** 기기에서 읽은 값 — 모양이 다르면 없는 것으로 본다 */
export function parseClock(raw: string | null): Clock | null {
  try {
    const c = JSON.parse(raw ?? 'null') as Clock | null;
    const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    return c && n(c.quarter) && n(c.minutes) && n(c.left) && (c.endAt === null || n(c.endAt)) ? c : null;
  } catch {
    return null;
  }
}

export function formatClock(total: number) {
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  const s = Math.max(0, total);
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${two((s % 3600) / 60)}:${two(s % 60)}`;
}
