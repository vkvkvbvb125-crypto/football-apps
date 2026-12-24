// 일정 화면(실제 AttendanceScreen 컴포넌트) 팀 전환 점검: node scripts/check-attendance-screen-team-switch.mjs   (Node 22.15+/24)
// 실제 AttendanceScreen·MatchDetailScreen·MatchFormScreen·BookingScreen·RosterScreen(상세부터는 따로 여는 화면) 과 attendance/booking/team store 를 react-test-renderer 로 렌더한다.
// react-native·expo 등 네이티브 패키지만 이름 그대로의 호스트 요소로 바꾸고, supabase·attendanceService·알림·인증은 응답 시점을 조절하는 가짜 (네트워크·DB 미접속).
// (M-2) A팀 경기 상세·예약 기록·명단을 연 채 B팀 전환 → B팀 일정 조회가 지연·실패해도 A팀 경기 정보·입력칸·저장 버튼이 보이지 않고 예약 RPC 는 0회
// (M-3) A팀 경기 수정 화면·관리 메뉴·취소 확인 창을 연 채 B팀 전환 → 남은 버튼·확인 창으로 A팀 경기 수정·취소 요청이 가지 않음
// (M-5·L-2) 전환 전에 만들어진 A팀 상세의 콜백(명단·수정·예약 열기)이 전환 뒤 늦게 실행돼도 A팀 경기 화면으로 가지 않음
// 대조: 전환이 없으면 수정·취소 요청이 정확히 1회씩 가고, B팀 경기 예약 저장은 RPC 를 정확히 1회 부른다 (0회 단언이 헛돌지 않게)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));

// ── 응답을 test 가 직접 풀어 주는 가짜들 ──
const pending = [];
const rpcCalls = [];
const alerts = []; // Alert.alert 로 뜬 확인 창 { title, buttons }
const wait = (kind, key) => new Promise((resolve, reject) => pending.push({ kind, key, resolve, reject }));
const flush = () => new Promise((r) => setTimeout(r, 0));
const take = async (kind, key) => {
  await flush();
  const i = pending.findIndex((p) => p.kind === kind && p.key === key);
  assert.ok(i >= 0, `대기 중인 ${kind}(${key}) 요청 없음 — 대기 목록: ${pending.map((p) => `${p.kind}(${p.key})`).join(', ')}`);
  return pending.splice(i, 1)[0];
};
const query = (table) => {
  const q = { filters: {} };
  const b = {
    select: () => b, order: () => b, single: () => b, in: () => b, limit: () => b, maybeSingle: () => b,
    eq: (k, v) => ((q.filters[k] = v), b),
    then: (ok, fail) => wait(`from:${table}`, q.filters.team_id ?? '?').then(ok, fail),
  };
  return b;
};
globalThis.__fake = {
  supabase: { from: query, rpc: (name, args) => (rpcCalls.push({ name, args }), wait(`rpc:${name}`, args?.p_match_id)) },
  fetchMatches: (teamId) => wait('fetchMatches', teamId),
  fetchTeamMembers: (teamId) => wait('fetchTeamMembers', teamId),
  updateTeamHomeLocation: (teamId) => wait('updateTeamHomeLocation', teamId),
  fetchMyMemberships: () => wait('fetchMyMemberships', '나'),
  updateMatch: (matchId) => wait('updateMatch', matchId),
  deleteMatch: (matchId) => wait('deleteMatch', matchId),
};

