// 홈 안내 점검: node scripts/check-home-tour.mjs   (네트워크·DB·소리 없음)
// 새로 팀이 생긴 사람에게 한 번만 / 건너뛰기·뒤로 가기 / 다시 보기 / 없는 버튼 건너뛰기 / 팀장·팀원 문구 / 안내 중 투표·이동 없음 / 덮개가 남지 않음 / 말풍선 자리.
// 진짜 누름이 막히는지는 브라우저로 본다: kickday-preview/motion.mjs '홈 안내'.
import assert from 'node:assert/strict';
import { React, act, appState, button, create, flush, nav, navs, pending, shows, storage, texts } from './screen-harness.mjs';

const { useTour, targets, tourKey, tourText, STEPS } = await import('../src/features/tour/tourStore.ts');
const { HomeTour, placeBubble } = await import('../src/features/tour/HomeTour.tsx');
const { HomeScreen } = await import('../src/features/home/screens/HomeScreen.tsx');
const { AppSettingsScreen } = await import('../src/features/account/AppSettingsScreen.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
const { usePollsStore } = await import('../src/features/polls/stores/pollsStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { keepInvite, clearInvite } = await import('../src/features/team/stores/pendingInviteStore.ts');
const { useOpenSheets } = await import('../src/components/Modal.tsx');
const { hideToast, showToast } = await import('../src/components/Toast.tsx');
const { useHandoff } = await import('../src/lib/handoff.ts');

// 기다리는 시간을 모두 같은 비율로 줄인다 — 순서는 그대로
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms = 0, ...a) => realTimeout(fn, ms / 5, ...a);

const auth = globalThis.__auth;
const noop = async () => {};
const wait = (ms) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });
const later = () => wait(700); // 홈이 자리 잡기를 기다리는 시간 + 재는 시간
const team = (id, role) => ({ team: { id, name: `${id}팀`, sport: 'futsal' }, membershipId: 'm1', role });
const game = { id: 'g1', team_id: 'A', match_date: new Date(Date.now() + 2 * 86400_000).toISOString(), location: '잠실', location_pending: false, latitude: null, longitude: null, vote_deadline: null, status: 'open', capacity: 10, team_count: 2, match_type: 'intra', opponent_name: null, votes: [] };
const signIn = (id) => act(() => auth.setState({ session: { user: { id, email: 'x@example.com' } } }));
const out = () => act(async () => { useTeamStore.getState().reset(); await flush(); });
/** 팀이 생긴다. fresh: 팀이 없는 것을 본 뒤에 만들거나 들어왔다 / 아니면 열자마자 팀이 있는 계정 */
const enter = (role, fresh, matches = [game], id = 'A') => act(async () => {
  if (fresh) useTeamStore.setState({ loaded: true, membershipsFailed: false, memberships: [], activeTeam: null });
  const m = team(id, role);
  useTeamStore.setState({ loaded: true, memberships: [m], activeTeam: m, loadMembers: noop });
  for (const s of [useAnnouncementsStore, usePollsStore, useSettlementStore]) s.setState({ loaded: true, load: noop, loadAnnouncements: noop, loadPolls: noop });
  useAttendanceStore.setState({ teamId: id, matches, loaded: true, error: null, loadMatches: noop });
  await flush();
});
let lost = new Set(); // 재면 크기가 없는 버튼
const nodes = new Map();
const mock = (el) => {
  const box = el.type === 'ScrollView' ? [0, 60, 390, 700] : el.type === 'Pressable' || el.props.collapsable === false ? [20, 200, 100, 48] : [0, 0, 390, 844];
  const node = { measureInWindow: (ok) => ok(...(Object.entries(targets).some(([k, t]) => t.current === node && lost.has(k)) ? [0, 0, 0, 0] : box)), scrollTo() {}, getInnerViewRef: () => node };
  nodes.set(node, el);
  return node;
};
let r;
const open = async () => {
  hideToast(); navs.length = pending.length = 0;
  await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(HomeScreen, { navigation: nav }), React.createElement(HomeTour)), { createNodeMock: mock }); await flush(); });
};
const close = async () => { await act(async () => { r.unmount(); await flush(); }); await out(); lost = new Set(); };
const step = () => { const run = useTour.getState().run; return run && run.steps[run.i]; };
const cover = () => r.root.findAll((n) => n.type === 'View' && n.props['aria-modal']);
const press = async (label) => { await act(async () => { button(r, label)(); await flush(); }); await wait(30); };
const record = (id) => JSON.parse(storage.get(tourKey(id)) ?? 'null');
const says = (s, scene, admin) => { const t = tourText(s, scene, admin); assert.ok(shows(r, t.title) && shows(r, t.body), `${s} 문구가 안 보임 — ${texts(r).slice(-6)}`); };

