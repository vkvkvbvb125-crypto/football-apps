// 팀·공지·투표 화면 점검: node scripts/check-team-screens.mjs   (네트워크·DB 미접속)
// 저장 버튼마다 두 번 누름 = 요청 1회 / 느린 응답 = 성공 표시 없음 / 실패·0행 = 안내하고 그대로, 다시 누르면 됨 / 저장 중 팀 전환 = 새 팀 화면에 안내·자료 없음, 잠금 풀림.
// 권한: 팀원에게 관리 기능이 보이지 않는다. 마지막 팀장 보호, 되돌릴 수 없는 일은 확인을 거친다.
import assert from 'node:assert/strict';
import { React, act, alerts, appState, button, create, flush, nav, navs, notices, pending, shows, take, texts } from './screen-harness.mjs';

nav.setParams = (p) => navs.push(['setParams', p]);
const { TeamHomeScreen } = await import('../src/features/team/screens/TeamHomeScreen.tsx');
const { MembersScreen } = await import('../src/features/team/screens/MembersScreen.tsx');
const { TeamSettingsScreen } = await import('../src/features/team/screens/TeamSettingsScreen.tsx');
const { RegionScreen } = await import('../src/features/team/screens/RegionScreen.tsx');
const { AnnouncementsScreen } = await import('../src/features/announcements/screens/AnnouncementsScreen.tsx');
const { AnnouncementScreen } = await import('../src/features/announcements/screens/AnnouncementScreen.tsx');
const { nextDay, regularLabel } = await import('../src/features/team/components/RegularMatchSheet.tsx');
const { ToastHost, hideToast, showToast } = await import('../src/components/Toast.tsx');
const { PAST_SETTLEMENT_NOTE } = await import('../src/features/settlement/utils/leaving.ts');
const { UNDO_MS, useHidden } = await import('../src/lib/deferredDelete.ts');
await import('../src/lib/sessionCleanup.ts');
const { errorText } = await import('../src/lib/useLock.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
const { usePollsStore } = await import('../src/features/polls/stores/pollsStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');

const team = (id) => ({ id, name: `${id}팀`, invite_code: `CODE-${id}`, home_place_name: `${id}지역`, home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' });
const membership = (id, role) => ({ team: team(id), membershipId: 'm1', role });
const people = (role, otherAdmin) => [1, 2, 3].map((i) => ({ id: `m${i}`, userId: `u${i}`, displayName: `팀원${i}`, role: i === 1 ? role : i === 2 && otherAdmin ? 'admin' : 'member', skillTag: '중', position: null, avatarUrl: null }));
const post = (id, pinned = false) => ({ id, team_id: 'A', author_id: 'm1', title: `제목${id}`, body: `본문${id}`, is_pinned: pinned, created_at: '2026-12-20T00:00:00Z', updated_at: '2026-12-20T00:00:00Z' });
const poll = (id, more = {}) => ({ id, team_id: 'A', author_id: 'm1', question: `질문${id}`, options: ['토요일', '일요일'], deadline: null, created_at: '2026-12-20T00:00:00Z', responses: [{ id: 'r', poll_id: id, team_member_id: 'm2', option_index: 0 }], ...more });

async function open(Screen, role, { params = {}, otherAdmin = false, posts = [post('1', true), post('2')], polls = [poll('p')] } = {}) {
  hideToast();
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership('Z', role), members: [] });
    useTeamStore.setState({ memberships: [membership('A', role)], activeTeam: membership('A', role), members: people(role, otherAdmin) });
    useAnnouncementsStore.setState({ announcements: posts, loaded: true });
    usePollsStore.setState({ polls, loaded: true });
    useAttendanceStore.setState({ teamId: 'A', matches: [], loaded: true });
  });
  navs.length = alerts.length = notices.length = 0;
  let r;
  await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(Screen, { navigation: nav, route: { params } }), React.createElement(ToastHost))); });
  await act(async () => { await flush(); });
  if (Screen !== TeamSettingsScreen) pending.length = 0; // 화면이 처음 부르는 조회는 버린다
  return r;
}
const press = (r, label) => act(async () => { void button(r, label)(); await flush(); });
const twice = (r, label) => act(async () => { const go = button(r, label); void go(); void go(); await flush(); });
const yes = () => act(async () => { void alerts.pop().buttons.at(-1).onPress(); await flush(); });
const type = (r, label, text) => act(async () => r.root.findAll((n) => n.type === 'TextInput' && n.props.accessibilityLabel === label).at(-1).props.onChangeText(text));
const answer = async (kind, key, how, value) => { const q = await take(kind, key); await act(async () => { q[how](value); for (let i = 0; i < 4; i++) await flush(); }); return q; };
const count = (kind) => pending.filter((p) => p.kind === kind).length;
const has = (r, label) => r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityLabel === label).length > 0 || texts(r).includes(label);
const close = (r) => act(async () => r.unmount());
const sheetOpen = (r, title) => r.root.findAll((n) => n.type === 'Modal' && n.props.visible && texts({ root: n }).includes(title)).length > 0;
const settings = { data: { default_weekdays: [5], default_time: '20:00:00', default_capacity: 12 }, error: null };
const loadSettings = async (r, id = 'A') => { await answer('from:team_settings', id, 'resolve', settings); pending.length = 0; };