// ── 네이티브 패키지 가짜: src 전체에서 그 패키지로부터 import 하는 이름을 모아 같은 이름으로 내보낸다 ──
const srcFiles = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? srcFiles(join(dir, n)) : /\.tsx?$/.test(n) ? [join(dir, n)] : []));
const importsOf = new Map();
for (const f of srcFiles(join(root, 'src'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/^import\s+(?!type\s)([^;]*?)\s+from\s+'([^.'][^']*)'/gm)) {
    const names = importsOf.get(m[2]) ?? new Set();
    const named = m[1].match(/\{([\s\S]*)\}/)?.[1] ?? '';
    for (const part of named.split(',')) {
      const n = part.trim().replace(/^type\s+.*/, '').split(/\s+as\s+/)[0];
      if (n) names.add(n);
    }
    importsOf.set(m[2], names);
  }
}
const REAL = new Set(['react', 'react/jsx-runtime', 'zustand']);
const stubSource = (pkg) => {
  const names = [...(importsOf.get(pkg) ?? [])];
  return `const H = globalThis.__host;\n${names.map((n) => `export const ${n} = H(${JSON.stringify(n)});`).join('\n')}\nexport default H('Default');`;
};
globalThis.__host = (name) => {
  const special = {
    StyleSheet: { create: (s) => s, flatten: (s) => s, hairlineWidth: 1, absoluteFill: {}, absoluteFillObject: {} },
    Platform: { OS: 'ios', select: (o) => o.ios ?? o.native ?? o.default },
    Alert: { alert: (title, _message, buttons) => alerts.push({ title, buttons }) },
    Linking: { openURL: async () => {} },
    createNativeStackNavigator: () => ({ Navigator: 'Stack.Navigator', Screen: 'Stack.Screen' }),
    createNavigationContainerRef: () => ({ current: null }),
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    // 공용 눌림·토스트·뼈대 애니메이션용 — 점검은 화면 상태만 보므로 움직임은 아무것도 안 한다
    Animated: (() => {
      const run = () => ({ start: (cb) => cb?.({ finished: true }), stop() {} });
      return { Value: class { setValue() {} interpolate() { return 0; } }, timing: run, spring: run, sequence: run, loop: run, createAnimatedComponent: (c) => c, View: 'Animated.View' };
    })(),
    Easing: { linear: (x) => x, quad: (x) => x, cubic: (x) => x, in: (f) => f, out: (f) => f, inOut: (f) => f },
    DarkTheme: { colors: {} },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }), announceForAccessibility() {} },
  }[name];
  if (special) return special;
  if (/^use/.test(name)) return () => ({});
  if (/^[A-Z]/.test(name)) return name; // 호스트 요소 이름 그대로 (View, Text, Modal, Ionicons …)
  return () => {};
};
const stub = (src) => ({ url: `data:text/javascript,${encodeURIComponent(src)}`, shortCircuit: true });
registerHooks({
  resolve(spec, ctx, next) {
    if (/\/lib\/supabase$/.test(spec)) return stub('export const supabase = globalThis.__fake.supabase;');
    if (/\/attendance\/services\/attendanceService$|^\.\.\/services\/attendanceService$/.test(spec))
      return stub('export const fetchMatches = (t) => globalThis.__fake.fetchMatches(t); const no = async () => { throw new Error("이 점검에서 쓰지 않음"); }; export const createMatch = no, castVote = no, updateMatchStatus = no, updateMatchTeamCount = no; export const updateMatch = (m) => globalThis.__fake.updateMatch(m), deleteMatch = (m) => globalThis.__fake.deleteMatch(m);');
    if (/\/notifications\/services\/pushService$/.test(spec)) return stub('export const notifyTeam = async () => ({ total: 1, pushed: 1 }); export const notifyTeamOrTell = () => {}; export const notifyPromotion = async () => {}; export const registerForPushNotifications = async () => false, subscribeToPushEvents = () => () => {};');
    if (/teamService$/.test(spec))
      return stub('const f = globalThis.__fake; export const { fetchTeamMembers, updateTeamHomeLocation, fetchMyMemberships } = f; const no = async () => { throw new Error("이 점검에서 쓰지 않음"); }; export const createTeam = no, joinTeamByInvite = no, removeMember = no, updateMemberRole = no, updateMemberSkillTag = no;');
    // RootNavigator 점검은 어떤 화면이 걸려 있는지만 본다 — 화면 자체는 빈 것으로
    if (ctx.parentURL?.endsWith('/RootNavigator.tsx') && /Screen|MainTab/.test(spec)) return stub(['HiringScreen', spec.split('/').pop()].map((n) => `export const ${n} = () => null;`).join('') );
    if (/usePushNavigation$|sessionCleanup$/.test(spec)) return stub('export const usePushNavigation = () => {}; export const clearSessionData = () => {}; export const signOutWithCleanup = async () => {};');
    if (/onboardingStore$/.test(spec)) return stub('const s = { loaded: true, seen: true, checkSeen() {}, markSeen() {} }; export const useOnboardingStore = (sel) => sel(s);');
    if (/\/auth\/stores\/authStore$/.test(spec))
      return stub('const s = { session: { user: { id: "u1" } }, initialized: true, recoveryMode: false }; export const useAuthStore = Object.assign((sel) => sel(s), { getState: () => s, subscribe: () => () => {} });');
    // 앱 코드(src)가 부르는 외부 패키지만 가짜로 (react·zustand 는 진짜)
    if (ctx.parentURL?.includes('/src/') && !spec.startsWith('.') && !spec.startsWith('node:') && !REAL.has(spec)) return stub(stubSource(spec));
    if (ctx.parentURL?.startsWith('data:')) ctx = { ...ctx, parentURL: pathToFileURL(join(root, 'scripts', 'x.mjs')).href };
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) {
      try { return next(spec + '.ts', ctx); } catch { try { return next(spec + '.tsx', ctx); } catch { return next(spec + '/index.ts', ctx); } }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('.tsx')) return next(url, ctx);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: fileURLToPath(url),
    });
    return { format: 'module', source: outputText.replace(/\brequire\('[^']+\.png'\)/g, '1'), shortCircuit: true };
  },
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const origError = console.error;
console.error = (...a) => (/react-test-renderer is deprecated/.test(String(a[0])) ? undefined : origError(...a));

const React = await import('react');
const { act, create } = (await import('react-test-renderer')).default;
const { AttendanceScreen } = await import('../src/features/attendance/screens/AttendanceScreen.tsx');
const { MatchDetailScreen } = await import('../src/features/attendance/screens/MatchDetailScreen.tsx');
const { MatchFormScreen } = await import('../src/features/attendance/screens/MatchFormScreen.tsx');
const { BookingScreen } = await import('../src/features/booking/BookingScreen.tsx');
const { RosterScreen } = await import('../src/features/attendance/screens/RosterScreen.tsx');
const { RootNavigator } = await import('../src/navigation/RootNavigator.tsx');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

const membership = (id) => ({ team: { id, name: `${id}팀` }, membershipId: `m-${id}`, role: 'admin' });
// 내일 경기 → 일정 목록에 뜬다
const today = new Date(Date.now() + 86_400_000);
today.setHours(20, 0, 0, 0);
const match = (id, team_id) => ({
  id, team_id, match_date: today.toISOString(), status: 'open', vote_deadline: null, location: `${team_id}-ground`,
  place_category: null, address: null, latitude: null, longitude: null, capacity: 12, quarter_minutes: 10, votes: [],
});
const navs = []; // 화면이 부른 이동 [이름, 파라미터]
const matchA = match('matchA', 'A');
const matchB = match('matchB', 'B');

const texts = (r) => r.root.findAll((n) => typeof n.type === 'string').flatMap((n) => n.props.children).filter((c) => typeof c === 'string');
const nav = { navigate: (...a) => navs.push(a), popTo: (...a) => navs.push(a), goBack: () => navs.push(['goBack']), setParams() {} };
const render = async (Screen, params = {}) => {
  let r;
  await act(async () => { r = create(React.createElement(Screen, { navigation: nav, route: { params } })); });
  return r;
};
const button = (r, label) => {
  const found = r.root.findAll((n) => n.type === 'Pressable' && (n.props.accessibilityLabel === label || texts({ root: n }).includes(label)));
  assert.ok(found.length > 0, `'${label}' 버튼이 있어야 함`);
  return found.at(-1).props.onPress; // 라벨을 감싼 가장 안쪽 Pressable
};
const shows = (r, text) => texts(r).some((t) => t.includes(text));
const writes = () => pending.filter((p) => p.kind === 'updateMatch' || p.kind === 'deleteMatch').length + rpcCalls.length;
const loadTeam = async (id, matches) => {
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership(id), members: [] });
    void useAttendanceStore.getState().loadMatches();
  });
  await act(async () => (await take('fetchMatches', id)).resolve(matches));
  await act(async () => useBookingStore.setState({ loaded: true })); // 예약 기록을 다 읽은 상태
};
const SCREENS = [['상세', MatchDetailScreen], ['수정', MatchFormScreen], ['예약 기록', BookingScreen], ['명단', RosterScreen]];

