// 내 기록 계산 점검 (시안 87·89): node scripts/check-my-records.ts
// 기준 — 끝난 경기만, 정원 안 참석만, 여러 팀 합산, 자책골 제외, 달은 한국 시간. 취소한 경기는 서버에서 지워져 목록에 없다.
import assert from 'node:assert/strict';
import { myRecords, type RecordGame, type RecordMatch } from '../src/features/profile/records.ts';

const NOW = Date.parse('2026-12-24T10:00:00+09:00');
const vote = (id: string, minute = 0, status = 'attend') => ({ team_member_id: id, status, updated_at: new Date(Date.parse('2026-01-01T00:00:00Z') + minute * 60000).toISOString() }) as RecordMatch['votes'][number];
const game = (id: string, at: string, votes: RecordMatch['votes'], more: Partial<RecordMatch> = {}): RecordMatch => ({ id, team_id: 'A', match_date: new Date(at).toISOString(), status: 'open', location: null, team_count: 2, votes, ...more });
const goal = (scorer: string | null, assist: string | null = null, own = false) => ({ scorer_member_id: scorer, assist_member_id: assist, is_own_goal: own });
const teams = [{ teamId: 'A', membershipId: 'a1', capacity: 2, joinedAt: '2026-12-05T00:00:00.000Z' }, { teamId: 'B', membershipId: 'b1', capacity: 10 }];
const run = (matches: RecordMatch[], games: RecordGame[] | null = []) => myRecords(teams, matches, games, NOW);

// 지난 경기만: 시작 후 4시간 전이면 아직, 팀장이 끝냈으면 바로. 예정 경기는 참석을 눌러 뒀어도 세지 않는다
const mine = [vote('a1')];
assert.equal(run([game('1', '2026-12-24T07:00:00+09:00', mine)]).played, 0, '진행 중인 경기를 셈');
assert.equal(run([game('1', '2026-12-24T06:00:00+09:00', mine)]).played, 1);
assert.equal(run([game('1', '2026-12-24T09:00:00+09:00', mine, { status: 'completed' })]).played, 1);
assert.equal(run([game('1', '2026-12-26T20:00:00+09:00', mine)]).played, 0, '예정 경기를 셈');

// 참석만: 불참·보류·미응답·대기는 참여가 아니다 (정원은 경기에 없으면 팀 종목 정원 2)
const past = '2026-12-10T20:00:00+09:00';
for (const votes of [[vote('a1', 0, 'absent')], [vote('a1', 0, 'undecided')], [], [vote('x', 1), vote('y', 2), vote('a1', 3)]]) assert.equal(run([game('1', past, votes)]).played, 0);
assert.equal(run([game('1', past, [vote('x', 1), vote('y', 2), vote('a1', 3)], { capacity: 3 })]).played, 1, '경기 정원이 먼저');

// 여러 팀을 더하고, 나간 팀의 경기는 세지 않는다. 다른 팀에서 쓰는 내 번호와 섞지 않는다
const both = run([game('1', past, mine), game('2', past, [vote('b1')], { team_id: 'B' }), game('3', past, [vote('a1')], { team_id: 'B' }), game('4', past, mine, { team_id: '나간팀' })],
  [{ match_id: '1', scores: [], goals: [goal('a1'), goal('a1', 'a1'), goal('a1', null, true), goal('x', 'a1')] }, { match_id: '2', scores: [], goals: [goal('b1'), goal('a1')] }, { match_id: '3', scores: [], goals: [goal('a1')] }]);
assert.deepEqual([both.played, both.goals, both.assists], [2, 3, 2], '자책골·다른 팀 번호가 섞임');

// 기록 표가 없는 서버면 0 이 아니라 모름
assert.deepEqual([run([game('1', past, mine)], null).goals, run([game('1', past, mine)], null).assists], [null, null]);
assert.equal(run([]).goals, 0);

// 달: 한국 시간으로 나눈다. 여섯 달은 오래된 달부터, 해를 넘겨도
const month = run([game('1', '2026-12-01T00:30:00+09:00', mine), game('2', '2026-11-30T19:00:00+09:00', mine), game('3', '2026-06-30T20:00:00+09:00', mine)]);
assert.deepEqual(month.months, [['7월', 0], ['8월', 0], ['9월', 0], ['10월', 0], ['11월', 1], ['12월', 1]].map(([label, played]) => ({ label, played })));
assert.equal(month.played, 3, '여섯 달보다 오래된 경기도 누적에는 든다');
assert.deepEqual(myRecords(teams, [], [], Date.parse('2027-02-10T10:00:00+09:00')).months.map((m) => m.label), ['9월', '10월', '11월', '12월', '1월', '2월']);

// 이번 달 참석 n/m: 들어오기 전 경기는 m 에서 빼되, 실제로 뛴 경기는 넣는다
assert.deepEqual(run([game('1', '2026-12-03T20:00:00+09:00', []), game('2', past, []), game('3', '2026-12-12T20:00:00+09:00', mine)]).month, { played: 1, total: 2 });
assert.deepEqual(run([game('1', '2026-12-03T20:00:00+09:00', mine)]).month, { played: 1, total: 1 });

// 최근 경기: 새 경기부터, 점수는 두 편일 때만
const score = (match_id: string, a: number, b: number) => ({ match_id, scores: [{ group_label: 'A', score: a }, { group_label: 'B', score: b }], goals: [] });
const recent = run([game('1', '2026-12-10T20:00:00+09:00', mine), game('2', '2026-12-20T20:00:00+09:00', mine), game('3', '2026-12-15T20:00:00+09:00', mine, { team_count: 3 })], [score('1', 1, 0), score('1', 2, 2), score('3', 1, 1)]).recent;
assert.deepEqual(recent.map((r) => [r.match.id, r.score]), [['2', null], ['3', null], ['1', '3 : 2']]);
console.log('check-my-records OK');
