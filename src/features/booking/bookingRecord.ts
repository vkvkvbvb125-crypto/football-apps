// 예약 기록이 지금 경기의 구장 것인지, 화면을 연 뒤 바뀌었는지.
import type { Booking } from './bookingStore';

/** 기록한 뒤 경기 구장을 바꿨으면 예전 구장의 기록이다 — 새 구장을 예약한 것으로 보이지 않게 */
export const recordedHere = (booking: Booking | undefined, match: { location: string | null }) =>
  !!booking && (!match.location?.trim() || booking.venue_name.trim() === match.location.trim());

/** 내용이 같은 기록인가 — 저장 시각은 기기와 서버가 달라 보지 않는다 */
export const sameRecord = (a: Booking | undefined, b: Booking | undefined) =>
  (['venue_name', 'fee', 'booking_ref', 'booking_url', 'memo'] as const).every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