// ── 1. 팀장이 팀을 만들고 처음 들어왔다: 참석 → 팀 나누기 → 정산 → 일정, 그 뒤로는 다시 뜨지 않는다 ──
signIn('new');
await enter('admin', true);
await open();
assert.equal(step(), null, '홈이 자리 잡기 전에 뜸');
await later();
const order = [];
for (let i = 0; i < 4; i++) {
  order.push(step());
  says(step(), 'match', true);
  assert.ok(texts(r).includes(`${i + 1}/4`), `진행 표시 ${i + 1}/4`);
  // 뒤 화면을 모두 덮고 누름을 받는다. 투표도 이동도 없다
  assert.equal(cover().length, 1);
  assert.equal(cover()[0].props.onStartShouldSetResponder(), true, '덮개가 누름을 뒤로 흘림');
  await press(i < 3 ? '다음' : '확인');
}
assert.deepEqual(order, ['attend', 'split', 'settle', 'schedule']);
assert.deepEqual([step(), cover().length, record('new')], [null, 0, STEPS], '끝났는데 덮개나 기록이 어긋남');
assert.ok(!pending.some((p) => /vote/i.test(p.kind)) && navs.length === 0, '안내 중에 투표나 이동이 일어남');
await later();
assert.equal(step(), null, '끝낸 안내가 다시 뜸');
await close();
await enter('admin', false);
await open(); await later();
assert.equal(step(), null, '다시 열었더니 또 뜸');
await close();

// ── 2. 이미 팀이 있던 계정 (자동 로그인·새 기기·팀 전환) ──
signIn('old');
await enter('member', false);
await open(); await later();
assert.deepEqual([step(), record('old')], [null, STEPS], '기존 사용자에게 뜸');
await enter('admin', false, [game], 'B');
await later();
assert.equal(step(), null, '팀을 바꿨더니 뜸');
await close();
await enter('member', true); // 나갔다가 다른 팀에 들어와도
await open(); await later();
assert.equal(step(), null, '기존 사용자가 새 팀에 들어왔더니 뜸');
await close();
// 팀 목록을 못 읽은 것은 팀이 없는 것이 아니다
signIn('flaky');
await act(async () => useTeamStore.setState({ loaded: true, membershipsFailed: true, memberships: [], activeTeam: null }));
await enter('member', false);
await open(); await later();
assert.equal(step(), null, '연결이 끊겼다 돌아온 기존 사용자에게 뜸');
await close();

// ── 3. 팀원 문구는 다르고, 건너뛰기·뒤로 가기는 모두 끝낸다. 계정마다 따로 적는다 ──
for (const [id, leave] of [['skip', () => press('건너뛰기')], ['back', () => act(async () => { assert.equal(globalThis.__back(), true, '뒤로 가기가 앱을 닫음'); await flush(); })]]) {
  signIn(id);
  await enter('member', true);
  await open(); await later();
  says('attend', 'match', false);
  await press('다음');
  says('split', 'match', false);
  assert.ok(!shows(r, tourText('split', 'match', true).body), '팀원에게 팀장 문구가 보임');
  await leave();
  assert.deepEqual([step(), cover().length, record(id)], [null, 0, STEPS]);
  assert.equal(globalThis.__back, null, '안내가 끝났는데 뒤로 가기를 붙잡음');
  await later();
  assert.equal(step(), null);
  await close();
}
for (const s of ['split', 'settle', 'schedule']) assert.notEqual(tourText(s, 'match', true).body, tourText(s, 'match', false).body);
assert.match(tourText('attend', 'closed', false).body, /마감/);

