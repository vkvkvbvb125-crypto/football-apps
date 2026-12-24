// 일정 화면(실제 AttendanceScreen 컴포넌트) 팀 전환 점검: node scripts/check-attendance-screen-team-switch.mjs   (Node 22.15+/24)
// 실제 AttendanceScreen·BookingSheet·RosterScreen(명단은 따로 여는 화면) 과 attendance/booking/team store 를 react-test-renderer 로 렌더한다.
// react-native·expo 등 네이티브 패키지만 이름 그대로의 호스트 요소로 바꾸고, supabase·attendanceService·알림·인증은 응답 시점을 조절하는 가짜 (네트워크·DB 미접속).
// (M-2) A팀 경기 예약 시트·명단을 연 채 B팀 전환 → B팀 일정 조회가 지연·실패해도 A팀 경기 예약 버튼·시트·명단이 보이지 않고 예약 RPC 는 0회
// (M-3) A팀 경기 수정 모달·수정/삭제 메뉴·취소 확인 창을 연 채 B팀 전환 → 모달·메뉴가 닫히고, 남은 버튼·확인 창으로 A팀 경기 수정·취소 요청이 가지 않음
// (M-5·L-2) 전환 전에 만들어진 A팀 명단 열기·메뉴 열기 콜백이 전환 뒤 늦게 실행돼도 A팀 명단·메뉴가 보이지 않음
// 대조: 전환이 없으면 수정·취소 요청이 가고, B팀 경기 예약 저장은 RPC 를 정확히 1회 부른다 (0회 단언이 헛돌지 않게)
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
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    // 공용 눌림·토스트·뼈대 애니메이션용 — 점검은 화면 상태만 보므로 움직임은 아무것도 안 한다
    Animated: (() => {
      const run = () => ({ start: (cb) => cb?.({ finished: true }), stop() {} });
      return { Value: class { setValue() {} interpolate() { return 0; } }, timing: run, spring: run, sequence: run, loop: run, createAnimatedComponent: (c) => c, View: 'Animated.View' };
    })(),
    Easing: { linear: (x) => x, quad: (x) => x, cubic: (x) => x, in: (f) => f, out: (f) => f, inOut: (f) => f },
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
      return stub('export const fetchMatches = (t) => globalThis.__fake.fetchMatches(t); const no = async () => { throw new Error("이 점검에서 쓰지 않음"); }; export const createMatch = no, castVote = no, updateMatchStatus = no; export const updateMatch = (m) => globalThis.__fake.updateMatch(m), deleteMatch = (m) => globalThis.__fake.deleteMatch(m);');
    if (/\/notifications\/services\/pushService$/.test(spec)) return stub('export const notifyTeam = async () => {}; export const notifyPromotion = async () => {};');
    if (/\/auth\/stores\/authStore$/.test(spec))
      return stub('const s = { session: { user: { id: "u1" } } }; export const useAuthStore = Object.assign((sel) => sel(s), { getState: () => s, subscribe: () => () => {} });');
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
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const origError = console.error;
console.error = (...a) => (/react-test-renderer is deprecated/.test(String(a[0])) ? undefined : origError(...a));

const React = await import('react');
const { act, create } = (await import('react-test-renderer')).default;
const { AttendanceScreen } = await import('../src/features/attendance/screens/AttendanceScreen.tsx');
const { BookingSheet } = await import('../src/features/booking/BookingSheet.tsx');
const { RosterScreen } = await import('../src/features/attendance/screens/RosterScreen.tsx');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

const membership = (id) => ({ team: { id, name: `${id}팀` }, membershipId: `m-${id}`, role: 'admin' });
// 오늘 경기 → 화면이 처음 고른 날짜(오늘)의 상세 카드·구장 예약 기록 버튼이 뜬다
const today = new Date();
today.setHours(20, 0, 0, 0);
const match = (id, team_id) => ({
  id, team_id, match_date: today.toISOString(), status: 'open', vote_deadline: null, location: `${team_id}-ground`,
  place_category: null, address: null, latitude: null, longitude: null, capacity: 12, quarter_minutes: 10, votes: [],
});
const navs = []; // 화면이 부른 이동 [이름, 파라미터]
const matchA = match('matchA', 'A');
const matchB = match('matchB', 'B');