// ── 0) 일정 목록: 팀 것만 보이고, 누르면 상세로 간다. B팀 조회가 늦거나 실패해도 A팀 경기는 없다 ──
{
  useTeamStore.setState({ activeTeam: membership('A'), members: [] });
  const r = await render(AttendanceScreen);
  await act(async () => (await take('fetchMatches', 'A')).resolve([matchA]));
  if (today.getMonth() !== new Date().getMonth()) await act(async () => { void button(r, '다음 달')(); }); // 월말에 돌려도 내일 경기가 보이게
  assert.ok(shows(r, 'A-ground'), '대조: A팀 일정에는 A팀 경기가 보여야 함');
  await act(async () => r.root.find((n) => n.type === 'Pressable' && /A-ground/.test(n.props.accessibilityLabel ?? '')).props.onPress());
  assert.deepEqual(navs.at(-1), ['MatchDetail', { matchId: 'matchA' }]);
  await act(async () => useTeamStore.setState({ activeTeam: membership('B') }));
  const reqB = await take('fetchMatches', 'B');
  assert.ok(!shows(r, 'A-ground'), '조회 지연 중 A팀 경기가 보이면 안 됨');
  await act(async () => reqB.reject(new Error('B팀 조회 실패')));
  assert.ok(shows(r, '일정을 확인할 수 없어요') && !shows(r, 'A-ground'), 'B팀 조회 실패는 오류 안내만');
  await act(async () => { void button(r, '다시 불러오기')(); });
  await act(async () => (await take('fetchMatches', 'B')).resolve([matchA, matchB]));
  if (today.getMonth() !== new Date().getMonth()) await act(async () => { void button(r, '다음 달')(); });
  assert.ok(shows(r, 'B-ground') && !shows(r, 'A-ground'), 'A팀 경기가 섞여 와도 B팀 것만');
  await act(async () => r.unmount());
}