// ── 저장 버튼: 두 번 누름 · 느림 · 실패 · 0행 · 팀 전환 ──
const cases = [
  { name: '팀 이름', Screen: TeamSettingsScreen, prepare: async (r) => { await loadSettings(r); await type(r, '팀 이름', ' 새 이름 '); }, label: '변경 사항 저장', kind: 'updateTeamName', key: 'A', done: '팀 설정을 저장했어요', saved: () => { assert.equal(useTeamStore.getState().activeTeam.team.name, '새 이름'); assert.deepEqual(navs, [['goBack']]); }, kept: (r) => { assert.equal(useTeamStore.getState().activeTeam.team.name, 'A팀'); assert.deepEqual(navs, []); assert.equal(r.root.find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === '팀 이름').props.value, ' 새 이름 ', '실패 뒤 입력이 사라짐'); } },
  { name: '정기 경기', Screen: TeamSettingsScreen, prepare: async (r) => { await loadSettings(r); await press(r, '정기 경기'); await press(r, '일요일'); await press(r, '이대로 정하기'); }, label: '변경 사항 저장', kind: 'upsert:team_settings', key: '?', ok: { error: null }, bad: { error: { message: 'x' } }, done: '팀 설정을 저장했어요', sent: (q) => assert.deepEqual([q.row.default_weekdays, q.row.default_time, q.row.default_capacity, q.row.account_no], [[5, 6], '20:00', 12, undefined]), saved: () => assert.deepEqual(navs, [['goBack']]), kept: () => assert.deepEqual(navs, []) },
  { name: '활동 지역', Screen: RegionScreen, prepare: async (r) => { await type(r, '활동 지역', '성동구'); await act(async () => { await new Promise((ok) => setTimeout(ok, 380)); }); await answer('searchPlaces', '성동구', 'resolve', [{ address: '서울 성동구 왕십리로 1', latitude: 1, longitude: 2 }]); }, label: '서울 성동구', kind: 'updateTeamHomeLocation', key: 'A', done: '활동 지역을 서울 성동구로 바꿨어요', saved: () => { assert.equal(useTeamStore.getState().activeTeam.team.home_place_name, '서울 성동구'); assert.deepEqual(navs, [['goBack']]); }, kept: () => assert.equal(useTeamStore.getState().activeTeam.team.home_place_name, 'A지역') },
  { name: '팀장 지정', Screen: MembersScreen, prepare: (r) => press(r, '팀원3, 멤버'), label: '팀장으로 지정', ask: true, kind: 'updateMemberRole', key: 'm3', done: '팀원3님을 팀장으로 지정했어요', saved: () => assert.equal(useTeamStore.getState().members[2].role, 'admin'), kept: () => assert.equal(useTeamStore.getState().members[2].role, 'member') },
  { name: '내보내기', Screen: MembersScreen, prepare: (r) => press(r, '팀원3, 멤버'), label: '팀에서 내보내기', ask: true, impact: true, kind: 'removeMember', key: 'm3', done: '팀원3님을 내보냈어요', saved: () => assert.equal(useTeamStore.getState().members.length, 2), kept: () => assert.equal(useTeamStore.getState().members.length, 3) },
  { name: '공지 등록', Screen: AnnouncementsScreen, prepare: async (r) => { await press(r, '공지 작성'); await type(r, '제목', ' 준비물 '); await type(r, '내용', '흰 옷'); await press(r, '상단에 고정'); }, label: '공지 등록', kind: 'insert:announcements', key: '?', ok: { error: null }, bad: { error: { message: 'x' } }, done: '공지를 올렸어요', reload: ['from:announcements', 'A'], sent: (q) => assert.deepEqual([q.row.title, q.row.body, q.row.is_pinned, q.row.team_id], ['준비물', '흰 옷', true, 'A']), saved: () => assert.equal(notices.length, 1, '팀 알림은 저장된 뒤 한 번'), kept: () => assert.equal(notices.length, 0) },
  { name: '공지 삭제', Screen: AnnouncementScreen, params: { id: '2' }, prepare: (r) => press(r, '공지 수정'), label: '공지 삭제', ask: true, kind: 'delete:announcements', key: '2', ok: { data: [{ id: '2' }], error: null }, bad: { data: null, error: { message: 'x' } }, zero: true, done: '공지를 삭제했어요', saved: () => assert.deepEqual(navs, [['goBack']]), kept: () => assert.equal(useAnnouncementsStore.getState().announcements.length, 2) },
  { name: '투표 만들기', Screen: AnnouncementsScreen, prepare: async (r) => { await press(r, '투표 만들기'); await type(r, '질문', '언제?'); await type(r, '선택지 1', '토'); await type(r, '선택지 2', '일'); }, label: '투표 만들기', kind: 'insert:polls', key: '?', ok: { error: null }, bad: { error: { message: 'x' } }, done: '투표를 만들었어요', reload: ['from:polls', 'A'], sent: (q) => assert.deepEqual([q.row.question, q.row.options, q.row.deadline], ['언제?', ['토', '일'], null]), saved() {}, kept() {} },
  { name: '투표하기', role: 'member', Screen: AnnouncementsScreen, prepare: async (r) => { await press(r, '질문p'); await press(r, '일요일, 0표'); }, label: '투표 완료', kind: 'upsert:poll_responses', key: '?', ok: { error: null }, bad: { error: { message: 'x' } }, done: '투표했어요', reload: ['from:polls', 'A'], sent: (q) => assert.deepEqual(q.row, { poll_id: 'p', team_member_id: 'm1', option_index: 1 }), saved() {}, kept() {} },
];
for (const c of cases) {
  const service = !c.kind.includes(':'); // 서비스 가짜는 던지고, supabase 가짜는 { error } 를 돌려준다
  const start = async () => { const r = await open(c.Screen, c.role ?? 'admin', { params: c.params }); await c.prepare(r); return r; };
  const go = async (r) => { await twice(r, c.label); if (c.impact) { assert.equal(count('fetchRemovalImpact'), 1); await answer('fetchRemovalImpact', c.key, 'resolve', { open: 0, past: 2 }); } if (c.ask) { assert.equal(count(c.kind), 0, `${c.name}: 확인 전에 저장`); await yes(); if (alerts.length) await yes(); } if (c.impact) await answer('fetchRemovalImpact', c.key, 'resolve', { open: 0, past: 2 }); };
  const fail = (value) => answer(c.kind, c.key, service ? 'reject' : 'resolve', service ? new Error('connection reset') : value);
  let r = await start();
  await go(r);
  assert.equal(count(c.kind), 1, `${c.name}: 두 번 눌러 요청이 ${count(c.kind)}번 감`);
  assert.ok(!shows(r, c.done), `${c.name}: 응답 전에 성공 표시`);
  c.kept(r);
  const q = await fail(c.bad);
  c.sent?.(q);
  assert.ok(texts(r).some((t) => /못했어요/.test(t)) && !shows(r, 'connection') && !shows(r, c.done), `${c.name}: 실패 안내 없음`);
  c.kept(r);
  if (c.zero) { await go(r); await fail({ data: [], error: null }); assert.ok(shows(r, '바꿀 권한이 없거나') && !shows(r, c.done), `${c.name}: 0행을 성공으로 표시`); c.kept(r); }
  await go(r);
  await answer(c.kind, c.key, 'resolve', c.ok);
  if (c.reload) await answer(...c.reload, 'resolve', { data: [], error: null });
  assert.ok(shows(r, c.done), `${c.name}: 성공 안내 없음 — ${texts(r).slice(-4)}`);
  c.saved(r);
  await close(r);
  for (const how of ['성공', '실패']) {
    r = await start();
    await go(r);
    await act(async () => { useTeamStore.setState({ activeTeam: membership('B', 'admin'), members: people('admin').map((m) => ({ ...m, id: `b${m.id}` })) }); await flush(); });
    how === '성공' ? await answer(c.kind, c.key, 'resolve', c.ok) : await fail(c.bad);
    assert.ok(!shows(r, c.done) && !texts(r).some((t) => /못했어요/.test(t)), `${c.name}: 저장 중 전환(${how}) 안내가 새 팀에 뜸`);
    assert.deepEqual([navs, useTeamStore.getState().activeTeam.team.name, useTeamStore.getState().members.length], [[], 'B팀', 3], `${c.name}: 저장 중 전환(${how}) 결과가 새 팀에 들어감`);
    if (c.Screen === TeamSettingsScreen) { // 새 팀에서 바로 저장할 수 있다 (잠금·로딩에 갇히지 않는다)
      await loadSettings(r, 'B');
      await type(r, '팀 이름', '비팀');
      await press(r, '변경 사항 저장');
      assert.equal(count('updateTeamName'), 1, `${c.name}: 새 팀에서 저장이 막힘`);
    }
    await close(r);
  }
}

