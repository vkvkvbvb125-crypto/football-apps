// 먼저 보이고 나중에 저장하기 점검: node scripts/check-optimistic.mjs   (네트워크·DB·소리 없음)
// 참석 투표: 누르면 바로 바뀐다 / 거절·끊김이면 원래대로 / 이어서 누르면 요청은 하나씩, 마지막 것만 남는다 / 그 사이 온 일정이 덮지 않는다 / 시작한 경기는 보내지 않는다.
// 입금 확인: 바로 바뀐다 / 실패하면 그 줄만 원래대로 / 같은 줄은 한 번만 보낸다 / 그 사이 온 옛 조회가 덮지 않는다.
import assert from 'node:assert/strict';
import { act, flush, pending, take } from './screen-harness.mjs';

const wait = (kind, key, row) => new Promise((resolve, reject) => pending.push({ kind, key, row, resolve, reject }));
globalThis.__fake.castVote = (id, _member, status) => wait('castVote', id, status);
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { voteWithToast } = await import('../src/features/attendance/voteToast.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { hideToast, ToastHost } = await import('../src/components/Toast.tsx');
const { React, create, texts } = await import('./screen-harness.mjs');

let host;
await act(async () => { host = create(React.createElement(ToastHost)); });
const said = () => texts(host).join(' ');
const team = (id) => ({ team: { id, name: id }, membershipId: 'me', role: 'admin' });
useTeamStore.setState({ activeTeam: team('A') });
const server = (mine, other = 'attend') => [{ id: 'g', team_id: 'A', status: 'open', match_date: new Date(Date.now() + 86_400_000).toISOString(), vote_deadline: null, capacity: 10, votes: [{ team_member_id: 'you', status: other, updated_at: '2026-12-01T00:00:00Z' }, ...(mine ? [{ team_member_id: 'me', status: mine, updated_at: '2026-12-01T00:00:00Z' }] : [])] }];
const start = (mine) => { hideToast(); pending.length = 0; useAttendanceStore.setState({ teamId: 'A', matches: server(mine), loaded: true, error: null }); };
const vote = (who = 'me') => useAttendanceStore.getState().matches[0]?.votes.find((v) => v.team_member_id === who)?.status;
const tap = (s) => act(async () => { void voteWithToast('g', s); await flush(); });
const answer = async (kind, key, how, value) => { const q = await take(kind, key); await act(async () => { q[how](value); await flush(); await flush(); }); return q; };
const sent = () => pending.filter((p) => p.kind === 'castVote').map((p) => p.row);

// 성공 — 답이 오기 전에 이미 바뀌어 있고, 안내는 저장된 뒤에
start();
await tap('attend');
assert.deepEqual([vote(), sent(), said()], ['attend', ['attend'], '']);
await answer('castVote', 'g', 'resolve');
await answer('fetchMatches', 'A', 'resolve', server('attend'));
assert.match(said(), /참석으로 바꿨어요/);

// 거절·끊김 — 앞에 하던 답으로, 아무 답도 없었으면 빈 채로 돌아간다
for (const before of [undefined, 'absent']) {
  start(before);
  await tap('attend');
  await answer('castVote', 'g', 'reject', new Error('denied'));
  assert.deepEqual([vote(), sent()], [before, []]);
  assert.match(said(), /투표를 저장하지 못했어요/);
}

// 참석 → 불참 → 보류를 이어서: 하나 보내고, 가운데는 건너뛰고, 마지막 것을 보낸다. 안내도 마지막 것 한 번
start();
await tap('attend'); await tap('absent'); await tap('undecided');
assert.deepEqual([vote(), sent()], ['undecided', ['attend']]);
await answer('castVote', 'g', 'resolve');
assert.deepEqual([vote(), sent(), said()], ['undecided', ['undecided'], '']);
await answer('castVote', 'g', 'resolve');
await answer('fetchMatches', 'A', 'resolve', server('undecided'));
assert.deepEqual([vote(), sent()], ['undecided', []]);
assert.match(said(), /보류로 바꿨어요/);

// 앞 요청이 끊겨도 마지막에 고른 것은 보낸다. 원래 답으로 되돌아왔어도, 끊긴 요청이 저장됐을 수 있어 다시 보낸다
start('absent');
await tap('attend'); await tap('absent');
await answer('castVote', 'g', 'reject', new TypeError('Failed to fetch'));
assert.deepEqual([vote(), sent()], ['absent', ['absent']]);
await answer('castVote', 'g', 'resolve');
await answer('fetchMatches', 'A', 'resolve', server('absent'));
assert.equal(vote(), 'absent');

// 보내는 사이 도착한 일정(남의 변경)은 받되 내 선택은 덮지 않는다. 그 뒤 실패하면 서버의 표로
start('absent');
await tap('attend');
await act(async () => { void useAttendanceStore.getState().loadMatches(); });
await answer('fetchMatches', 'A', 'resolve', server('absent', 'absent'));
assert.deepEqual([vote(), vote('you')], ['attend', 'absent']);
await answer('castVote', 'g', 'reject', new Error('denied'));
assert.deepEqual([vote(), vote('you')], ['absent', 'absent']);

// 시작한 경기에는 보내지 않는다. 팀을 바꾼 뒤 온 실패는 새 팀에 드러나지 않는다
start();
useAttendanceStore.setState({ matches: server().map((m) => ({ ...m, match_date: new Date(Date.now() - 1000).toISOString() })) });
await tap('attend');
assert.deepEqual([vote(), sent()], [undefined, []]);
assert.match(said(), /투표가 끝났어요/);
start();
await tap('attend');
await act(async () => useTeamStore.setState({ activeTeam: team('B') }));
await answer('castVote', 'g', 'reject', new Error('denied'));
assert.deepEqual([useAttendanceStore.getState().matches, useAttendanceStore.getState().error, said()], [[], null, '']);

// ── 입금 확인 ──
await act(async () => useTeamStore.setState({ activeTeam: team('A') }));
const store = useSettlementStore;
const row = (id, confirmed) => ({ id, team_member_id: id, guest_name: null, amount: 1000, exempt: false, marked_paid_at: '2026-12-20T00:00:00Z', confirmed_at: confirmed ? '2026-12-21T00:00:00Z' : null });
const rows = (...paid) => ({ data: [{ id: 'S', match_id: 'g', total_amount: 3000, per_person: 1000, surplus: 0, memo: null, bank_name: '은행', account_no: '1', account_holder: '나', status: 'open', created_at: '2026-12-20T00:00:00Z', settlement_shares: ['s1', 's2', 's3'].map((id) => row(id, paid.includes(id))) }], error: null, count: 1 });
const paid = () => store.getState().current.shares.filter((x) => x.paid).map((x) => x.id);
const load = async (reply) => { void store.getState().load('A', 'me'); const q = await take('from:settlements', 'A'); return async () => { q.resolve(reply); await flush(); (await take('from:matches', 'A')).resolve({ data: [], error: null }); await flush(); }; };
const updates = () => pending.filter((p) => p.kind === 'update:settlement_shares');
const ok = (...ids) => ({ data: ids.map((id) => ({ id })), error: null });
pending.length = 0;
await (await load(rows('s3')))();
assert.deepEqual(paid(), ['s3']);

// 두 번 눌러도 요청은 하나, 둘 다 그 결과를 받는다. 실패하면 그 줄만 되돌아온다
let both = Promise.allSettled([store.getState().confirmPaid(['s1']), store.getState().confirmPaid(['s1'])]);
await flush();
assert.deepEqual([paid(), updates().length], [['s1', 's3'], 1]);
(await take('update:settlement_shares', 's1')).resolve({ data: null, error: { message: 'x' } });
assert.deepEqual((await both).map((x) => x.status), ['rejected', 'rejected']);
assert.deepEqual(paid(), ['s3'], '실패했는데 확인된 채로 남음');

// 겹친 묶음은 새 줄만 보내고, 0행 저장(권한 없음)은 실패로 되돌린다
const one = store.getState().confirmPaid(['s1']);
const all = store.getState().confirmPaid(['s1', 's2']);
await flush();
assert.deepEqual(updates().map((p) => p.key), ['s1', 's2'], '이미 보낸 줄을 또 보냄');
(await take('update:settlement_shares', 's1')).resolve(ok('s1'));
await one;
(await take('update:settlement_shares', 's2')).resolve(ok());
await assert.rejects(all);
assert.deepEqual(paid(), ['s1', 's3']);

// 저장보다 먼저 떠난 조회가 옛 값을 들고 와도(저장 전·후 모두) 덮지 않는다. 저장 뒤에 떠난 조회는 서버 값을 따른다
const early = await load(rows('s1', 's3'));
const write = store.getState().confirmPaid(['s2']);
await flush();
(await take('update:settlement_shares', 's2')).resolve(ok('s2'));
await write;
await early();
assert.deepEqual(paid(), ['s1', 's2', 's3'], '옛 조회가 방금 확인한 것을 지움');
await (await load(rows('s1')))();
assert.deepEqual(paid(), ['s1'], '새 조회를 옛 표시로 덮음');
const failing = store.getState().confirmPaid(['s2']).catch((e) => e);
await flush();
await (await load(rows('s1')))();
assert.deepEqual(paid(), ['s1', 's2'], '보내는 사이 온 조회가 덮음');
(await take('update:settlement_shares', 's2')).reject(new TypeError('Failed to fetch'));
await failing;
assert.deepEqual(paid(), ['s1']);

console.log('먼저 보이고 나중에 저장하기: 투표·입금 확인의 되돌림, 중복, 마지막 선택, 늦은 조회 통과');
process.exit(0);