// ── 1) 열어 둔 A팀 화면들: 전환 뒤 지연·실패·성공 어느 때도 A팀 정보·입력칸이 없고, 남은 버튼은 아무것도 보내지 않는다 ──
for (const outcome of ['실패', '성공']) for (const [name, Screen] of SCREENS) {
  await loadTeam('A', [matchA]);
  const r = await render(Screen, { matchId: 'matchA' });
  assert.ok(!shows(r, '경기를 찾을 수 없어요'), `대조: A팀에서는 ${name} 화면이 보여야 함`);
  const stale = [];
  if (name === '상세') {
    await act(async () => { void button(r, '경기 관리')(); });
    assert.equal(r.root.findAll((n) => n.type === 'Modal' && n.props.visible && texts({ root: n }).includes('경기 취소')).length, 1, '대조: A팀에서는 관리 메뉴가 열려야 함');
    alerts.length = 0;
    stale.push(...['경기 수정', '구장 예약 기록', '참석자 보기', '경기 취소', '참석'].map((l) => button(r, l)));
    await act(async () => { void button(r, '경기 취소')(); });
    assert.equal(alerts.length, 1, '대조: A팀에서는 취소 확인 창이 떠야 함');
    stale.push(alerts.pop().buttons.find((b) => b.style === 'destructive').onPress); // 확인 창이 떠 있는 사이 전환
  }
  if (name === '수정') stale.push(button(r, '수정하고 알림 보내기'));
  if (name === '예약 기록') {
    await act(async () => r.root.find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === '구장비 (원)').props.onChangeText('90000'));
    stale.push(button(r, '기록 저장'));
  }
  navs.length = 0;
  const check = async (when) => {
    const label = `${name} (${when})`;
    assert.ok(shows(r, '경기를 찾을 수 없어요') && !shows(r, 'A-ground'), `${label}: A팀 경기가 보이면 안 됨`);
    assert.equal(r.root.findAll((n) => n.type === 'TextInput').length, 0, `${label}: A팀 입력칸이 남으면 안 됨`);
    await act(async () => { for (const press of stale) void press(); });
    await flush();
    for (const a of alerts.splice(0)) await act(async () => a.buttons.find((b) => b.style === 'destructive').onPress());
    await flush();
    assert.equal(writes(), 0, `${label}: 남은 버튼으로 A팀 수정·취소·예약 요청이 가면 안 됨`);
    assert.ok(navs.every(([to]) => to === 'goBack'), `${label}: 남은 버튼으로 A팀 경기 화면이 열리면 안 됨 — ${JSON.stringify(navs)}`);
  };
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership('B') });
    void useAttendanceStore.getState().loadMatches();
  });
  const reqB = await take('fetchMatches', 'B');
  await check('조회 지연 중');
  await act(async () => (outcome === '실패' ? reqB.reject(new Error('B팀 조회 실패')) : reqB.resolve([matchA, matchB])));
  await check(`조회 ${outcome} 뒤`);
  await act(async () => r.unmount());
}