// ── 설정: 하나만 실패하면 다음에는 그것만 다시 보낸다. 바꾼 것이 없으면 보내지 않는다. 나갈 때 묻는다 ──
{
  let r = await open(TeamSettingsScreen, 'admin');
  assert.ok(!has(r, '변경 사항 저장'), '설정을 읽기 전에 양식이 열림');
  await answer('from:team_settings', 'A', 'resolve', { data: null, error: { message: 'x' } });
  assert.ok(shows(r, '설정을 불러오지 못했어요') && !has(r, '변경 사항 저장'), '못 읽었는데 양식이 열림');
  await press(r, '팀 홈으로');
  assert.deepEqual(navs.pop(), ['Main', { screen: 'Team' }]);
  await press(r, '다시 시도');
  await loadSettings(r);
  assert.ok(shows(r, '매주 토요일 20:00 · 12명'));
  await press(r, '변경 사항 저장');
  assert.ok(shows(r, '바뀐 내용이 없어요') && pending.length === 0);
  await press(r, '뒤로 가기');
  assert.equal(navs.length, 1);
  await type(r, '팀 이름', '새 이름');
  await press(r, '정기 경기'); await press(r, '일요일'); await press(r, '이대로 정하기');
  await press(r, '뒤로 가기');
  assert.deepEqual([navs.length, alerts.length], [1, 1], '바꾼 내용이 있는데 묻지 않고 나감');
  await press(r, '변경 사항 저장');
  await answer('upsert:team_settings', '?', 'resolve', { error: null });
  await answer('updateTeamName', 'A', 'reject', new Error('x'));
  await press(r, '변경 사항 저장');
  assert.deepEqual([count('upsert:team_settings'), count('updateTeamName')], [0, 1], '이미 저장한 것까지 다시 보냄');
  await close(r);
  // 정기 경기 값으로 경기 만들기
  r = await open(TeamSettingsScreen, 'admin');
  await loadSettings(r);
  await press(r, '정기 경기');
  await press(r, '이 시간으로 경기 만들기');
  assert.equal(navs[0][0], 'MatchForm');
  assert.deepEqual({ ...navs[0][1], date: 0 }, { date: 0, time: '20:00', capacity: 12, repeat: true });
  await close(r);
  assert.equal(nextDay([5], new Date(2026, 11, 24)), '2026-12-26'); // 목요일 다음 토요일
  assert.equal(nextDay([3], new Date(2026, 11, 24)), '2026-12-31'); // 오늘과 같은 요일이면 다음 주
  assert.equal(regularLabel({ days: [], time: null, capacity: 12 }), '아직 정하지 않았어요');
}

