// src/lib/format.ts — 화면 여러 곳에서 쓰는 날짜·이름 표기

/** 오늘(로컬 자정 기준)부터 그 날짜까지 남은 일수. 지난 날짜는 음수 */
export function daysUntil(iso: string): number {
  const a = new Date(iso);
  a.setHours(0, 0, 0, 0);
  const b = new Date();
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

/** "TODAY" / "D-3" / "D+1" */
export function ddayLabel(iso: string) {
  const diff = daysUntil(iso);
  return diff === 0 ? 'TODAY' : diff > 0 ? `D-${diff}` : `D+${-diff}`;
}

/** "19:00" (24시간제) */
export function formatTime(d: Date) {
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** "8월 4일 (화) 19:00" */
export function formatMatchHeadline(d: Date) {
  return `${d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })} ${formatTime(d)}`;
}

/** 아바타 글자: 세 글자 이상이면 성을 뺀다 */
export function initialOf(name: string) {
  return name.length > 2 ? name.slice(1) : name;
}