// ── 2) 대조: 전환이 없으면 수정·취소 요청이 정확히 한 번씩 간다 ──
{
  await loadTeam('B', [matchB]);
  let r = await render(MatchFormScreen, { matchId: 'matchB' });
  navs.length = 0;
  await act(async () => { const press = button(r, '수정하고 알림 보내기'); void press(); });
  await act(async () => (await take('updateMatch', 'matchB')).resolve());
  assert.equal(pending.filter((p) => p.kind === 'updateMatch').length, 0, '수정 요청은 한 번');
  await act(async () => (await take('fetchMatches', 'B')).resolve([matchB]));
  assert.deepEqual(navs, [['goBack']], '수정에 성공하면 상세로 돌아간다');
  await act(async () => r.unmount());

  r = await render(MatchDetailScreen, { matchId: 'matchB' });
  alerts.length = 0;
  await act(async () => { void button(r, '경기 취소')(); });
  assert.equal(writes(), 0, '확인 전에는 취소 요청이 가면 안 됨');
  navs.length = 0;
  await act(async () => void alerts.splice(0)[0].buttons.find((b) => b.style === 'destructive').onPress());
  await act(async () => (await take('deleteMatch', 'matchB')).reject(new Error('취소 실패')));
  assert.ok(navs.length === 0 && shows(r, 'B-ground'), '취소에 실패하면 화면이 그대로 남는다');
  await act(async () => { void button(r, '경기 취소')(); });
  await act(async () => void alerts.splice(0)[0].buttons.find((b) => b.style === 'destructive').onPress());
  await act(async () => (await take('deleteMatch', 'matchB')).resolve());
  await act(async () => (await take('fetchMatches', 'B')).resolve([]));
  assert.deepEqual(navs, [['goBack']], '취소에 성공하면 상세를 닫는다');
  await act(async () => r.unmount());
}

// ── 3) 대조: B팀 경기 예약 저장은 예약 RPC 를 정확히 1회 부르고, 예약번호·링크·메모를 함께 보낸다 ──
{
  await loadTeam('B', [matchB]);
  await act(async () => useBookingStore.setState({ byMatch: { matchB: { match_id: 'matchB', team_id: 'B', venue_name: 'B-ground', fee: 80000, booking_ref: 'R-1', booking_url: 'https://a.kr/1', memo: '조끼', created_by: null, created_at: '', updated_at: '' } } }));
  const r = await render(BookingScreen, { matchId: 'matchB' });
  await act(async () => r.root.find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === '구장비 (원)').props.onChangeText('90,000'));
  await act(async () => { const press = button(r, '기록 저장'); void press(); });
  await act(async () => (await take('rpc:save_match_booking', 'matchB')).resolve({ data: { sync: 'no_settlement' }, error: null }));
  assert.equal(rpcCalls.length, 1, '정상 경로에서는 예약 RPC 를 1회 불러야 함');
  assert.deepEqual(rpcCalls[0], { name: 'save_match_booking', args: { p_match_id: 'matchB', p_venue_name: 'B-ground', p_fee: 90000, p_booking_ref: 'R-1', p_memo: '조끼', p_booking_url: 'https://a.kr/1' } });
  await act(async () => r.unmount());
}

