// 비용 화면(85·86) 숫자 점검: node scripts/check-costs.ts
// 정산이 있으면 정산 그대로(45와 같은 총액·인원·1인 금액), 없으면 구장비로 어림. 없는 항목·금액을 만들지 않는다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !/\.[cm]?[jt]s$/.test(s) ? `${s}.ts` : s, c) });
const { byMonth, costOf, costRows, datedTitle, thisMatch } = await import('../src/features/settlement/utils/costs.ts');

const NOW = Date.parse('2026-12-24T01:00:00Z');
const DAY = 86_400_000;
const votes = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `v${i}`, team_member_id: `m${i}`, status: 'attend', updated_at: `2026-12-01T00:00:${String(i).padStart(2, '0')}Z` }));
const game = (id: string, days: number, n = 10, capacity: number | null = 12): any => ({ id, match_date: new Date(NOW + days * DAY).toISOString(), match_type: 'intra', votes: votes(n), capacity });
const settled = (id: string, matchId: string, more = {}): any => ({ id, matchId, totalAmount: 120000, bookingFee: 100000, perPerson: 12000, surplus: 0, status: 'open', createdAt: '2026-12-20T00:00:00Z', memo: null, shares: Array(10).fill({}), ...more });

// 이번 경기: 일주일 안에 끝나고 돈 정리가 남은 것 → 다음 경기 → 더 오래된 정산 전
const games = [game('old', -20), game('last', -3), game('next', 2), game('later', 9)];
const pick = (pending: string[], open: string[], list = games) => thisMatch(list, pending.map((matchId) => ({ matchId })), open.map((matchId) => ({ matchId })), NOW)?.id ?? null;
assert.equal(pick(['last', 'old'], []), 'last');
assert.equal(pick([], ['last']), 'last');
assert.equal(pick([], []), 'next', '정산이 끝났으면 다음 경기');
assert.equal(pick(['old'], ['old']), 'next', '오래된 정산이 다음 경기를 가림');
assert.equal(pick(['old'], [], [games[0]]), 'old');
assert.equal(pick([], [], [games[0]]), null);
assert.equal(pick([], [], []), null);

// 정산이 있으면 그 값 그대로 — 나중에 바뀐 예약 구장비나 참석 인원을 섞지 않는다
assert.deepEqual(costOf(game('last', -3, 3), settled('s', 'last'), 999), { total: 120000, items: [{ key: 'fee', amount: 100000 }, { key: 'rest', amount: 20000 }], people: 10, perPerson: 12000, expected: false });
assert.deepEqual(costOf(games[1], settled('s', 'last', { bookingFee: 120000 }), 1).items, [{ key: 'fee', amount: 120000 }]);
assert.deepEqual(costOf(games[1], settled('s', 'last', { bookingFee: null }), 1).items, [{ key: 'all', amount: 120000 }], '이어지지 않은 정산을 구장비라고 부름');
// 정산 전: 구장비만, 정원 안 참석 인원으로. 아무것도 없으면 0원이 아니라 '없음'
assert.deepEqual(costOf(games[2], undefined, 100000), { total: 100000, items: [{ key: 'fee', amount: 100000 }], people: 10, perPerson: 10000, expected: true });
assert.equal(costOf(game('x', 1, 15, 12), undefined, 120000).people, 12, '대기 인원까지 나눔');
assert.deepEqual(costOf(game('x', 1, 0), undefined, undefined), { total: null, items: [], people: 0, perPerson: 0, expected: true });
assert.equal(costOf(games[2], undefined, 0).total, 0, '무료 구장은 0원');
for (const c of [costOf(games[1], settled('s', 'last'), 1), costOf(games[2], undefined, 90000)]) assert.equal(c.items.reduce((n, x) => n + x.amount, 0), c.total, '항목 합이 총액과 다름');

// 내역: 경기마다 한 줄. 구장비를 안 적은 경기와 '정산 없이 끝내기'한 경기는 없다. 지워진 경기의 정산은 남는다
const fees = { old: { fee: 1 }, last: { fee: 5 }, next: { fee: 7 }, skip: { fee: 9 } };
const rows = costRows([...games, game('skip', -4)], [settled('s1', 'last'), settled('s2', 'gone', { status: 'done', totalAmount: 50000, createdAt: '2025-11-02T03:00:00Z' })], ['skip'], fees, NOW);
assert.deepEqual(rows.map((r) => [r.key, r.state, r.amount]), [['next', 'expected', 7], ['s1', 'open', 120000], ['old', 'before', 1], ['s2', 'done', 50000]]);
assert.deepEqual(byMonth(rows, new Date(NOW)).map(([m, list]) => [m, list.length]), [['12월', 3], ['2025년 11월', 1]]);

// 시작 시각 전에 끝낸 경기: 다음 경기가 아니라 정산할 경기다. 시작 전이고 안 끝난 경기는 그대로 예상. 정산하면 그 정산과 같은 숫자
{
  const early = { ...game('early', 0.2), status: 'completed' };
  const list = [game('last', -3), early, game('next', 2)];
  const state = (s: any[], skipped: string[] = []) => costRows(list, s, skipped, { early: { fee: 100000 }, next: { fee: 7 } }, NOW).find((r) => r.key === 'early' || r.settlement?.matchId === 'early')?.state;
  assert.equal(pick(['early'], [], list), 'early', '일찍 끝낸 경기가 이번 경기가 아님');
  assert.equal(pick([], [], list), 'next', '정산을 끝낸 경기가 아직 다음 경기로 남음');
  assert.equal(pick([], [], [early]), null);
  assert.deepEqual([state([]), state([settled('s', 'early')]), state([settled('s', 'early', { status: 'done' })]), state([], ['early'])], ['before', 'open', 'done', undefined]);
  assert.equal(costRows([game('soon', 0.2)], [], [], { soon: { fee: 1 } }, NOW)[0].state, 'expected');
}

// 내역 제목: 같은 날짜는 한 번만. 지은 이름은 그대로, 다른 날짜거나 날짜인지 애매하면 둘 다
const day = new Date(2026, 10, 20);
for (const name of ['11월 20일 구장비', '11월20일 구장비', '구장비 (11월 20일)', '2026년 11월 20일 정산', '2026-11-20', '2026.11.20 구장비', '11/20 구장비', '11.20']) assert.equal(datedTitle(day, name), name);
for (const name of ['구장비', '11월 구장비', '11월 2일 구장비', '1월 20일 구장비', '11월 21일 구장비', '2025년 11월 20일 구장비', '11월 200일', '참석 11-20명', '11.20만원', '자체전']) assert.equal(datedTitle(day, name), `11월 20일 · ${name}`);
assert.equal(datedTitle(new Date(2026, 0, 2), '구장비 1/2 나눔'), '1월 2일 · 구장비 1/2 나눔');
console.log('check-costs OK');
