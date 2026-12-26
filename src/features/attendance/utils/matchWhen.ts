// 경기 일시 표기 한 벌 — '12월 26일 (토)' · '20:00'. 점검: node scripts/check-match-when.ts
import { DAY_MS, kstDay } from '../../../lib/kst.ts';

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

interface Voting { status: string; match_date: string; vote_deadline: string | null }

/** 더는 투표를 받지 않는 경기 — 상태가 닫혔거나, 마감이 지났거나, 경기가 시작됐다. 마감을 정하지 않은 경기는 시작 시각이 마감이다 */
export function isVoteClosed(m: Voting, now = Date.now()) {
  return m.status !== 'open' || Date.parse(m.match_date) <= now || (!!m.vote_deadline && Date.parse(m.vote_deadline) < now);
}

/** 경기 상세의 '투표 마감' 줄 */
export function voteDeadlineText(m: Voting, now = Date.now()) {
  const closed = isVoteClosed(m, now);
  if (!m.vote_deadline) return !closed ? '경기 시작 전까지 받아요' : Date.parse(m.match_date) <= now ? '경기가 시작돼 마감됐어요' : '마감됐어요';
  const { date, time } = matchWhen(m.vote_deadline);
  return `${date} ${time}${closed ? ' · 마감됐어요' : ''}`;
}

/** 카드에 적는 마감 — '오늘 18:00 마감'. 마감을 정하지 않았으면 비운다 */
export function closingText(m: Voting, now = new Date()) {
  if (!m.vote_deadline) return '';
  const { monthDay, time } = matchWhen(m.vote_deadline);
  return `${['오늘', '내일'][daysUntil(m.vote_deadline, now)] ?? monthDay} ${time} 마감`;
}

/** 정산할 경기 옆에 적는 말 */
export const agoText = (days: number) => (days > 0 ? `${days}일 지났어요` : '오늘 경기');

/** 한국 날짜로 센 날 수 — 0 오늘, 1 내일, 음수는 지난 날. '며칠 전'과 '며칠 지났어요'는 모두 이 값을 쓴다 */
export function daysUntil(iso: string, now = new Date()) {
  return (Date.parse(kstDay(new Date(iso))) - Date.parse(kstDay(now))) / DAY_MS;
}
