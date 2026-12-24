// 늦게 온 응답 점검: node scripts/check-late-response.mjs   (Node 22.15+/24)
// 실제 store 들을 불러오고 서비스(조회·쓰기)만 응답 시점을 조절하는 가짜로 바꾼다 (네트워크·DB 미접속).
// 팀을 바꾼 뒤 도착한 이전 팀 응답·오류·로딩 해제가 새 팀 상태를 덮지 않고, 바꾸는 순간 이전 팀 자료가 비워지는지.
// 알림: 읽음 처리 뒤 도착한 옛 조회 결과가 벨의 점을 되살리지 않는지. 실패를 모아 한 번에 보여 준다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const pending = [];
const wait = (kind, key) => new Promise((resolve, reject) => pending.push({ kind, key, resolve, reject }));
const flush = () => new Promise((r) => setTimeout(r, 0));
const take = async (kind, key) => {
  await flush();
  const i = pending.findIndex((p) => p.kind === kind && p.key === key);
  assert.ok(i >= 0, `대기 중인 ${kind}(${key}) 없음 — ${pending.map((p) => `${p.kind}(${p.key})`).join(', ')}`);
  return pending.splice(i, 1)[0];
};
globalThis.__wait = wait;
const user = { id: 'u1' };
globalThis.__auth = { getState: () => ({ session: { user } }), subscribe() {} };
const service = (names) => ({ shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(names.map((n) => `export const ${n} = (key) => globalThis.__wait(${JSON.stringify(n)}, key);`).join('\n'))}` });
const STUBS = [
  [/teamService$/, ['createTeam', 'fetchMyMemberships', 'fetchTeamMembers', 'fetchRemovalImpact', 'joinTeamByInvite', 'removeMember', 'updateMemberLevel', 'updateMemberPosition', 'updateMemberRole', 'updateMemberSkillTag', 'updateTeamHomeLocation', 'updateTeamName']],
  [/announcementsService$/, ['createAnnouncement', 'deleteAnnouncement', 'fetchAnnouncements', 'updateAnnouncement']],
  [/pollsService$/, ['castPollVote', 'createPoll', 'deletePoll', 'fetchPolls']],
  [/notificationsService$/, ['fetchNotifications', 'markAllNotificationsRead', 'markNotificationRead']],
  [/attendanceService$/, ['castVote', 'createMatch', 'deleteMatch', 'fetchMatches', 'updateMatch', 'updateMatchStatus', 'updateMatchTeamCount']],
  [/pushService$/, ['notifyTeam', 'notifyTeamOrTell', 'notifyPromotion']],
];
const code = (src) => ({ shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(src)}` });
// 정산 store 는 supabase 를 바로 부른다 — 어떤 조합이든 then 에서 기다린다
globalThis.__supabase = { from: (table) => { let team = '?'; const b = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok, no) => wait(`from:${table}`, team).then(ok, no) : (...a) => ((a[0] === 'team_id' && (team = a[1])), b)) }); return b; } };
registerHooks({
  resolve(spec, ctx, next) {
    const hit = STUBS.find(([re]) => re.test(spec));
    if (hit) return service(hit[1]);
    if (/assignmentService$/.test(spec)) return code("export const fetchAssignments = (ids) => globalThis.__wait('fetchAssignments', ids.join()); export const saveAssignments = (id) => globalThis.__wait('saveAssignments', id); export const placeMembers = saveAssignments; export const groupLabelsFor = () => ['A', 'B'];");
    if (/async-storage$/.test(spec)) return { url: 'data:text/javascript,export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };', shortCircuit: true }; // 오프라인 일정 보관
    if (/\/lib\/supabase$/.test(spec)) return code('export const supabase = globalThis.__supabase;');
    if (/authStore$/.test(spec)) return code('export const useAuthStore = globalThis.__auth;');
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) {
      try { return next(spec + '.ts', ctx); } catch { return next(spec + '.tsx', ctx); }
    }
    return next(spec, ctx);
  },
});
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
const { usePollsStore } = await import('../src/features/polls/stores/pollsStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useAssignmentStore } = await import('../src/features/assignment/stores/assignmentStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { useNotificationsStore } = await import('../src/features/notifications/stores/notificationsStore.ts');

const membership = (id) => ({ team: { id, name: id }, membershipId: `m-${id}`, role: 'admin' });
const go = (id) => useTeamStore.setState({ activeTeam: membership(id) });
const failed = [];
const check = async (name, f) => {
  pending.length = 0;
  try { await f(); } catch (e) { failed.push(`${name}: ${e.message.split('\n')[0]}`); }
};

// ── 팀 자료 store: [이름, 불러오기, 조회 이름, 조회 키, 자료 칸, 쓰기] ──
const team = (id) => (id === 'A' ? 'gA' : 'gB');
for (const [name, store, load, fetch, keyOf, field, write] of [
  ['멤버', useTeamStore, () => useTeamStore.getState().loadMembers(), 'fetchTeamMembers', (t) => t, 'members', ['updateMemberSkillTag', () => useTeamStore.getState().updateMemberSkillTag('x', '상')]],
  ['공지', useAnnouncementsStore, () => useAnnouncementsStore.getState().loadAnnouncements(), 'fetchAnnouncements', (t) => t, 'announcements', ['deleteAnnouncement', () => useAnnouncementsStore.getState().deleteAnnouncement('x')]],
  ['투표', usePollsStore, () => usePollsStore.getState().loadPolls(), 'fetchPolls', (t) => t, 'polls', ['deletePoll', () => usePollsStore.getState().deletePoll('x')]],
  ['팀 편성', useAssignmentStore, () => useAssignmentStore.getState().loadAssignments(), 'fetchAssignments', team, 'assignments', ['saveAssignments', () => useAssignmentStore.getState().place('x', [])]],
]) {
  const enter = (id) => { go(id); useAttendanceStore.setState({ teamId: id, matches: [{ id: team(id), team_id: id, votes: [], team_count: 2 }] }); };
  const row = (id) => [{ id: `m-${id}`, role: 'admin', match_id: team(id) }]; // 멤버 조회에는 늘 내 행이 들어 있다
  const seed = async () => {
    enter('A');
    load();
    (await take(fetch, keyOf('A'))).resolve(row('A'));
    await flush();
    assert.deepEqual(store.getState()[field], row('A'), '대조: A팀 자료가 들어와야 함');
  };
  await check(`${name} 전환 순간`, async () => {
    await seed();
    enter('B');
    assert.deepEqual(store.getState()[field], [], '이전 팀 자료가 남아 있음');
  });
  for (const outcome of ['성공', '실패']) await check(`${name} 늦은 조회 ${outcome}`, async () => {
    await seed();
    load();
    const late = await take(fetch, keyOf('A'));
    enter('B');
    load();
    const reqB = await take(fetch, keyOf('B'));
    outcome === '성공' ? late.resolve(row('A')) : late.reject(new Error('A팀 실패'));
    await flush();
    assert.deepEqual(store.getState()[field], [], '늦은 이전 팀 응답이 새 팀 상태에 들어감');
    assert.equal(store.getState().error, null, '이전 팀 오류가 새 팀에 뜸');
    if (name !== '멤버') assert.equal(store.getState().loading, true, '새 팀을 불러오는 중인데 로딩이 풀림');
    reqB.resolve(row('B'));
    await flush();
    assert.deepEqual(store.getState()[field], row('B'));
  });
  await check(`${name} 늦은 쓰기 실패`, async () => {
    await seed();
    write[1]()?.catch?.(() => {}); // 실패는 화면이 알린다
    const late = await take(write[0], 'x');
    enter('B');
    late.reject(new Error('A팀 쓰기 실패'));
    await flush();
    assert.equal(store.getState().error, null, '이전 팀 쓰기 오류가 새 팀에 뜸');
  });
  await check(`${name} 늦은 쓰기 성공`, async () => {
    await seed();
    write[1]()?.catch?.(() => {}); // 실패는 화면이 알린다
    const late = await take(write[0], 'x');
    enter('B');
    late.resolve();
    await flush();
    assert.equal(pending.length, 0, '이전 팀 쓰기 뒤 새 팀을 한 번 더 불러옴');
  });
}
await check('정산 전환 순간', async () => {
  go('A');
  useSettlementStore.setState({ current: { id: 's', accountNo: 'A계좌', shares: [] }, past: [{ id: 'p' }], pendingMatches: [{ matchId: 'gA' }], loaded: true });
  go('B');
  const { current, past, pendingMatches } = useSettlementStore.getState();
  assert.deepEqual([current, past, pendingMatches], [null, [], []], '이전 팀 정산·계좌가 남아 있음');
});

// ── 내 팀 목록 ──
await check('다시 불러와도 보던 팀 유지', async () => {
  go('B');
  useTeamStore.getState().loadMemberships();
  (await take('fetchMyMemberships', undefined)).resolve([membership('A'), membership('B')]);
  await flush();
  assert.equal(useTeamStore.getState().activeTeam.team.id, 'B', '첫 팀으로 바뀜');
});
await check('로그아웃 뒤 늦은 팀 목록', async () => {
  useTeamStore.getState().loadMemberships();
  const late = await take('fetchMyMemberships', undefined);
  useTeamStore.getState().reset();
  late.resolve([membership('A')]);
  await flush();
  assert.equal(useTeamStore.getState().activeTeam, null, '이전 사용자의 팀이 되살아남');
  assert.equal(useTeamStore.getState().loading, false);
});

// ── 알림 벨 ──
const bell = () => useNotificationsStore.getState();
const unread = () => bell().notifications.filter((n) => !n.is_read).length;
const row = (id) => ({ id, is_read: false });
await check('벨: 읽음 처리 뒤 도착한 옛 조회', async () => {
  useNotificationsStore.setState({ notifications: [row('n1')] });
  bell().load();
  const old = await take('fetchNotifications', 'u1');
  bell().markAllRead();
  (await take('markAllNotificationsRead', 'u1')).resolve();
  old.resolve([row('n1')]);
  await flush();
  assert.equal(unread(), 0, '읽었는데 점이 다시 켜짐');
});
await check('벨: 읽음 저장이 실패하면 서버 상태로', async () => {
  useNotificationsStore.setState({ notifications: [row('n2')] });
  const all = assert.rejects(bell().markAllRead(), /끊김/); // 화면이 알 수 있게 던진다
  (await take('markAllNotificationsRead', 'u1')).reject(new Error('끊김'));
  await all;
  assert.equal(unread(), 1, '저장이 실패했는데 읽은 것으로 보임');
  bell().load();
  (await take('fetchNotifications', 'u1')).resolve([row('n2')]);
  await flush();
  assert.equal(unread(), 1);
});
await check('벨: 하나만 읽음, 실패하면 점이 돌아옴', async () => {
  useNotificationsStore.setState({ notifications: [row('n4'), row('n5')] });
  void bell().markRead('n4');
  assert.deepEqual(bell().notifications.map((n) => n.is_read), [true, false]);
  (await take('markNotificationRead', 'n4')).reject(new Error('끊김'));
  await flush();
  assert.equal(unread(), 2);
});
await check('벨: 다른 사용자의 늦은 조회', async () => {
  useNotificationsStore.setState({ notifications: [] });
  bell().load();
  const late = await take('fetchNotifications', 'u1');
  user.id = 'u2';
  late.resolve([row('n3')]);
  await flush();
  user.id = 'u1';
  assert.equal(bell().notifications.length, 0, '이전 사용자의 알림이 보임');
});

failed.forEach((f) => console.log('FAIL', f));
assert.equal(failed.length, 0, `${failed.length}건 실패`);
console.log('check-late-response OK');