const texts = (r) => r.root.findAll((n) => typeof n.type === 'string').flatMap((n) => n.props.children).filter((c) => typeof c === 'string');
const bookingButtons = (r) => r.root.findAll((n) => n.type === 'Pressable' && texts({ root: n }).includes('구장 예약 기록'));
// 명단 화면을 그 경기로 열어 둔 것처럼 그려, 경기 정보가 보이는지 본다
const rosterShows = async (matchId) => {
  let s;
  await act(async () => { s = create(React.createElement(RosterScreen, { navigation: { goBack() {} }, route: { params: { matchId } } })); });
  const t = texts(s);
  await act(async () => s.unmount());
  assert.ok(t.includes('참석 확정') !== t.includes('경기를 찾을 수 없어요'), '명단 화면은 명단 아니면 못 찾음 안내');
  return t.includes('참석 확정');
};
const assertNoTeamA = (r, label) => {
  assert.equal(r.root.findAllByType(BookingSheet).length, 0, `${label}: A팀 경기 예약 시트가 보이면 안 됨`);
  assert.equal(bookingButtons(r).length, 0, `${label}: A팀 경기 구장 예약 기록 버튼이 보이면 안 됨`);
  assert.ok(!texts(r).some((t) => t.includes('A-ground')), `${label}: A팀 경기 정보가 B팀 화면에 보이면 안 됨`);
  assert.equal(rpcCalls.length, 0, `${label}: 예약 저장 RPC 가 호출되면 안 됨`);
};

// A팀 화면에서 예약 시트·명단을 열어 둔 뒤 B팀으로 전환 → B팀 일정 조회 대기 상태까지
const openThenSwitch = async () => {
  useTeamStore.setState({ activeTeam: membership('A'), members: [] });
  let r;
  await act(async () => {
    r = create(React.createElement(AttendanceScreen, { navigation: { navigate: (...a) => navs.push(a), setParams() {} }, route: { params: {} } }));
  });
  await act(async () => (await take('fetchMatches', 'A')).resolve([matchA]));
  const [button] = bookingButtons(r);
  assert.ok(button, '대조: A팀 화면에는 구장 예약 기록 버튼이 보여야 함');
  const staleOnPress = button.props.onPress; // 전환 전 그려진 버튼 (늦은 터치 재현용)
  await act(async () => staleOnPress());
  assert.equal(r.root.findAllByType(BookingSheet).length, 1, '대조: A팀에서는 예약 시트가 열려야 함');
  assert.equal(r.root.findByType(BookingSheet).props.teamId, 'A');
  await act(async () => r.root.find((n) => n.type === 'Pressable' && texts({ root: n }).includes('참석 명단 보기')).props.onPress());
  assert.deepEqual(navs.at(-1), ['Roster', { matchId: 'matchA' }], '대조: A팀에서는 명단 화면이 열려야 함');
  assert.equal(await rosterShows('matchA'), true, '대조: A팀에서는 명단이 보여야 함');

  await act(async () => useTeamStore.setState({ activeTeam: membership('B') }));
  const reqB = await take('fetchMatches', 'B'); // B팀 일정 조회 — 아직 응답 없음(지연)
  assert.equal(await rosterShows('matchA'), false, '열어 둔 A팀 명단 화면이 전환 뒤에도 보이면 안 됨 (L-1)');
  return { r, reqB, staleOnPress };
};