// ── 마지막 팀장 보호: 앱에서 먼저 막고, 서버가 막은 것도 같은 말로 알린다 ──
{
  const last = '마지막 팀장은';
  await act(async () => { useTeamStore.setState({ activeTeam: membership('A', 'admin'), members: people('admin') }); });
  pending.length = 0;
  for (const job of [() => useTeamStore.getState().setMemberRole('m1', 'member'), () => useTeamStore.getState().removeMember('m1')]) await assert.rejects(job, (e) => e.message.startsWith(last));
  assert.equal(pending.length, 0, '막아야 할 요청이 서버로 감');
  const r = await open(MembersScreen, 'admin', { otherAdmin: true });
  await press(r, '팀원2, 팀장');
  await press(r, '팀원으로 변경');
  await yes();
  await answer('updateMemberRole', 'm2', 'reject', { message: 'LAST_ADMIN: 총무' });
  assert.ok(shows(r, last) && useTeamStore.getState().members[1].role === 'admin');
  await close(r);
  assert.equal(errorText(new Error('정산은 그 팀 총무만 만들 수 있습니다.'), ''), '정산은 그 팀 팀장만 만들 수 있습니다.');
}

// ── 내보내기: 정산이 남았으면 막고, 무엇이 지워지는지 사실대로 알린다 ──
{
  const r = await open(MembersScreen, 'admin');
  await press(r, '팀원3, 멤버');
  await press(r, '팀에서 내보내기');
  await answer('fetchRemovalImpact', 'm3', 'resolve', { open: 2, past: 1 });
  assert.ok(shows(r, '진행 중인 정산 2건') && shows(r, '먼저 완료') && alerts.length === 0 && count('removeMember') === 0, '미납이 있는데 내보내기로 넘어감');
  await press(r, '팀에서 내보내기');
  await answer('fetchRemovalImpact', 'm3', 'reject', { message: 'fetch failed' });
  assert.ok(shows(r, '확인하지 못해 내보내지 않았어요') && alerts.length === 0);
  await press(r, '팀에서 내보내기');
  await answer('fetchRemovalImpact', 'm3', 'resolve', { open: 0, past: 1 });
  assert.ok(/납부 기록 1건/.test(alerts[0].message) && /이름 없이/.test(alerts[0].message) && alerts[0].message.includes(PAST_SETTLEMENT_NOTE));
  await yes(); // 확인 창을 띄운 사이 새 정산이 생겼다
  await answer('fetchRemovalImpact', 'm3', 'resolve', { open: 1, past: 1 });
  assert.ok(count('removeMember') === 0 && shows(r, '진행 중인 정산 1건') && useTeamStore.getState().members.length === 3);
  await close(r);
}

