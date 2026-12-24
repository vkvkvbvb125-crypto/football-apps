// 경기 일시 표기 한 벌 — '12월 26일 (토)' · '20:00'
export function matchWhen(iso: string) {
  const d = new Date(iso);
  const monthDay = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const weekday = '일월화수목금토'[d.getDay()];
  return {
    month: d.getMonth() + 1,
    day: d.getDate(),
    weekday,
    monthDay,
    date: `${monthDay} (${weekday})`,
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

/** 더는 투표를 받지 않는 경기 — 상태가 닫혔거나 마감이 지났다 */
export function isVoteClosed(m: { status: string; vote_deadline: string | null }, now = Date.now()) {
  return m.status !== 'open' || (!!m.vote_deadline && Date.parse(m.vote_deadline) < now);
}

/** 오늘 0시부터 센 날 수 — 0 오늘, 1 내일, 음수는 지난 날 */
export function daysUntil(iso: string, now = new Date()) {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((day(new Date(iso)) - day(now)) / 86_400_000);
}