// ── 1) B팀 일정 조회 지연 중 → 이어서 실패 ──
{
  const { r, reqB, staleOnPress } = await openThenSwitch();
  assert.equal(useAttendanceStore.getState().teamId, 'B');
  assertNoTeamA(r, '조회 지연 중');
  // 전환 전에 그려진 A팀 버튼이 늦게 눌려도 시트가 열리지 않는다
  await act(async () => staleOnPress());
  assertNoTeamA(r, '조회 지연 중 이전 버튼 터치');

  await act(async () => reqB.reject(new Error('B팀 조회 실패')));
  assert.ok(texts(r).includes('B팀 조회 실패'), 'B팀 조회 실패 문구는 보여야 함');
  assertNoTeamA(r, '조회 실패 뒤');
  await act(async () => staleOnPress());
  assertNoTeamA(r, '조회 실패 뒤 이전 버튼 터치');
  await act(async () => r.unmount());
}

// ── 2) B팀 일정 조회 지연 뒤 성공 (A팀 경기가 섞여 와도) → B팀 경기만, B팀 시트만 ──
{
  const { r, reqB, staleOnPress } = await openThenSwitch();
  assertNoTeamA(r, '조회 지연 중');
  await act(async () => reqB.resolve([matchA, matchB]));
  await act(async () => staleOnPress());
  assert.equal(r.root.findAllByType(BookingSheet).length, 0, '이전 팀 버튼으로 A팀 시트가 열리면 안 됨');
  assert.ok(!texts(r).some((t) => t.includes('A-ground')));
  assert.equal(rpcCalls.length, 0);
  // 대조: B팀 경기 버튼은 B팀 시트를 연다
  const [buttonB] = bookingButtons(r);
  assert.ok(buttonB, 'B팀 경기 구장 예약 기록 버튼은 보여야 함');
  await act(async () => buttonB.props.onPress());
  assert.equal(r.root.findByType(BookingSheet).props.teamId, 'B');
  assert.equal(r.root.findByType(BookingSheet).props.matchId, 'matchB');
  await act(async () => r.unmount());
}

// ── 3) M-3: A팀 경기 수정/삭제 메뉴·수정 모달·취소 확인 창을 연 채 B팀 전환 ──
const modals = (r) => r.root.findAll((n) => n.type === 'Modal');
const editModal = (r) => modals(r).find((m) => texts({ root: m }).includes('저장'));
const menuModal = (r) => modals(r).find((m) => texts({ root: m }).includes('삭제'));
// 라벨을 감싼 가장 안쪽 Pressable (메뉴 바깥 닫기 Pressable 이 아니라 항목 자체)
const pressIn = (node, label) => node.findAll((n) => n.type === 'Pressable' && texts({ root: n }).includes(label)).at(-1).props.onPress;
const noWrites = (label) =>
  assert.equal(pending.filter((p) => p.kind === 'updateMatch' || p.kind === 'deleteMatch').length, 0, `${label}: A팀 경기 수정·취소 요청이 가면 안 됨`);
const renderA = async () => {
  useTeamStore.setState({ activeTeam: membership('A'), members: [] });
  let r;
  await act(async () => {
    r = create(React.createElement(AttendanceScreen, { navigation: { navigate: (...a) => navs.push(a), setParams() {} }, route: { params: {} } }));
  });
  await act(async () => (await take('fetchMatches', 'A')).resolve([matchA]));
  return r;
};
const openMenu = async (r) => {
  await act(async () => r.root.find((n) => typeof n.props?.onOpenMenu === 'function').props.onOpenMenu());
  assert.equal(menuModal(r).props.visible, true, '대조: A팀에서는 수정/삭제 메뉴가 열려야 함');
};
// B팀 전환 → B팀 일정 조회 대기(지연) 중에 stale() 실행 → 이어서 B팀 일정 도착(A팀 경기 섞여 와도) 뒤 한 번 더
const switchAndTry = async (r, label, stale) => {
  await act(async () => useTeamStore.setState({ activeTeam: membership('B') }));
  const reqB = await take('fetchMatches', 'B');
  assert.equal(editModal(r).props.visible, false, `${label}: 수정 모달이 닫혀야 함`);
  assert.equal(menuModal(r).props.visible, false, `${label}: 수정/삭제 메뉴가 닫혀야 함`);
  await act(async () => stale());
  await flush();
  noWrites(`${label} (조회 지연 중)`);
  assert.equal(editModal(r).props.visible, false, `${label}: 남은 버튼으로 A팀 수정 모달이 다시 열리면 안 됨`);
  await act(async () => reqB.resolve([matchA, matchB]));
  await act(async () => stale());
  await flush();
  noWrites(`${label} (조회 뒤)`);
  await act(async () => r.unmount());
};

