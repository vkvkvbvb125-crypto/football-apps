// 지난 경기 마감, 며칠 전, 남은 자리, 금액 콤마 점검: node scripts/check-match-when.ts   (네트워크·DB·소리 없음)
import assert from 'node:assert/strict';
import { agoText, closingText, daysUntil, isVoteClosed, voteDeadlineText } from '../src/features/attendance/utils/matchWhen.ts';
import { resolveCapacity, seatText } from '../src/features/attendance/utils/capacity.ts';
import { moneyDigits, moneyText } from '../src/features/settlement/utils/split.ts';

const kst = (s: string) => `${s}:00+09:00`;
const at = (s: string) => Date.parse(kst(s));
const m = (match_date: string, vote_deadline: string | null = null, status = 'open') => ({ status, match_date: kst(match_date), vote_deadline: vote_deadline && kst(vote_deadline) });

// 투표 마감: 마감이 없으면 경기 시작까지. 시작한 경기는 마감을 어떻게 적었든 닫힌다
const game = m('2026-12-26T20:00');
assert.equal(isVoteClosed(game, at('2026-12-26T19:59')), false);
assert.equal(isVoteClosed(game, at('2026-12-26T20:00')), true, '시작했는데 투표를 받음');
assert.equal(isVoteClosed(m('2026-12-26T20:00', '2026-12-27T20:00'), at('2026-12-26T21:00')), true, '마감이 경기보다 늦은 옛 경기');
assert.equal(isVoteClosed(m('2026-12-26T20:00', '2026-12-25T23:59'), at('2026-12-26T00:00')), true);
assert.equal(isVoteClosed(m('2026-12-26T20:00', null, 'locked'), at('2026-12-25T00:00')), true);
assert.equal(voteDeadlineText(game, at('2026-12-26T10:00')), '경기 시작 전까지 받아요');
assert.equal(voteDeadlineText(game, at('2026-12-30T10:00')), '경기가 시작돼 마감됐어요');
assert.equal(voteDeadlineText(m('2026-12-26T20:00', null, 'locked'), at('2026-12-25T00:00')), '마감됐어요');
assert.match(voteDeadlineText(m('2026-12-26T20:00', '2026-12-25T23:59'), at('2026-12-26T10:00')), / · 마감됐어요$/);

// 날 수: 흐른 24시간이 아니라 한국 날짜로 센다. 기기 시간대가 달라도 같다
const zone = process.env.TZ;
for (const tz of ['Asia/Seoul', 'UTC', 'America/Los_Angeles']) {
  process.env.TZ = tz;
  const days = (iso: string, now: string) => daysUntil(kst(iso), new Date(at(now)));
  assert.equal(days('2026-12-19T20:00', '2026-12-24T10:00'), -5, `${tz}: 4일 14시간 지난 경기는 5일 전`);
  assert.equal(days('2026-12-24T23:50', '2026-12-25T00:10'), -1, tz);
  assert.equal(days('2026-12-24T00:10', '2026-12-24T23:50'), 0, tz);
  assert.equal(days('2027-01-01T00:00', '2026-12-31T23:59'), 1, tz);
}
if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
assert.deepEqual([agoText(5), agoText(0)], ['5일 지났어요', '오늘 경기']);
assert.equal(closingText(game), '');
process.env.TZ = 'Asia/Seoul';
assert.equal(closingText(m('2026-12-26T20:00', '2026-12-25T18:00'), new Date(at('2026-12-24T10:00'))), '내일 18:00 마감');
assert.equal(closingText(m('2026-12-30T20:00', '2026-12-29T18:00'), new Date(at('2026-12-24T10:00'))), '12월 29일 18:00 마감');

// 남은 자리는 실제 표로만 센다
const votes = (n: number) => Array.from({ length: n }, (_, i) => ({ team_member_id: `m${i}`, status: 'attend' as const }));
const seats = (n: number, unanswered: number) => seatText(resolveCapacity(votes(n), 10, 20), 10, unanswered);
assert.deepEqual([seats(8, 3), seats(8, -8), seats(10, 0), seats(12, 2)], ['2자리 남았어요 · 미응답 3명', '2자리 남았어요', '정원이 찼어요', '정원이 찼어요 · 대기 2명 · 미응답 2명']);

// 금액 칸: 보일 때만 콤마, 계산하고 보내는 값은 숫자 그대로
for (const [typed, digits, shown] of [['150000', '150000', '150,000'], ['150,0001', '1500001', '1,500,001'], ['100,001원', '100001', '100,001'], ['', '', ''], ['0', '0', '0'], ['0050', '50', '50'], ['123456789', '12345678', '12,345,678']]) {
  assert.deepEqual([moneyDigits(typed), moneyText(moneyDigits(typed))], [digits, shown]);
}
console.log('지난 경기 마감, 한국 날짜 날 수, 남은 자리, 금액 콤마 통과');