// ── 4. 경기가 없는 새 팀: 참석 자리만 설명하고, 경기가 생기면 나머지를 이어 간다 ──
for (const role of ['admin', 'member']) {
  signIn(`empty-${role}`);
  await enter(role, true, []);
  await open(); await later();
  assert.equal(step(), 'attend');
  says('attend', 'empty', role === 'admin');
  await press('확인');
  assert.deepEqual([step(), record(`empty-${role}`)], [null, ['attend']]);
  await later();
  assert.equal(step(), null, '빈 홈에서 되풀이됨');
  await act(async () => useAttendanceStore.setState({ matches: [game] }));
  await later();
  assert.deepEqual([step(), useTour.getState().run.from, useTour.getState().run.total], ['split', 1, 4], '경기가 생겼는데 이어지지 않음');
  await close();
}

// 투표가 마감된 경기: 누를 수 없는 버튼 대신 내 응답 한 줄. 안내는 그 줄을 짚고 끝까지 이어진다
for (const role of ['admin', 'member']) for (const [status, line] of [['attend', '내 응답 · 참석'], ['absent', '내 응답 · 불참'], [null, '이 경기에는 응답하지 않았어요']]) {
  const id = `shut-${role}-${status}`;
  signIn(id);
  await enter(role, true, [{ ...game, vote_deadline: new Date(Date.now() - 3600_000).toISOString(), votes: status ? [{ id: 'v1', match_id: 'g1', team_member_id: 'm1', status, updated_at: new Date(0).toISOString() }] : [] }]);
  await open(); await later();
  assert.ok(shows(r, line) && !texts(r).includes('보류'), `${id}: ${line}`);
  assert.equal(step(), 'attend', '마감된 홈에서 첫 단계를 건너뜀');
  says('attend', 'closed', role === 'admin');
  for (let i = 0; i < 4; i++) await press(i < 3 ? '다음' : '확인');
  assert.deepEqual([step(), cover().length, record(id)], [null, 0, STEPS]);
  await close();
}

// ── 5. 찾지 못한 버튼은 건너뛰고, 모두 없으면 끝난다 ──
signIn('gone');
await enter('admin', true);
lost = new Set(['split', 'schedule']);
await open(); await later();
assert.equal(step(), 'attend');
await press('다음');
assert.equal(step(), 'settle', '없는 버튼을 건너뛰지 않음');
await press('다음');
assert.deepEqual([step(), cover().length, record('gone')], [null, 0, STEPS]);
await close();
signIn('none');
await enter('admin', true);
lost = new Set(STEPS);
await open(); await later(); await wait(100);
assert.deepEqual([step(), cover().length], [null, 0], '짚을 것이 없는데 덮개가 남음');
await close();
// 보던 버튼이 사라져도
signIn('vanish');
await enter('admin', true);
await open(); await later();
lost = new Set(['attend']);
await wait(600);
assert.equal(step(), 'split', '사라진 버튼을 계속 짚음');
await close();