// 3-a) 메뉴를 연 채 전환 → 남은 메뉴의 삭제 → 확인 창
{
  const r = await renderA();
  await openMenu(r);
  const staleDelete = pressIn(menuModal(r), '삭제');
  alerts.length = 0;
  await switchAndTry(r, '메뉴 열린 채 전환 → 삭제', () => {
    staleDelete();
    for (const a of alerts.splice(0)) a.buttons.find((b) => b.style === 'destructive')?.onPress();
  });
}
// 3-b) 메뉴를 연 채 전환 → 남은 메뉴의 수정 → 저장
{
  const r = await renderA();
  await openMenu(r);
  const staleEdit = pressIn(menuModal(r), '수정');
  await switchAndTry(r, '메뉴 열린 채 전환 → 수정', async () => {
    staleEdit();
    await flush();
    pressIn(editModal(r), '저장')();
  });
}
// 3-c) 수정 모달을 연 채 전환 → 남은 저장 버튼
{
  const r = await renderA();
  await openMenu(r);
  await act(async () => pressIn(menuModal(r), '수정')());
  assert.equal(editModal(r).props.visible, true, '대조: A팀에서는 수정 모달이 열려야 함');
  const staleSave = pressIn(editModal(r), '저장');
  await switchAndTry(r, '수정 모달 열린 채 전환 → 저장', staleSave);
}
// 3-d) 취소 확인 창이 떠 있는 사이 전환 → 확인
{
  const r = await renderA();
  await openMenu(r);
  alerts.length = 0;
  await act(async () => pressIn(menuModal(r), '삭제')());
  assert.equal(alerts.length, 1, '대조: A팀에서는 취소 확인 창이 떠야 함');
  const confirm = alerts.splice(0)[0].buttons.find((b) => b.style === 'destructive').onPress;
  await switchAndTry(r, '확인 창 열린 채 전환 → 확인', confirm);
}
// 3-e) 대조: 전환이 없으면 수정·취소 요청이 간다 (위 0회 단언이 헛돌지 않게)
{
  const r = await renderA();
  await openMenu(r);
  await act(async () => pressIn(menuModal(r), '수정')());
  await act(async () => pressIn(editModal(r), '저장')());
  assert.equal(editModal(r).props.visible, false);
  await act(async () => (await take('updateMatch', 'matchA')).resolve());
  await act(async () => (await take('fetchMatches', 'A')).resolve([matchA]));
  await openMenu(r);
  alerts.length = 0;
  await act(async () => pressIn(menuModal(r), '삭제')());
  await act(async () => alerts.splice(0)[0].buttons.find((b) => b.style === 'destructive').onPress());
  await act(async () => (await take('deleteMatch', 'matchA')).resolve());
  await act(async () => (await take('fetchMatches', 'A')).resolve([]));
  await act(async () => r.unmount());
}