// ── 4) 명단을 연 채 팀 전환: 늦게 온 A팀 멤버가 B팀 명단에 나오지 않는다 (응답 순서 두 가지) ──
const person = (t, n) => ({ id: `m-${t}${n}`, userId: `u-${t}${n}`, role: 'member', skillTag: null, position: null, displayName: `${t}팀원${n}`, avatarUrl: null });
for (const order of ['A팀 응답이 먼저', 'A팀 응답이 나중']) {
  pending.length = 0;
  await loadTeam('A', [matchA]);
  const r = await render(RosterScreen, { matchId: 'matchA' });
  await act(async () => (await take('fetchTeamMembers', 'A')).resolve([person('A', 1)]));
  await act(async () => { void button(r, '미응답 1')(); });
  assert.ok(shows(r, 'A팀원1'), '대조: A팀 명단에는 A팀원이 보여야 함');
  await act(async () => { void useTeamStore.getState().loadMembers(); }); // 새로 고침이 떠 있는 사이 전환
  const late = await take('fetchTeamMembers', 'A');

  // 같은 명단 화면이 떠 있는 채로 B팀이 되고, 알림 이동 등으로 B팀 경기를 가리킨다
  await act(async () => { useTeamStore.setState({ activeTeam: membership('B') }); void useAttendanceStore.getState().loadMatches(); });
  await act(async () => (await take('fetchMatches', 'B')).resolve([matchB]));
  await act(async () => r.update(React.createElement(RosterScreen, { navigation: nav, route: { params: { matchId: 'matchB' } } })));
  const none = (when) => assert.ok(!shows(r, 'A팀원') && !shows(r, '경기를 찾을 수 없어요'), `${order}, ${when}: B팀 명단에 A팀원이 보임`);
  none('B팀 멤버를 기다리는 중');
  const reqB = await take('fetchTeamMembers', 'B');
  const answers = [() => late.resolve([person('A', 1), person('A', 2)]), () => reqB.resolve([person('B', 1)])];
  if (order === 'A팀 응답이 나중') answers.reverse();
  for (const answer of answers) { await act(async () => answer()); none('응답 하나가 온 뒤'); }
  assert.ok(shows(r, 'B팀원1'), `${order}: B팀 명단에는 B팀원이 보여야 함`);
  await act(async () => r.unmount());
}

// ── 5) 팀 대표 지역을 바꾸는 동안 앱 화면이 내려가지 않는다 (내려가면 홈부터 다시 열린다) ──
{
  pending.length = 0;
  useTeamStore.setState({ activeTeam: null, loaded: false, loading: false });
  let r;
  await act(async () => { r = create(React.createElement(RootNavigator)); });
  const screens = () => r.root.findAll((n) => n.type === 'Stack.Screen').map((n) => n.props.name);
  assert.deepEqual(screens(), ['TeamLoading'], '대조: 처음 불러올 때는 로딩 화면');
  await act(async () => (await take('fetchMyMemberships', '나')).resolve([membership('B')]));
  assert.ok(screens().includes('Main'));
  await act(async () => { void useTeamStore.getState().updateHomeLocation({ placeName: '잠실', address: '', latitude: 0, longitude: 0 }); });
  assert.ok(screens().includes('Main'), '지역을 저장하는 동안 Main 이 내려감');
  await act(async () => (await take('updateTeamHomeLocation', 'B')).resolve());
  assert.ok(screens().includes('Main'), '팀을 다시 읽는 동안 Main 이 내려감');
  await act(async () => (await take('fetchMyMemberships', '나')).resolve([membership('B')]));
  assert.ok(screens().includes('Main'));
  await act(async () => r.unmount());
}

// 예약 store 의 즐겨찾기 조회 등 화면 밖 요청은 남겨도 되지만, 일정 조회·수정·취소·예약 RPC 는 모두 끝났어야 한다
const KINDS = /^(fetchMatches|updateMatch|deleteMatch|rpc:)/;
assert.equal(pending.filter((p) => KINDS.test(p.kind)).length, 0, `남은 요청: ${pending.map((p) => p.kind).join(', ')}`);
assert.equal(rpcCalls.length, 1);
console.log('check-attendance-screen-team-switch OK');
