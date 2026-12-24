// 경기 취소 알림 점검: node scripts/check-cancel-notice.mjs — 경기 서비스와 알림 보내기만 가짜, 실제로 보내지 않는다
import assert from 'node:assert/strict';
import { act, alerts, create, React, button, flush, navs, notices, pending, render, take } from './screen-harness.mjs';

process.env.TZ = 'Asia/Seoul';
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useAuthStore } = await import('../src/features/auth/stores/authStore');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { MatchDetailScreen } = await import('../src/features/attendance/screens/MatchDetailScreen.tsx');

const NOW = Date.parse('2026-12-24T10:00:00+09:00');
Date.now = () => NOW;
useAuthStore.setState({ session: { user: { id: 'boss' } } });
const game = (o = {}) => ({ id: 'm', team_id: 'A', match_date: '2026-12-26T20:00:00+09:00', location: '잠실 풋살파크', location_pending: false, status: 'open', capacity: 10, vote_deadline: null, team_count: 2, votes: [], ...o });
const membership = (id) => ({ team: { id, name: '킥데이 FC' }, membershipId: 'me', role: 'admin' });
const store = () => useAttendanceStore.getState();
const start = async (m = game()) => { useTeamStore.setState({ activeTeam: membership('A') }); useAttendanceStore.setState({ teamId: 'A', matches: [m], loaded: true, error: null }); notices.length = 0; };
const list = async (rows) => (await take('fetchMatches', 'A')).resolve(rows);
const lost = () => new TypeError('Network request failed');

// 1. 나를 뺀 팀 전체에게, 서버에 남아 있던 마지막 날짜·구장으로 한 번
await start();
let run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).resolve(game({ match_date: '2026-12-26T21:00:00+09:00', location: '성수 구장' })); // 다른 기기에서 고친 뒤였다
assert.equal(await run, true);
assert.deepEqual(notices[0].slice(1, 6), [`${membership('A').team.name} 경기 취소`, '12월 26일 (토) 21:00 · 성수 구장 경기가 취소됐어요', 'boss', undefined, 'Attendance']);
assert.deepEqual([notices.length, store().matches], [1, []], '다시 불러오기 전에도 목록에서 빠진다');
await list([]); await flush();
assert.equal(notices.length, 1);

// 2. 구장이 정해지지 않았으면 적지 않는다. 시작했지만 끝나지 않은 경기는 알린다. 끝난 경기는 알리지 않는다
for (const [m, said] of [[{ location_pending: true }, '12월 26일 (토) 20:00 경기가 취소됐어요'], [{ match_date: '2026-12-24T09:00:00+09:00' }, '12월 24일 (목) 09:00 · 잠실 풋살파크 경기가 취소됐어요'], [{ match_date: '2026-12-24T05:00:00+09:00' }], [{ status: 'completed' }]]) {
  await start(game(m));
  run = store().deleteMatch('m');
  (await take('deleteMatch', 'm')).resolve(game(m));
  await run; await list([]); await flush();
  assert.deepEqual(notices.map((n) => n[2]), said ? [said] : [], JSON.stringify(m));
}

// 3. 저장 실패·권한 없음: 알리지 않고 경기가 남는다
await start();
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).reject(new Error('취소 실패'));
assert.deepEqual([await run, notices.length, store().matches.length], [false, 0, 1]);
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).resolve(null);
await list([game()]);
assert.deepEqual([await run, notices.length, store().matches.length], [false, 0, 1], '지워진 것이 없는데 취소했다고 함');

// 4. 다른 기기에서 먼저 취소했다: 취소로 끝나지만 알림은 그쪽이 보냈다
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).resolve(null);
await list([]);
assert.deepEqual([await run, notices.length], [true, 0]);

// 5. 취소는 됐는데 답을 못 들었다: 다시 불러와 사라졌으면 알린다. 그때도 연결이 없으면 다음에 불러왔을 때 한 번만
await start();
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).reject(lost());
await list([]);
assert.deepEqual([await run, notices.length], [true, 1]);
await start();
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).reject(lost());
(await take('fetchMatches', 'A')).reject(lost());
assert.deepEqual([await run, notices.length, store().matches.length], [false, 0, 1]);
for (let i = 0; i < 2; i++) { run = store().loadMatches(); await list([]); await run; }
assert.equal(notices.length, 1);
// 정말 못 지웠으면 알리지 않고, 다시 눌러 지우면 한 번만 간다
await start();
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).reject(lost());
await list([game()]);
assert.deepEqual([await run, notices.length], [false, 0]);
run = store().deleteMatch('m');
(await take('deleteMatch', 'm')).resolve(game());
await run; await list([]); await flush();
assert.equal(notices.length, 1);

// 6. 화면: 알림이 간다고 먼저 말하고, 확인을 두 번 눌러도 요청·알림·뒤로 가기가 한 번
await start();
let r = await render(MatchDetailScreen, { matchId: 'm' });
const press = async (label) => act(async () => { void button(r, label)(); });
navs.length = alerts.length = 0;
for (let i = 0; i < 2; i++) { await press('경기 관리'); await press('경기 취소'); }
assert.match(alerts[0].message, /함께 삭제.*\n팀원 모두에게 취소 알림/);
await act(async () => { for (const a of alerts) a.buttons[1].onPress(); });
await flush();
assert.equal(pending.filter((p) => p.kind === 'deleteMatch').length, 1, '두 번 눌러 두 번 요청함');
await act(async () => (await take('deleteMatch', 'm')).resolve(game()));
await act(async () => { await list([]); await flush(); alerts[0].buttons[1].onPress(); await flush(); });
assert.deepEqual([navs, notices.length, pending.length], [[['goBack']], 1, 0]);
await act(async () => r.unmount());
await start(game({ status: 'completed' }));
r = await render(MatchDetailScreen, { matchId: 'm' });
alerts.length = 0;
await press('경기 관리'); await press('경기 취소');
assert.match(alerts[0].message, /끝난 경기라 알림은 보내지 않아요/);
await act(async () => r.unmount());
// 7. 진짜 알림 함수: 못 보내면 취소는 됐다고 말하고 다시 보낼 수 있다. 다시 보내 성공하면 더 말하지 않는다
const { notifyTeamOrTell } = await import('../src/features/notifications/services/pushService.ts');
const { ToastHost } = await import('../src/components/Toast.tsx');
const sent = [];
let reply = { data: null, error: { message: 'x' } };
globalThis.__fake.supabase.functions = { invoke: async (name, { body }) => (sent.push([name, body.title, body.userIds]), reply) };
let tree;
await act(async () => { tree = create(React.createElement(ToastHost)); });
await act(async () => { notifyTeamOrTell('A', '킥데이 FC 경기 취소', '…', 'boss', undefined, 'Attendance', '경기는 취소됐지만 알림을 보내지 못했어요'); await flush(); });
assert.match(JSON.stringify(tree.toJSON()), /경기는 취소됐지만 알림을 보내지 못했어요.*다시 보내기/s);
reply = { data: { sent: 3, recipients: 3, result: { data: [{ status: 'ok' }, { status: 'ok' }, { status: 'ok' }] } }, error: null };
await act(async () => { button(tree, '다시 보내기')(); await flush(); });
assert.deepEqual(sent, Array(2).fill(['notify-team', '킥데이 FC 경기 취소', undefined]), '팀 전체로 두 번째에 다시 보낸다');
assert.ok(!/보내지 못했어요/.test(JSON.stringify(tree.toJSON())), '다시 보냈는데 실패 안내가 남음');
await act(async () => tree.unmount());
console.log('check-cancel-notice OK');