// ── 4) 대조: B팀 경기 예약 시트 저장은 예약 RPC 를 정확히 1회 부른다 (위의 RPC 0회 단언이 헛돌지 않게) ──
{
  assert.equal(rpcCalls.length, 0);
  useTeamStore.setState({ activeTeam: membership('B'), members: [] });
  let r;
  await act(async () => {
    r = create(React.createElement(AttendanceScreen, { navigation: { navigate: (...a) => navs.push(a), setParams() {} }, route: { params: {} } }));
  });
  await act(async () => (await take('fetchMatches', 'B')).resolve([matchB]));
  await act(async () => bookingButtons(r)[0].props.onPress());
  const sheet = r.root.findByType(BookingSheet);
  const input = (ph) => sheet.find((n) => n.type === 'TextInput' && n.props.placeholder === ph);
  await act(async () => input('예: 잠실 풋살파크 A구장').props.onChangeText('b-ground'));
  await act(async () => input('0').props.onChangeText('90000'));
  await act(async () => void pressIn(r.root.findByType(BookingSheet), '저장하고 정산에 반영')());
  await act(async () => (await take('rpc:save_match_booking', 'matchB')).resolve({ data: { sync: 'no_settlement' }, error: null }));
  assert.equal(rpcCalls.length, 1, '정상 경로에서는 예약 RPC 를 1회 불러야 함');
  assert.equal(rpcCalls[0].name, 'save_match_booking');
  assert.equal(rpcCalls[0].args.p_match_id, 'matchB');
  assert.equal(rpcCalls[0].args.p_fee, 90000);
  await act(async () => r.unmount());
}

// ── 5) 지연 콜백: 전환 전에 만들어진 A팀 명단 열기·메뉴 열기 콜백이 전환(초기화) 뒤에 늦게 실행돼도 다시 보이지 않는다 ──
{
  const r = await renderA();
  const staleOpenRoster = r.root.find((n) => n.type === 'Pressable' && texts({ root: n }).includes('참석 명단 보기')).props.onPress;
  const staleOpenMenu = r.root.find((n) => typeof n.props?.onOpenMenu === 'function').props.onOpenMenu;
  navs.length = 0;
  const assertHidden = (label) => {
    assert.equal(navs.length, 0, `${label}: A팀 명단이 B팀 화면에 다시 보이면 안 됨`);
    assert.equal(menuModal(r).props.visible, false, `${label}: A팀 수정/삭제 메뉴가 B팀 화면에 다시 보이면 안 됨`);
  };
  await act(async () => useTeamStore.setState({ activeTeam: membership('B') }));
  const reqB = await take('fetchMatches', 'B');
  await act(async () => (staleOpenRoster(), staleOpenMenu()));
  assertHidden('지연 콜백 (조회 지연 중)');
  await act(async () => reqB.resolve([matchA, matchB]));
  await act(async () => (staleOpenRoster(), staleOpenMenu()));
  assertHidden('지연 콜백 (조회 뒤, A팀 경기 섞여 옴)');
  // 대조: B팀 경기의 명단·메뉴는 열린다
  await act(async () => r.root.find((n) => n.type === 'Pressable' && texts({ root: n }).includes('참석 명단 보기')).props.onPress());
  assert.deepEqual(navs, [['Roster', { matchId: 'matchB' }]], '대조: B팀 명단은 열려야 함');
  assert.equal(await rosterShows('matchA'), false, 'B팀 활성 중에는 A팀 경기 명단이 보이면 안 됨');
  assert.equal(await rosterShows('matchB'), true, '대조: B팀 명단은 보여야 함');
  await act(async () => r.root.find((n) => typeof n.props?.onOpenMenu === 'function').props.onOpenMenu());
  assert.equal(menuModal(r).props.visible, true, '대조: B팀 메뉴는 열려야 함');
  await act(async () => r.unmount());
}

// 예약 store 의 즐겨찾기 조회 등 화면 밖 요청은 남겨도 되지만, 일정 조회·수정·취소·예약 RPC 는 모두 끝났어야 한다
const KINDS = /^(fetchMatches|updateMatch|deleteMatch|rpc:)/;
assert.equal(pending.filter((p) => KINDS.test(p.kind)).length, 0, `남은 요청: ${pending.map((p) => p.kind).join(', ')}`);
assert.equal(rpcCalls.length, 1);
console.log('check-attendance-screen-team-switch OK');