// ── 6. 겹치면 기다린다: 토스트·시트·초대·로그인 전환·뒤로 간 앱(권한 창). 다른 화면으로 가면 덮개를 치우고 돌아오면 남은 것부터 ──
signIn('busy');
await enter('admin', true);
await open();
const blocks = [
  [() => showToast({ message: '팀을 만들었어요', duration: 99999 }), hideToast],
  [() => useOpenSheets.setState({ count: 1 }), () => useOpenSheets.setState({ count: 0 })],
  [() => keepInvite('abcd12345678'), clearInvite],
  [() => useHandoff.setState({ active: true }), () => useHandoff.setState({ active: false })], // 로그인 → 홈 전환
  [() => appState('inactive'), () => appState('active')],
];
for (const [i, [on]] of blocks.entries()) { // 하나씩만 켠다 — 다음 것을 켠 뒤에 앞의 것을 끈다
  await act(async () => on());
  await act(async () => blocks[i - 1]?.[1]());
  await later();
  assert.equal(step(), null, `겹쳐 뜸: ${on}`);
}
await act(async () => blocks.at(-1)[1]());
await later();
assert.equal(step(), 'attend');
await act(async () => { globalThis.__focused = false; useAnnouncementsStore.setState({ announcements: [] }); await flush(); });
assert.deepEqual([step(), cover().length], [null, 0], '다른 화면으로 갔는데 덮개가 남음');
await act(async () => { globalThis.__focused = true; useAnnouncementsStore.setState({ announcements: [] }); await flush(); });
await later();
assert.equal(step(), 'split');
// 로그아웃하면 바로 사라지고, 앱을 껐다 켠 것처럼 다시 들어오면 남은 것부터. 다른 계정에는 옮겨 가지 않는다
await out();
assert.deepEqual([step(), useTour.getState().seen, cover().length], [null, null, 0]);
signIn('busy');
await enter('admin', false);
await later();
assert.equal(step(), 'settle', '남은 단계가 이어지지 않음');
await out();
signIn('other');
await enter('admin', false);
await later();
assert.equal(step(), null, '다른 계정에 이어서 뜸');
assert.equal(record('busy'), null, '앞 계정의 기록이 남음');
await out();
signIn('busy'); // A → B → A: B 가 로그인할 때 지워졌으므로 이미 본 계정으로 여긴다
await enter('admin', false);
await later();
assert.deepEqual([step(), record('busy')], [null, STEPS], '돌아온 계정에 다시 뜸');
await close();

// ── 7. 설정의 다시 보기: 본 사람도 처음부터 ──
signIn('new');
await enter('admin', false);
navs.length = 0;
let s;
await act(async () => { s = create(React.createElement(AppSettingsScreen, { navigation: nav })); await flush(); });
await act(async () => { button(s, '홈 안내 다시 보기')(); await flush(); });
assert.deepEqual(navs, [['Main', { screen: 'Home' }]]);
await act(async () => s.unmount());
await open(); await later();
assert.deepEqual([step(), useTour.getState().run.total], ['attend', 4]);
await press('건너뛰기');
await close();

// ── 8. 말풍선은 짚은 버튼을 가리지 않고 화면 안에 있다: 폭·높이·글자 크기·위아래 끝 ──
for (const [width, height] of [[360, 640], [390, 844], [320, 568]]) for (const fontScale of [1, 1.3, 2]) for (const y of [0, 24, 100, height / 2, height - 180, height - 60]) for (const x of [8, width / 2 - 40, width - 88]) {
  const spot = { x, y, width: 80, height: 48 };
  const p = placeBubble({ spot, width, height }, { top: 24, bottom: 24 }, fontScale);
  const [top, bottom] = p.under ? [p.top, p.top + p.maxHeight] : [height - p.bottom - p.maxHeight, height - p.bottom];
  const at = `${width}x${height} 글자 ${fontScale} 버튼 ${x},${y}`;
  assert.ok(p.left >= 16 && p.left + p.width <= width - 16, `옆으로 넘침 ${at}`);
  assert.ok(top >= 24 && bottom <= height - 24, `위아래로 넘침 ${at}`);
  assert.ok(p.under ? top >= y + 48 : bottom <= y, `버튼을 가림 ${at}`);
  assert.ok(p.maxHeight >= 200, `말풍선 자리가 좁음 ${p.maxHeight} ${at}`);
}
console.log('홈 안내: 처음 한 번, 건너뛰기·뒤로 가기, 다시 보기, 없는 버튼, 팀장·팀원, 겹침, 계정별 기록, 말풍선 자리 통과');
process.exit(0);