// ── 권한: 팀원에게는 관리 기능이 없다. 팀장에게는 있다(대조) ──
for (const role of ['member', 'admin']) {
  const admin = role === 'admin';
  const look = async (Screen, labels, prepare, opts) => {
    const r = await open(Screen, role, opts);
    if (prepare) await prepare(r);
    for (const l of labels) assert.equal(has(r, l), admin, `${role}: '${l}' ${admin ? '없음' : '보임'}`);
    await close(r);
  };
  await look(TeamHomeScreen, ['팀 설정', '팀원 초대', 'CODE-A', '관리']);
  await look(MembersScreen, ['팀원 초대', '팀장으로 지정', '팀에서 내보내기', '실력'], (r) => press(r, '팀원3, 멤버'));
  await look(AnnouncementsScreen, ['공지 작성', '투표 만들기']);
  await look(AnnouncementsScreen, ['투표 삭제'], (r) => press(r, '질문p'));
  await look(AnnouncementScreen, ['공지 수정'], null, { params: { id: '1' } });
  await look(TeamSettingsScreen, ['변경 사항 저장', '초대 코드'], admin ? loadSettings : null);
  if (!admin) {
    const r = await open(TeamSettingsScreen, role);
    assert.ok(shows(r, '팀장만') && count('from:team_settings') === 0, '팀원이 팀 설정을 조회함');
    await close(r);
    const q = await open(RegionScreen, role);
    assert.ok(shows(q, '팀장만'));
    await close(q);
  }
}

