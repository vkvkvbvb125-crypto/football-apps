// 경기 탭·공개 경기 화면 점검: node scripts/check-open-screens.mjs   (네트워크·DB 미접속)
// 서버 전(ready=false): 신청·등록·하트·채팅·검색이 어디에도 없고, 내 참여는 실제 투표로만. 서버 뒤: 두 번 누름 = 1회, 실패 = 된 척하지 않음, 채팅·관리는 권한대로, 계정이 바뀌면 비움.
import assert from 'node:assert/strict';
import { React, act, alerts, button, create, flush, nav, navs, shows, texts } from './screen-harness.mjs';

const { DiscoverScreen } = await import('../src/features/discover/screens/DiscoverScreen.tsx');
const { OpenMatchScreen } = await import('../src/features/discover/screens/OpenMatchScreen.tsx');
const { PublishMatchScreen } = await import('../src/features/discover/screens/PublishMatchScreen.tsx');
const { openMatches } = await import('../src/features/discover/openMatchService.ts');
const { useOpenMatchStore } = await import('../src/features/discover/openMatchStore.ts');
const { ToastHost, hideToast } = await import('../src/components/Toast.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const useAuthStore = globalThis.__auth; // harness 가 바꿔 끼운 로그인 store
await import('../src/lib/sessionCleanup.ts');

const hour = (n) => new Date(Date.now() + n * 3600_000).toISOString();
const membership = (role) => ({ team: { id: 'A', name: 'A팀', invite_code: 'C', home_place_name: null, home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' }, membershipId: 'm1', role });
const vote = (status) => [{ id: 'v', match_id: 'x', team_member_id: 'm1', status, created_at: hour(-9), updated_at: hour(-9) }];
const match = (id, at, votes = []) => ({ id, team_id: 'A', match_date: hour(at), location: `${id}구장`, capacity: 10, status: 'upcoming', type: 'internal', opponent_name: null, vote_deadline: null, team_count: 2, waitlist_enabled: true, match_votes: votes, votes });
const teamMatches = [match('갈', 48, vote('attend')), match('안갈', 72), match('지난', -72, vote('attend'))];
const game = (o = {}) => ({ id: 'g', title: '저녁 풋살', start: hour(48), place: '잠실', region: '서울', size: 5, count: 8, capacity: 10, fee: 10000, meetBefore: 10, note: null, approval: false, status: 'open', hostName: '왕십리', hostSeats: 6, mine: 'none', waitPosition: 0, liked: false, ...o });

async function open(Screen, { role = 'admin', params = {}, matches = teamMatches } = {}) {
  hideToast();
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership(role), memberships: [membership(role)], members: [] });
    useAttendanceStore.setState({ teamId: 'A', matches, loaded: true, error: null, loadMatches: async () => {} });
  });
  navs.length = alerts.length = 0;
  let r;
  await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(Screen, { navigation: { ...nav, replace: (...a) => navs.push(a) }, route: { params } }), React.createElement(ToastHost))); });
  await act(async () => { await flush(); });
  return r;
}
const labels = (r) => r.root.findAll((n) => n.type === 'Pressable').map((n) => n.props.accessibilityLabel ?? '');
const all = (r) => [...texts(r), ...labels(r)].join(' | ');
const press = (r, label, times = 1) => act(async () => { const go = button(r, label); for (let i = 0; i < times; i++) void go(); for (let i = 0; i < 4; i++) await flush(); });
const tab = (r, name) => act(async () => { r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab' && texts({ root: n }).join('').startsWith(name)).at(-1).props.onPress(); await flush(); });
const close = (r) => act(async () => r.unmount());

// ── 서버 전: 지금 앱 ──
assert.equal(openMatches.ready, false, '서버가 없는데 공개 경기가 열려 있음');
const HIDDEN = /관심|참석하기|신청|경기 등록|경기 검색|채팅|모집중|신고/;
for (const role of ['admin', 'member']) {
  const r = await open(DiscoverScreen, { role });
  assert.ok(shows(r, '갈구장') && shows(r, '안갈구장') && !shows(r, '지난구장'));
  assert.doesNotMatch(all(r), HIDDEN, role);
  assert.equal(/경기 만들기/.test(all(r)), role === 'admin');
  await tab(r, '내 참여');
  assert.deepEqual([shows(r, '갈구장'), shows(r, '안갈구장'), shows(r, '지난구장')], [true, false, true], '내 참여는 내가 참석한 경기만');
  assert.doesNotMatch(all(r), HIDDEN, role);
  await close(r);
}
{ const r = await open(DiscoverScreen, { params: { tab: 'mine' }, matches: [] }); assert.ok(shows(r, '참석한 경기가 없어요')); await close(r); }
for (const [Screen, words] of [[OpenMatchScreen, '경기를 찾을 수 없어요'], [PublishMatchScreen, '아직 등록할 수 없어요']]) { const r = await open(Screen, { params: { id: 'g' } }); assert.ok(shows(r, words)); assert.doesNotMatch(labels(r).join(), /참석|모집/); await close(r); }

// ── 서버 뒤 ──
let list, calls, reply;
const reset = (o) => { list = [game(o)]; calls = []; reply = {}; useOpenMatchStore.setState({ list: null, failed: false }); };
const call = (name) => async (...a) => { calls.push([name, ...a]); if (reply[name] instanceof Error) throw reply[name]; return typeof reply[name] === 'function' ? reply[name]() : reply[name]; };
Object.assign(openMatches, { ready: true, list: async () => list, people: async () => [{ id: 'p1', name: '김○○', position: 'FW', state: 'requested', me: false }], messages: async () => { calls.push(['messages']); return [{ id: 'm', from: 'p1', name: '김민준', body: '안녕', at: hour(-1), mine: false }]; },
  ...Object.fromEntries(['join', 'leave', 'like', 'publish', 'setStatus', 'decide', 'send', 'report', 'block'].map((n) => [n, call(n)])) });
const did = (name) => calls.filter((c) => c[0] === name).length;

reset();
let r = await open(OpenMatchScreen, { params: { id: 'g' } });
await press(r, '참석하기');
reply.join = new Error('network');
await press(r, '참석 확정', 2);
assert.equal(did('join'), 1, '두 번 눌러 두 번 신청함');
assert.ok(!shows(r, '확정됐어요') && button(r, '참석 확정'), '실패했는데 참석한 것처럼 보임');
reply.join = () => { list = [game({ mine: 'joined', count: 9 })]; return 'joined'; };
await press(r, '참석 확정');
assert.ok(shows(r, '참석이 확정됐어요') && button(r, '참석 취소'));
await close(r);

// 채팅: 확정 전에는 읽지도 않는다. 확정되면 읽고 쓴다. 실패하면 적은 글이 남는다
for (const mine of ['none', 'waiting', 'requested']) { reset({ mine }); r = await open(OpenMatchScreen, { params: { id: 'g' } }); await tab(r, '채팅'); assert.ok(shows(r, '참석이 확정되면') && !shows(r, '안녕') && did('messages') === 0, mine); await close(r); }
reset({ mine: 'joined' });
r = await open(OpenMatchScreen, { params: { id: 'g' } });
await tab(r, '채팅');
const box = () => r.root.findAll((n) => n.type === 'TextInput' && n.props.accessibilityLabel === '메시지').at(-1).props;
await act(async () => box().onChangeText('곧 가요'));
reply.send = new Error('network');
await press(r, '보내기', 2);
assert.deepEqual([did('send'), box().value], [1, '곧 가요']);
reply.send = undefined;
await press(r, '보내기');
assert.deepEqual([did('send'), box().value], [2, '']);
await press(r, '김민준, 안녕');
assert.match(all(r), /신고/);
await close(r);

// 관리: 연 팀의 팀장만. 취소는 확인을 거친다. 취소·지난 경기는 누를 것이 없다
for (const [mine, manage] of [['none', false], ['joined', false], ['host', true]]) { reset({ mine }); r = await open(OpenMatchScreen, { params: { id: 'g' } }); assert.equal(/모집 마감/.test(all(r)), manage, mine); if (manage) { await press(r, '경기 취소'); assert.equal(did('setStatus'), 0); assert.equal(alerts.length, 1); await press(r, '김○○ 승인', 2); assert.equal(did('decide'), 1); } await close(r); }
for (const o of [{ status: 'cancelled' }, { start: hour(-48) }]) { reset({ mine: 'joined', ...o }); r = await open(OpenMatchScreen, { params: { id: 'g' } }); assert.doesNotMatch(labels(r).join(), /참석|신청 취소|보내기/); await close(r); }

// 하트: 실패하면 되돌아온다
reset();
r = await open(DiscoverScreen);
reply.like = new Error('network');
await press(r, '관심 등록, 저녁 풋살');
assert.deepEqual([useOpenMatchStore.getState().list[0].liked, shows(r, '저장하지 못했어요')], [false, true]);
await close(r);

// 등록: 팀장만. 빈칸이 있으면 보내지 않는다
r = await open(PublishMatchScreen, { role: 'member' });
assert.ok(shows(r, '팀장이 등록해요'));
await close(r);
r = await open(PublishMatchScreen);
await press(r, '모집 시작하기');
assert.deepEqual([did('publish'), shows(r, '경기 이름을 적어 주세요')], [0, true]);
await close(r);

// 계정이 바뀌면 앞사람 목록은 비고, 늦게 온 답도 버린다
let late;
openMatches.list = () => new Promise((ok) => { late = ok; });
const loading = useOpenMatchStore.getState().load();
await act(async () => useAuthStore.setState({ session: { user: { id: 'u2', email: 'b@example.com' } } }));
late([game()]);
await loading;
assert.equal(useOpenMatchStore.getState().list, null);
console.log('경기 탭·공개 경기 화면 점검 통과');
process.exit(0);
