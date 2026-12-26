// src/lib/kst.ts
// 한국시간(Asia/Seoul, UTC+9) 변환. 한국은 서머타임이 없어 고정 +9시간으로 충분하다.
// DB 저장 형식은 그대로: venue_slots.slot_date/start_time은 KST 벽시계 값(date/time),
// matches.match_date 등 timestamptz는 ISO(UTC) 문자열.
// 자체 점검: node scripts/check-kst.ts

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

/** 달력에서 고른 날짜(기기 로컬 자정 Date) → "YYYY-MM-DD". toISOString()은 UTC라 KST 자정이 전날로 밀린다. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" + "HH:MM"(KST 벽시계) → 실제 시각 Date. 기기 시간대와 무관. */
export function kstDate(day: string, hhmm: string): Date {
  const [y, mo, d] = day.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h || 0, mi || 0) - KST_OFFSET_MS);
}

/** 실제 시각 Date → 한국 날짜 "YYYY-MM-DD" */
export const kstDay = (d: Date) => kstFormat(d).slice(0, 10);

/** 실제 시각 Date → KST 기준 "YYYY-MM-DD HH:MM" */
export function kstFormat(d: Date): string {
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
}