// ── 투표: 마감된 투표는 결과만, 밀어서 지우기는 4초 뒤 저장·되돌리기 ──
{
  let r = await open(AnnouncementsScreen, 'member', { polls: [poll('p', { deadline: '2020-01-01T00:00:00Z' })] });
  await press(r, '질문p');
  assert.ok(sheetOpen(r, '질문p') && shows(r, '마감된 투표예요') && !has(r, '투표 완료'));
  assert.ok(r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'radio').every((n) => n.props.disabled));
  await close(r);
  r = await open(AnnouncementsScreen, 'admin');
  const row = () => r.root.findAll((n) => n.type === 'View' && n.props.accessibilityActions);
  await act(async () => row()[0].props.onAccessibilityAction({ nativeEvent: { actionName: 'delete' } }));
  const toast = await open(ToastHost, 'admin');
  assert.ok(row().length === 0 && shows(toast, '투표를 삭제했어요') && count('delete:polls') === 0);
  await press(toast, '되돌리기');
  assert.equal(row().length, 1, '되돌리기가 안 됨');
  await close(r);
  assert.equal(count('delete:polls'), 0, '되돌린 투표를 지움');
  // 안내한 시간 동안은 화면 이동·다시 그림·실시간 갱신·다른 토스트·팀 전환이 있어도 되돌릴 수 있다
  const swipeOut = (n = 0) => act(async () => row()[n].props.onAccessibilityAction({ nativeEvent: { actionName: 'delete' } }));
  const wait = (ms) => act(async () => new Promise((ok) => setTimeout(ok, ms)));
  const stay = {
    '화면 이동': () => close(r),
    '다시 그림': () => act(async () => r.update(React.createElement(AnnouncementsScreen, { navigation: nav, route: { params: {} } }))),
    '실시간 갱신': () => act(async () => { void usePollsStore.getState().loadPolls(); await flush(); await flush(); pending.filter((p) => p.kind === 'from:polls').forEach((p) => p.resolve({ data: [poll('p')], error: null })); await flush(); }),
    '다른 토스트': () => act(async () => showToast({ message: '참석으로 바꿨어요' })),
    '팀 전환': () => act(async () => { useTeamStore.setState({ activeTeam: membership('B', 'admin') }); await flush(); }),
    '알림 센터를 내림': () => act(async () => appState('inactive')),
  };
  for (const [how, go] of Object.entries(stay)) {
    r = await open(AnnouncementsScreen, 'admin');
    await swipeOut();
    await go();
    assert.ok(count('delete:polls') === 0 && has(toast, '되돌리기'), `${how}: 되돌리기가 사라지거나 먼저 지움`);
    if (how === '실시간 갱신') assert.equal(row().length, 0, '지운 투표가 새로고침으로 다시 보임');
    await press(toast, '되돌리기');
    assert.ok(count('delete:polls') === 0 && !shows(toast, '되돌리기') && useHidden.getState().ids.length === 0, `${how}: 되돌리지 못함`);
    if (how !== '화면 이동') await close(r);
    pending.length = 0;
  }
  // 이어서 지우면 앞의 것도 시간을 다시 세고, 한 번에 모두 되돌린다. 아무것도 안 하면 각각 한 번씩 지운다
  for (const undo of [true, false]) {
    r = await open(AnnouncementsScreen, 'admin', { polls: [poll('p'), poll('q')] });
    await swipeOut();
    await wait(UNDO_MS * 0.6);
    await swipeOut();
    await wait(UNDO_MS * 0.6); // 첫 번째 것만 보면 이미 시간이 지났다
    assert.ok(count('delete:polls') === 0 && shows(toast, '투표 2개를 삭제했어요'), '이어서 지우는 사이 앞의 것이 먼저 지워짐');
    if (undo) {
      await press(toast, '모두 되돌리기');
      assert.equal(row().length, 2);
    } else {
      await wait(UNDO_MS * 0.5);
      assert.ok(count('delete:polls') === 2 && !shows(toast, '되돌리기'), '시간이 지났는데 지우지 않음');
      await answer('delete:polls', 'p', 'resolve', { data: [{ id: 'p' }], error: null });
      await answer('delete:polls', 'q', 'resolve', { data: null, error: { message: 'x' } });
      assert.ok(row().length === 1 && shows(toast, '삭제하지 못했어요'), '하나만 실패했을 때 목록이 사실과 다름');
      await act(async () => hideToast());
    }
    await close(r);
  }
  // 앱이 뒤로 가면 바로 한 번 지운다. 실패하면 알리고 목록에 남는다. 로그인이 사라졌으면 보내지 않고 버린다
  for (const reply of [{ data: [{ id: 'p' }], error: null }, { data: null, error: { message: 'x' } }, { data: [], error: null }]) {
    r = await open(AnnouncementsScreen, 'admin');
    await swipeOut();
    await act(async () => { appState('background'); await flush(); });
    assert.ok(count('delete:polls') === 1 && !shows(toast, '되돌리기'), '뒤로 갔는데 지우지 않거나 누를 수 없는 되돌리기가 남음');
    await answer('delete:polls', 'p', 'resolve', reply);
    const ok = !!reply.data?.length;
    assert.equal(texts(toast).some((t) => /못했어요|권한이 없/.test(t)), !ok);
    assert.deepEqual([usePollsStore.getState().polls.length, row().length], ok ? [0, 0] : [1, 1], '목록이 사실과 다름');
    await act(async () => hideToast());
    await close(r);
    assert.equal(count('delete:polls'), 0, '두 번 지움');
  }
  r = await open(AnnouncementsScreen, 'admin');
  await swipeOut();
  await act(async () => { const { session } = globalThis.__auth.getState(); globalThis.__auth.setState({ session: null }); globalThis.__auth.setState({ session }); await flush(); });
  assert.ok(count('delete:polls') === 0 && !shows(toast, '되돌리기') && useHidden.getState().ids.length === 0, '로그아웃된 뒤 다른 계정으로 지울 수 있음');
  await close(r);
  // 시트의 삭제 버튼: 확인을 거치고, 응답 전에 시트를 닫아도 실패를 알린다
  r = await open(AnnouncementsScreen, 'admin');
  await press(r, '질문p');
  await press(r, '투표 삭제');
  assert.deepEqual([alerts.length, count('delete:polls')], [1, 0], '확인 없이 지움');
  await yes();
  await press(r, '질문p 닫기');
  await answer('delete:polls', 'p', 'resolve', { data: null, error: { message: 'x' } });
  assert.ok(shows(toast, '삭제하지 못했어요') && row().length === 1, '시트를 닫은 뒤 온 실패가 사라짐');
  await close(r);
  await close(toast);
  r = await open(AnnouncementsScreen, 'member');
  assert.equal(row().length, 0, '팀원이 투표를 밀어서 지울 수 있음');
  await close(r);
  // 알림·홈에서 바로 그 투표를 연다
  r = await open(AnnouncementsScreen, 'member', { params: { poll: 'p' } });
  assert.ok(sheetOpen(r, '질문p'));
  await close(r);
}

