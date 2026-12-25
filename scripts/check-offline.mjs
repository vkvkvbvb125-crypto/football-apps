// 오프라인 점검 (시안 71·72): node scripts/check-offline.mjs   (서버·기기 저장소는 가짜)
// 끊기면 저장을 보내지 않고 이유를 알리는지, 기기에 남는 것이 무엇인지, 언제 지우는지, 로그인 확인이 막혔을 때 어느 화면인지.
import assert from 'node:assert/strict';
import { React, act, create, flush, nav, pending, shows, storage, take } from './screen-harness.mjs';

process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://server';
let up = true;
const sent = [];
globalThis.fetch = async (url, init) => { sent.push(`${init?.method ?? 'GET'} ${url}`); if (!up) throw new TypeError('Network request failed'); return { ok: true, status: 200 }; };

const { onlineFetch, probe, useOnline, OFFLINE_MESSAGE } = await import('../src/lib/online.ts');
const S = await import('../src/lib/savedSchedule.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { voteWithToast } = await import('../src/features/attendance/voteToast.ts');
const { errorText } = await import('../src/lib/useLock.ts');
await import('../src/lib/sessionCleanup.ts');
const { SavedScheduleScreen } = await import('../src/features/offline/SavedScheduleScreen.tsx');
const { ConnectionErrorScreen } = await import('../src/features/offline/ConnectionErrorScreen.tsx');
const { RootNavigator } = await import('../src/navigation/RootNavigator.tsx');
const auth = globalThis.__auth;
const settle = async () => { for (let i = 0; i < 8; i++) await flush(); };
const online = () => useOnline.getState().online;
const rest = (method, path = 'attendance_votes') => onlineFetch(`http://server/rest/v1/${path}`, { method });

// ── 1. 연결 상태와 저장 막기 ──
await rest('GET');
assert.equal(online(), true);
up = false;
await assert.rejects(rest('GET'));
await settle();
assert.equal(online(), false, '요청도 확인도 실패했는데 연결된 것으로 봄');
sent.length = 0;
for (const send of [() => rest('POST'), () => rest('PATCH'), () => rest('DELETE'), () => rest('POST', 'rpc/delete_my_account'), () => onlineFetch('http://server/functions/v1/notify-team', { method: 'POST' })]) await assert.rejects(send(), (e) => e.message === OFFLINE_MESSAGE);
assert.deepEqual(sent.filter((s) => !/health/.test(s)), [], '오프라인인데 저장이 나감');
assert.equal(errorText({ message: `Error: ${OFFLINE_MESSAGE}` }, '다른 문구'), OFFLINE_MESSAGE, '화면이 이유를 보여 주지 못함');
// 다시 닿으면 다음 저장은 그대로 나간다 (먼저 확인하고 보낸다)
up = true;
await rest('POST');
assert.deepEqual([online(), sent.at(-1)], [true, 'POST http://server/rest/v1/attendance_votes']);
// 요청 하나만 실패하고 서버에는 닿으면 오프라인이 아니다
const ok = globalThis.fetch;
globalThis.fetch = async (url, init) => { if (/rest/.test(url)) throw new TypeError('끊김'); return ok(url, init); };
await assert.rejects(rest('GET'));
await settle();
assert.equal(online(), true);
globalThis.fetch = ok;

// 답이 없는 로그인 요청은 20초 뒤 끊는다 — 다른 요청은 그대로 기다린다
{
  const real = globalThis.setTimeout;
  const limits = [];
  globalThis.setTimeout = (fn, ms, ...a) => (ms === 20_000 ? (limits.push(fn), 0) : real(fn, ms, ...a));
  globalThis.fetch = (url, init) => (/health/.test(url) ? ok(url, init) : new Promise((_, fail) => init?.signal?.addEventListener('abort', () => fail(new DOMException('Aborted', 'AbortError')))));
  const hang = (path) => onlineFetch(`http://server${path}`, { method: 'POST' });
  const logins = ['/auth/v1/token?grant_type=password', '/auth/v1/token?grant_type=pkce', '/auth/v1/verify', '/auth/v1/user', '/auth/v1/signup', '/functions/v1/kakao-login', '/functions/v1/naver-login'].map(hang);
  for (const path of ['/auth/v1/token?grant_type=refresh_token', '/functions/v1/notify-team', '/rest/v1/users']) void hang(path).catch(() => {}); // 토큰 갱신은 따로 15초
  await settle();
  assert.equal(limits.length, logins.length, '시간 제한이 로그인 요청에만 걸려야 함');
  limits.forEach((fn) => fn());
  for (const p of logins) await assert.rejects(p, /Network request failed/);
  globalThis.setTimeout = real;
  globalThis.fetch = ok;
  await settle();
  assert.equal(online(), true);
}

// ── 2. 기기에 남는 것: 경기 시각·장소·상대와 내 응답만 ──
const inDays = (d) => new Date(Date.now() + d * 86400_000).toISOString();
const vote = (id, status = 'attend') => ({ id: `v${id}`, team_member_id: id, status, updated_at: inDays(-1) });
const match = (id, team, d, more = {}) => ({ id, team_id: team, match_date: inDays(d), location: '잠실', address: '비밀 주소', location_pending: false, opponent_name: null, status: 'open', capacity: 10, votes: [vote('me'), vote('SECRET-MEMBER', 'absent')], account_no: 'SECRET-ACCOUNT', settlement: { paid: 'SECRET-PAID' }, ...more });
const team = (id) => ({ team: { id, name: `${id}팀`, sport: 'futsal', invite_code: 'SECRET-CODE' }, membershipId: 'me', role: 'admin' });
const load = async (id, matches) => {
  useTeamStore.setState({ activeTeam: team(id), memberships: [team(id)], members: [] });
  await settle();
  void useAttendanceStore.getState().loadMatches();
  (await take('fetchMatches', id)).resolve(matches);
  await settle();
};
await load('A', [match('late', 'A', 5, { location_pending: true }), match('soon', 'A', 2), match('old', 'A', -3), match('other', 'B', 1)]);
const raw = storage.get('kickday.schedule');
assert.ok(raw, '일정을 보관하지 않음');
assert.doesNotMatch(raw, /SECRET|비밀/, '계좌·남의 투표·초대 코드가 기기에 남음');
const disk = JSON.parse(raw);
assert.deepEqual([Object.keys(disk).sort(), Object.keys(disk.matches[0]).sort()], [['format', 'matches', 'membershipId', 'savedAt', 'teamId', 'teamName', 'userId'], ['id', 'location', 'match_date', 'myVote', 'opponent_name']]);
assert.deepEqual(disk.matches.map((m) => [m.id, m.location, m.myVote]), [['soon', '잠실', 'attend'], ['late', null, 'attend']], '지난 경기·다른 팀 경기를 보관함');

// 투표가 막히면 까닭을 알린다
const toasts = [];
const { ToastHost } = await import('../src/components/Toast.tsx');
let host;
await act(async () => { host = create(React.createElement(ToastHost)); });
useOnline.setState({ online: false });
await act(async () => { await voteWithToast('soon', 'absent'); await settle(); });
assert.ok(shows(host, OFFLINE_MESSAGE), '오프라인 투표 실패 이유가 없음');

// ── 3. 화면 72: 저장 시각, 보관한 경기, 투표 버튼 없음. 다른 팀 것은 보여 주지 않는다 ──
const mounted = [];
const screen = async (C, props = {}) => { let r; await act(async () => { r = create(React.createElement(C, { navigation: nav, ...props })); await settle(); }); mounted.push(r); return r; };
const seventyTwo = await screen(SavedScheduleScreen, { teamId: 'A' });
assert.ok(shows(seventyTwo, '오프라인') && shows(seventyTwo, S.savedAtLabel(disk.savedAt)) && shows(seventyTwo, '잠실'));
const labels = seventyTwo.root.findAll((n) => n.type === 'Pressable').map((n) => n.props.accessibilityLabel);
assert.deepEqual(labels, ['다시 연결'], '오프라인 화면에 저장하는 버튼이 있음');
assert.ok(shows(await screen(SavedScheduleScreen, { teamId: 'B' }), '저장된 경기가 없어요'), '다른 팀 일정이 보임');

await act(async () => { mounted.splice(0).forEach((r) => r.unmount()); });

// ── 3-1. 주인 확인: 지금 로그인한 사람의 지금 소속일 때만. 확인할 수 없으면 보여 주지 않는다 ──
const NONE = { memberships: [], activeTeam: null, loaded: false, membershipsFailed: false };
const sees = async (authState, teamState, device = disk) => {
  await act(async () => {
    storage.set('kickday.schedule', typeof device === 'string' ? device : JSON.stringify(device));
    S.useSavedSchedule.setState({ saved: undefined });
    auth.setState({ session: null, initialized: true, unreachable: false, lastUserId: null, ...authState });
    useTeamStore.setState({ ...NONE, ...teamState });
    await settle();
  });
  const list = await screen(SavedScheduleScreen);
  const link = await screen(ConnectionErrorScreen);
  const seen = [shows(list, '잠실'), shows(link, '저장된 일정 보기')];
  await act(async () => { mounted.splice(0).forEach((r) => r.unmount()); });
  assert.equal(seen[0], seen[1], '71 과 72 가 서로 다르게 판단함');
  return seen[0];
};
const signedIn = (id) => ({ session: { user: { id } } });
const mineNow = { memberships: [team('A')], loaded: true };
assert.equal(await sees(signedIn('u1'), mineNow), true);
assert.equal(await sees(signedIn('u2'), mineNow), false, '다른 계정으로 로그인했는데 앞사람 일정이 보임');
assert.equal(await sees({}, mineNow), false, '로그아웃했거나 서버가 로그인을 거절했는데 보임');
assert.equal(await sees(signedIn('u1'), { memberships: [team('B')], loaded: true }), false, '나간 팀의 일정이 보임');
assert.equal(await sees(signedIn('u1'), { loaded: true }), false, '속한 팀이 없는데 보임');
assert.equal(await sees(signedIn('u1'), { memberships: [{ ...team('A'), membershipId: 'again' }], loaded: true }), false, '나갔다 다시 들어온 팀의 옛 일정이 보임');
// 연결이 없을 때: 팀 목록을 아직 못 읽었으면 저장할 때 확인된 소속까지, 세션을 새로 못 받으면 기기에 남은 로그인으로 확인한다
assert.equal(await sees(signedIn('u1'), { loaded: true, membershipsFailed: true }), true);
assert.equal(await sees({ unreachable: true, lastUserId: 'u1' }, {}), true, '만료된 로그인을 새로 받지 못했을 뿐인데 내 일정이 안 보임');
assert.equal(await sees({ unreachable: true, lastUserId: 'u2' }, {}), false);
assert.equal(await sees({ unreachable: true, lastUserId: null }, {}), false, '누구인지 모르는데 보임');
assert.equal(await sees({ initialized: false, lastUserId: undefined }, {}), false, '확인하기 전에 보임');
// 예전 형식·깨진 값은 보여 주지 않고 지운다
const { format, membershipId, ...legacy } = disk;
for (const bad of [legacy, { ...disk, membershipId: undefined }, { ...disk, userId: '' }, { ...disk, matches: null }, { ...disk, matches: [null] }, { ...disk, matches: [{ id: 'x', match_date: '언젠가' }] }, { ...disk, savedAt: 'x' }, [], 'null', '{"깨진', '"글"']) {
  assert.equal(await sees(signedIn('u1'), mineNow, bad), false, `주인을 확인할 수 없는 값이 보임: ${JSON.stringify(bad)}`);
  if (bad !== 'null') assert.ok(!storage.has('kickday.schedule'), '쓸 수 없는 값이 기기에 남음');
}
await act(async () => { auth.setState({ ...signedIn('u1'), initialized: true }); useTeamStore.setState({ ...NONE, ...mineNow, activeTeam: team('A') }); await S.saveSchedule(disk); await settle(); });
pending.length = 0;

// ── 4. 지우기: 팀에서 나감 · 다른 계정 · 로그아웃(계정 삭제도 같은 길) ──
const has = () => storage.has('kickday.schedule');
const reread = async (list) => { void useTeamStore.getState().loadMemberships(); (await take('fetchMyMemberships', '나')).resolve(list); await settle(); };
useOnline.setState({ online: true });
await reread([team('A'), team('B')]);
assert.ok(has(), '그대로인 팀인데 지움');
await reread([team('B')]);
assert.deepEqual([has(), S.useSavedSchedule.getState().saved], [false, null], '나간 팀 일정이 기기에 남음');
await load('A', [match('soon', 'A', 2)]);
await S.keepScheduleIf((s) => s.userId === 'u1');
assert.ok(has());
await S.keepScheduleIf((s) => s.userId === 'u2');
assert.ok(!has(), '다른 계정이 앞사람의 일정을 볼 수 있음');
// 로그아웃 직전에 떠난 저장이 뒤늦게 끝나도 되살아나지 않는다
const slow = globalThis.__storage.setItem;
globalThis.__storage.setItem = async (...a) => { await new Promise((r) => setTimeout(r, 20)); return slow(...a); };
auth.setState({ session: { user: { id: 'u1' } }, unreachable: false });
void S.saveSchedule(disk);
auth.setState({ session: null });
await new Promise((r) => setTimeout(r, 60));
globalThis.__storage.setItem = slow;
assert.ok(!has(), '로그아웃 뒤 일정이 되살아남');

// ── 5. 전체 오류(71): 로그인 확인·팀 목록이 막히면 로그인 화면이나 팀 만들기로 보내지 않는다 ──
const user = { user: { id: 'u1' } };
const root = async (authState, teamState) => {
  pending.length = 0;
  auth.setState({ session: user, initialized: true, unreachable: false, ...authState });
  let r;
  await act(async () => { r = create(React.createElement(RootNavigator)); });
  await act(async () => { useTeamStore.setState({ activeTeam: null, memberships: [], loaded: true, membershipsFailed: false, ...teamState }); await settle(); });
  const names = r.root.findAll((n) => n.type === 'Stack.Screen').map((n) => n.props.name);
  await act(async () => r.unmount());
  return names;
};
assert.deepEqual(await root({ session: null, unreachable: true }), ['ConnectionError', 'SavedSchedule'], '연결이 끊겼을 뿐인데 로그인 화면');
assert.deepEqual(await root({}, { membershipsFailed: true }), ['ConnectionError', 'SavedSchedule'], "팀을 못 불러왔을 뿐인데 '팀 만들기'");
assert.equal((await root({ session: null }))[0], 'Login');
assert.deepEqual(await root({}, {}), ['TeamOnboarding']);
const main = await root({}, { activeTeam: team('A'), memberships: [team('A')], membershipsFailed: true });
for (const name of ['Main', 'MyPage', 'Records', 'AppSettings', 'Notifications', 'Members', 'PastSettlements', 'TeamSettings']) assert.ok(main.includes(name), `${name} 화면이 걸려 있지 않음`);
// 끊긴 채 처음 열면: 서버 라이브러리가 다시 시도하는 동안(약 7초) 기다리지 않고 바로 71. 연결되면 누르지 않아도 이어진다
{
  const names = (r) => r.root.findAll((n) => n.type === 'Stack.Screen').map((n) => n.props.name);
  const boot = async (authState) => {
    pending.length = 0;
    up = false;
    auth.setState({ session: null, initialized: false, unreachable: false, lastUserId: 'u1', ...authState });
    useTeamStore.setState({ ...NONE });
    useOnline.setState({ online: true });
    let r;
    await act(async () => { r = create(React.createElement(RootNavigator)); await settle(); });
    return r;
  };
  // 로그인은 살아 있고 팀 목록 조회가 다시 시도하느라 답이 없다
  let r = await boot({ session: user, initialized: true });
  assert.deepEqual(names(r), ['TeamLoading']);
  await act(async () => { await rest('GET').catch(() => {}); await settle(); }); // 첫 요청이 실패함
  assert.deepEqual(names(r), ['ConnectionError', 'SavedSchedule'], '끊긴 것을 알고도 로딩에 머묾');
  const before = pending.filter((p) => p.kind === 'fetchMyMemberships').length;
  up = true;
  await act(async () => { await probe(); await settle(); });
  assert.equal(pending.filter((p) => p.kind === 'fetchMyMemberships').length, before + 1, '연결됐는데 스스로 이어 가지 않음');
  await act(async () => { pending.filter((p) => p.kind === 'fetchMyMemberships').at(-1).resolve([team('A')]); await settle(); });
  assert.equal(names(r)[0], 'Main');
  // 멈춰 있던 옛 조회가 뒤늦게 실패해도 보던 화면을 내리지 않는다
  await act(async () => { pending.filter((p) => p.kind === 'fetchMyMemberships')[0].reject(new Error('늦은 실패')); await settle(); });
  assert.equal(names(r)[0], 'Main');
  await act(async () => r.unmount());
  // 로그인 확인부터 막힘 → 연결되면 다시 확인한다
  let checks = 0;
  r = await boot({ checkSession: async () => void checks++ });
  await act(async () => { await probe(); await settle(); });
  assert.equal(names(r)[0], 'ConnectionError');
  up = true;
  await act(async () => { await probe(); await settle(); });
  assert.equal(checks, 1);
  await act(async () => r.unmount());
}
// 느린 연결: 답이 늦는 것만으로 끊긴 것으로 보지 않는다. 두 번 기다려도 답이 없을 때만 끊긴 것이다
{
  const [realTimeout, answer] = [globalThis.setTimeout, globalThis.fetch];
  globalThis.setTimeout = (fn, ms, ...a) => realTimeout(fn, ms >= 1000 ? ms / 100 : ms, ...a); // 5초·10초를 50·100ms 로
  const slow = (ms) => (_u, init) => new Promise((ok, no) => { const t = realTimeout(() => ok({ ok: true, status: 200 }), ms); init?.signal?.addEventListener('abort', () => { clearTimeout(t); no(new Error('abort')); }); });
  useOnline.setState({ online: true });
  const seen = [];
  const off = useOnline.subscribe((s) => seen.push(s.online));
  globalThis.fetch = slow(80); // 8초 걸려 답한다
  assert.deepEqual([await probe(), seen], [true, []], '느린 연결을 끊김으로 봄');
  globalThis.fetch = slow(100000);
  const waitingProbe = probe();
  await new Promise((ok) => realTimeout(ok, 20));
  const hold = globalThis.fetch;
  globalThis.fetch = answer; // 확인하는 사이 다른 요청이 답을 받았다
  await rest('GET');
  globalThis.fetch = hold;
  assert.deepEqual([await waitingProbe, seen], [true, []], '다른 요청이 됐는데 끊김으로 봄');
  assert.deepEqual([await probe(), seen], [false, [false]], '아무 답이 없는데 연결된 것으로 봄');
  off();
  globalThis.setTimeout = realTimeout;
  globalThis.fetch = answer;
  await probe();
  assert.equal(online(), true);
}
useTeamStore.setState({ ...NONE, ...mineNow, activeTeam: team('A') });

// 확인하지 못한 동안에는 저장해 둔 일정을 지우지 않고, 정말 로그아웃된 상태면 지운다
await S.saveSchedule(disk);
await root({ session: null, unreachable: true });
assert.ok(has(), '연결이 안 됐을 뿐인데 저장된 일정을 지움');
useTeamStore.setState(NONE);
auth.setState({ session: null, unreachable: true, lastUserId: 'u1' });
const seventyOne = await screen(ConnectionErrorScreen);
assert.ok(shows(seventyOne, '저장된 일정 보기'));
await act(async () => { mounted.splice(0).forEach((r) => r.unmount()); });
await root({ session: null });
assert.ok(!has(), '로그아웃된 채 열었는데 일정이 남음');
await probe();
console.log('check-offline OK');
process.exit(0); // 다시 확인하는 타이머를 기다리지 않는다