// ── 입력 검사와 쓰던 글 보호 ──
{
  const r = await open(AnnouncementsScreen, 'admin');
  await press(r, '투표 만들기');
  await type(r, '질문', '언제?'); await type(r, '선택지 1', '토'); await type(r, '선택지 2', ' 토 ');
  await act(async () => { void button(r, '투표 만들기')(); await flush(); });
  assert.ok(shows(r, '같은 선택지가 있어요') && count('insert:polls') === 0);
  await press(r, '팀 투표 만들기 닫기');
  assert.deepEqual([alerts.length, sheetOpen(r, '팀 투표 만들기')], [1, true], '쓰던 투표가 묻지 않고 사라짐');
  await yes();
  assert.ok(!sheetOpen(r, '팀 투표 만들기'));
  await close(r);
}
// 없는 공지, 빈 목록
{
  let r = await open(AnnouncementScreen, 'member', { params: { id: 'gone' } });
  assert.ok(shows(r, '공지를 찾을 수 없어요'));
  await close(r);
  r = await open(AnnouncementsScreen, 'member', { posts: [], polls: [] });
  assert.ok(shows(r, '아직 올라온 공지가 없어요') && !has(r, '첫 공지 쓰기') && !shows(r, '팀 투표'));
  await close(r);
}
// ── 팀 만들기: 답이 늦는 사이 팀장에서 내려왔다(서버 안 07 은 이때 초대 코드를 비운다) — 만들었다고 하거나 팀장만 여는 팀 설정으로 보내지 않는다 ──
{
  const { TeamStartScreen } = await import('../src/features/team/screens/TeamStartScreen.tsx');
  for (const [role, words] of [['admin', '팀을 만들었어요'], ['member', '팀을 열었어요. 지금은 팀원이에요']]) {
    pending.length = 0;
    let r;
    await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(TeamStartScreen, { navigation: nav, route: { name: 'JoinTeam' } }), React.createElement(ToastHost))); });
    await act(async () => { r.root.findAll((n) => n.type === 'Pressable' && /만들/.test(n.props.accessibilityLabel ?? '')).at(0).props.onPress(); await flush(); });
    await act(async () => { r.root.findAll((n) => n.type === 'TextInput').at(0).props.onChangeText('새 팀'); });
    await press(r, '팀 만들기');
    await answer('createTeam', '새 팀', 'resolve', 'N');
    await act(async () => { const q = pending.findLast((x) => x.kind === 'fetchMyMemberships'); q.resolve([membership('N', role)]); for (let i = 0; i < 6; i++) await flush(); });
    assert.ok(shows(r, words), `${role}: ${texts(r).join(' ')}`);
    assert.equal(shows(r, '팀 설정에서'), false);
    await close(r);
  }
}
console.log('check-team-screens OK');
process.exit(0);
