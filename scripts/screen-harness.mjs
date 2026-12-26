// 화면 점검 공용 틀 — 실제 화면과 store 를 react-test-renderer 로 띄우고, 네이티브 패키지·supabase·알림은 응답 시점을 조절하는 가짜로 바꾼다.
// 네트워크·DB·소리는 쓰지 않는다. check-*-screen-*.mjs 가 가져다 쓴다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import ts from 'typescript';
import { createElement } from 'react';

const root = fileURLToPath(new URL('..', import.meta.url));

// ── 응답을 test 가 직접 풀어 주는 가짜들 ──
export const pending = [];
export const rpcCalls = [];
export const authCalls = []; // auth.signOut 인자
export const alerts = []; // Alert.alert 로 뜬 확인 창 { title, buttons }
const wait = (kind, key, row, asked) => new Promise((resolve, reject) => pending.push({ kind, key, row, asked, resolve, reject }));
export const flush = () => new Promise((r) => setTimeout(r, 0));
export const take = async (kind, key) => {
  await flush();
  const i = pending.findIndex((p) => p.kind === kind && p.key === key);
  assert.ok(i >= 0, `대기 중인 ${kind}(${key}) 요청 없음 — 대기 목록: ${pending.map((p) => `${p.kind}(${p.key})`).join(', ')}`);
  return pending.splice(i, 1)[0];
};
const query = (table) => {
  const q = { filters: {} };
  const write = (op) => (row) => ((q.op = op), (q.row = row), b);
  const b = {
    update: write('update'), insert: write('insert'), upsert: write('upsert'), delete: write('delete'),
    select: (cols) => ((q.cols = cols), b), order: () => b, single: () => b, lt: () => b, or: () => b, in: (k, v) => ((q.filters[k] = v.join()), b), limit: () => b, maybeSingle: () => b,
    eq: (k, v) => ((q.filters[k] = v), b),
    then: (ok, fail) => wait(`${q.op ?? 'from'}:${table}`, q.filters.team_id ?? q.filters.id ?? '?', q.row, q).then(ok, fail),
  };
  return b;
};
export const channels = []; // 실시간 구독 [{ name, on: [[이름, 조건, 함수]] }]
const channel = (name) => { const c = { name, listens: [], on: (ev, cond, fn) => (c.listens.push({ ...cond, fn }), c), subscribe: (fn) => ((c.status = fn ?? (() => {})), c) }; channels.push(c); return c; };
/** 서버가 보낸 실시간 변경을 흉내 낸다. 진짜 서버처럼, 조건(filter)을 건 구독에는 삭제가 오지 않는다 */
export const emit = (table, event, payload = {}) => channels.forEach((c) => c.listens.filter((l) => l.table === table && (l.event === '*' || l.event === event) && !(event === 'DELETE' && l.filter)).forEach((l) => l.fn(payload)));
const appListeners = new Set();
export const appState = (state) => [...appListeners].forEach((fn) => fn(state));
export const real = { teamService: false, auth: false, supabase: false }; // true 면 그 부분도 진짜 코드 — teamService 는 어떤 칸을 묻는지, auth 는 로그인 store·서비스를 볼 때(SDK 의 오류 판별도 진짜), supabase 는 lib/supabase 까지
export const browser = { open: async () => ({ type: 'cancel' }) }; // 간편 로그인 창
globalThis.__browser = browser;
export const notices = []; // notifyTeam 으로 보낸 알림 인자
export const notifyReply = { fn: async () => ({ total: 1, pushed: 1 }) }; // 점검이 결과를 바꿔 끼운다
export const push = { last: null, listener: null, cleared: 0, registered: [] }; // 눌러서 연 푸시
globalThis.__push = push;
export const location = { permission: undefined, services: true, coords: null }; // 휴대폰 위치 — 점검이 채운다
globalThis.__location = location;
export const keyboard = new Map(); // 키보드 알림을 듣는 함수 — keyboard.get('keyboardDidShow')()
export const storage = new Map(); // 기기 저장소(AsyncStorage)
globalThis.__storage = { getItem: async (k) => storage.get(k) ?? null, setItem: async (k, v) => void storage.set(k, v), removeItem: async (k) => void storage.delete(k), getAllKeys: async () => [...storage.keys()] };
export const secure = new Map(); // 기기 보안 저장소(Keychain/Keystore) — 'keychainService.이름'
const slot = (k, o) => { if (!/^[\w.-]+$/.test(k)) throw new Error('Invalid key'); return `${o.keychainService}.${k}`; };
globalThis.__secure = { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1, getItemAsync: async (k, o) => secure.get(slot(k, o)) ?? null, setItemAsync: async (k, v, o) => void secure.set(slot(k, o), v), deleteItemAsync: async (k, o) => void secure.delete(slot(k, o)) };
globalThis.__fake = {
  notifyTeam: (...a) => (notices.push(a), notifyReply.fn()),
  supabase: { auth: { getUser: () => wait('auth', 'getUser'), signOut: async (o) => (authCalls.push(o), { error: null }), getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }) }, channel, removeChannel: (c) => channels.splice(channels.indexOf(c), 1), from: query, rpc: (name, args) => (rpcCalls.push({ name, args }), wait(`rpc:${name}`, args?.p_match_id)) },
  fetchMatches: (teamId) => wait('fetchMatches', teamId),
  fetchRemovalImpact: (id) => wait('fetchRemovalImpact', id),
  fetchTeamMembers: (teamId) => wait('fetchTeamMembers', teamId),
  updateTeamHomeLocation: (teamId) => wait('updateTeamHomeLocation', teamId),
  updateTeamName: (teamId, name) => wait('updateTeamName', teamId, name),
  updateMemberRole: (id, role) => wait('updateMemberRole', id, role),
  updateMemberSkillTag: (id, tag) => wait('updateMemberSkillTag', id, tag),
  updateMemberLevel: (id, level) => wait('updateMemberLevel', id, level),
  updateMemberPosition: (id, position) => wait('updateMemberPosition', id, position),
  fetchMySkill: (teamId) => wait('fetchMySkill', teamId),
  saveMySkill: (teamId, level, goalkeeper) => wait('saveMySkill', teamId, { level, goalkeeper }),
  removeMember: (id) => wait('removeMember', id),
  searchPlaces: (query) => wait('searchPlaces', query),
  fetchMyMemberships: () => wait('fetchMyMemberships', '나'),
  createTeam: (name) => wait('createTeam', name),
  joinTeamByInvite: (code) => wait('joinTeamByInvite', code),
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
const REAL = new Set(['react', 'react/jsx-runtime', 'zustand', 'zustand/react/shallow']);
const stubSource = (pkg) => {
  const names = [...(importsOf.get(pkg) ?? [])];
  return `const H = globalThis.__host;\n${names.map((n) => `export const ${n} = H(${JSON.stringify(n)});`).join('\n')}\nexport default H('Default');`;
};
globalThis.__host = (name) => {
  const special = {
    StyleSheet: { create: (s) => s, flatten: (s) => s, hairlineWidth: 1, absoluteFill: {}, absoluteFillObject: {} },
    Platform: { OS: 'ios', select: (o) => o.ios ?? o.native ?? o.default },
    Alert: { alert: (title, message, buttons) => alerts.push({ title, message, buttons }) },
    Share: { share: (o) => wait('share', '창', o) },
    Linking: { openURL: async () => {}, openSettings: async () => {} },
    createNativeStackNavigator: () => ({ Navigator: 'Stack.Navigator', Screen: 'Stack.Screen' }),
    createNavigationContainerRef: () => ({ current: null }),
    AppState: { currentState: 'active', addEventListener: (_e, fn) => (appListeners.add(fn), { remove: () => appListeners.delete(fn) }) },
    useNavigation: () => nav,
    useIsFocused: () => globalThis.__focused ?? true,
    BackHandler: { addEventListener: (_e, fn) => (globalThis.__back = fn, { remove() { if (globalThis.__back === fn) globalThis.__back = null; } }) },
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: 1 }),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    // 공용 눌림·토스트·뼈대 애니메이션용 — 점검은 화면 상태만 보므로 움직임 없이 끝 값만 value 에 남긴다
    Animated: (() => {
      const run = (v, to) => ({ start: (cb) => { if (typeof to?.toValue === 'number' && v) v.value = to.toValue; cb?.({ finished: true }); }, stop() {} });
      return { Value: class { constructor(v) { this.value = v; } setValue(v) { this.value = v; } interpolate() { return 0; } }, timing: run, spring: run, sequence: run, loop: run, createAnimatedComponent: (c) => c, View: 'Animated.View' };
    })(),
    Modal: (p) => (p.visible === false ? null : createElement('Modal', p)), // 진짜처럼 닫힌 시트는 아무것도 그리지 않는다
    Easing: { linear: (x) => x, quad: (x) => x, cubic: (x) => x, in: (f) => f, out: (f) => f, inOut: (f) => f },
    Keyboard: { addListener: (ev, fn) => (keyboard.set(ev, fn), { remove: () => keyboard.delete(ev) }) },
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
    if (/(\/lib|^\.)\/supabase$/.test(spec) && !real.supabase) return stub('const f = globalThis.__fake; export const supabase = f.supabase, storedUserId = async () => f.storedUserId?.() ?? null, forgetLogin = async () => f.forgetLogin?.(), retryRefresh = () => {}, loginTrouble = () => null;');
    // 가짜로 두면 isAuthRetryableFetchError 가 늘 거짓이라 '끊겨서 모름'이 '로그아웃'으로 보인다
    if (real.auth && spec === '@supabase/supabase-js') return next(spec, { ...ctx, parentURL: pathToFileURL(join(root, 'scripts', 'x.mjs')).href });
    if (/async-storage$/.test(spec)) return stub('export default globalThis.__storage;');
    if (/^expo-notifications$/.test(spec)) return stub('const P = globalThis.__push, no = async () => {};  export const setNotificationHandler = () => {}, addNotificationReceivedListener = () => ({ remove() {} }); export const DEFAULT_ACTION_IDENTIFIER = "tap", IosAuthorizationStatus = { PROVISIONAL: 3 }, getLastNotificationResponse = () => P.last, clearLastNotificationResponse = () => { P.last = null; P.cleared++; }, addNotificationResponseReceivedListener = (fn) => ((P.listener = fn), { remove() { P.listener = null; } }), dismissAllNotificationsAsync = no, setBadgeCountAsync = no, getPermissionsAsync = no, requestPermissionsAsync = no;');
    if (/^expo-location$/.test(spec)) return stub('const L = globalThis.__location; export const getForegroundPermissionsAsync = async () => L.permission, requestForegroundPermissionsAsync = async () => L.permission, hasServicesEnabledAsync = async () => L.services, getCurrentPositionAsync = async () => ({ coords: L.coords });');
    if (/^expo-constants$/.test(spec)) return stub('export default { expoConfig: { version: "1.0.0" } };');
    if (/\/attendance\/services\/attendanceService$|^\.\.\/services\/attendanceService$/.test(spec))
      return stub('export const fetchMatches = (t) => globalThis.__fake.fetchMatches(t); const no = async () => { throw new Error("이 점검에서 쓰지 않음"); }; export const createMatch = no, castVote = (...a) => globalThis.__fake.castVote ? globalThis.__fake.castVote(...a) : no(), updateMatchStatus = no, updateMatchTeamCount = no; export const updateMatch = (m) => globalThis.__fake.updateMatch(m), deleteMatch = (m) => globalThis.__fake.deleteMatch(m);');
    if (/\/notifications\/services\/pushService$/.test(spec)) return stub('export const notifyTeam = (...a) => globalThis.__fake.notifyTeam(...a); export const notifyTeamOrTell = (...a) => void globalThis.__fake.notifyTeam(...a).catch(() => {}); export const notifyPromotion = async () => {}; export const registerForPushNotifications = async (id) => void globalThis.__push.registered.push(id), clearPushToken = async () => {}, subscribeToPushEvents = () => () => {};');
    if (/teamService$/.test(spec) && !real.teamService)
      return stub('const f = globalThis.__fake; export const { fetchTeamMembers, updateTeamHomeLocation, updateTeamName, updateMemberRole, updateMemberSkillTag, updateMemberLevel, updateMemberPosition, fetchMySkill, saveMySkill, removeMember, fetchRemovalImpact, fetchMyMemberships, createTeam, joinTeamByInvite } = f;');
    if (/placeService$/.test(spec)) return stub('export const searchPlaces = (q) => globalThis.__fake.searchPlaces(q);');
    // RootNavigator 점검은 어떤 화면이 걸려 있는지만 본다 — 화면 자체는 빈 것으로
    if (ctx.parentURL?.endsWith('/RootNavigator.tsx') && /Screen|MainTab/.test(spec)) return stub(`export const ${spec.split('/').pop()} = () => null;`);
    if (/usePushNavigation$|sessionCleanup$/.test(spec)) return stub(`export { clearSchedule as clearTraces } from '${new URL('../src/lib/savedSchedule.ts', import.meta.url)}'; export const usePushNavigation = () => {}; export const signOutWithCleanup = async () => {};`);
    if (/onboardingStore$/.test(spec)) return stub('const s = { loaded: true, seen: true, askPermissions: false, checkSeen() {}, markSeen() {}, markAsked() {} }; export const useOnboardingStore = (sel) => sel(s);');
    if (/^expo-auth-session\/build\/QueryParams$/.test(spec)) return { url: pathToFileURL(join(root, 'node_modules', `${spec}.js`)).href, shortCircuit: true };
    if (/^expo-linking$/.test(spec)) return stub('export const createURL = (p) => `kickday://${p}`;');
    if (/^expo-secure-store$/.test(spec)) return stub('const S = globalThis.__secure; export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = S.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY, getItemAsync = (...a) => S.getItemAsync(...a), setItemAsync = (...a) => S.setItemAsync(...a), deleteItemAsync = (...a) => S.deleteItemAsync(...a);');
    // AES 는 진짜 expo-crypto 의 웹 구현(WebCrypto)이다 — 휴대폰 안의 구현(CryptoKit·javax.crypto)은 여기서 돌지 않는다
    if (/^expo-crypto$/.test(spec)) return stub(`export const getRandomBytes = (n) => new Uint8Array(n).fill(7); export * from '${new URL('../node_modules/expo-crypto/build/aes/index.js', import.meta.url)}';`);
    if (ctx.parentURL?.includes('/expo-crypto/build/')) {
      if (/^expo(-modules-core)?$/.test(spec)) return stub('export const registerWebModule = (M) => new M(); export class NativeModule {} export class CodedError extends Error {}');
      return next(spec === './ExpoCryptoAES' ? `${spec}.web.js` : `${spec}.js`, ctx);
    }
    if (/^expo-web-browser$/.test(spec)) return stub('export const maybeCompleteAuthSession = () => {}, openAuthSessionAsync = (...a) => globalThis.__browser.open(...a), openBrowserAsync = async () => {};');
    if (/\/auth\/stores\/authStore$|^\.\/stores\/authStore$/.test(spec) && !real.auth)
      return stub('import { create } from "zustand"; export const useAuthStore = globalThis.__auth = create(() => ({ session: { user: { id: "u1", email: "me@example.com" } }, initialized: true, unreachable: false, recovery: null, notice: null, lastUserId: null, checkSession: async () => {}, signOut: async () => {} }));');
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

export const React = await import('react');
export const { act, create } = (await import('react-test-renderer')).default;

export const navs = []; // 화면이 부른 이동 [이름, 파라미터]
// 강조 글자(GradientText)는 글자마다 나뉘어 있어 낭독 문구로 한 덩어리로도 읽는다 — '보이면 안 되는 금액' 점검이 놓치지 않게
export const texts = (r) => r.root.findAll((n) => typeof n.type === 'string').flatMap((n) => (n.type === 'Text' ? [n.props.accessibilityLabel, n.props.children].flat() : n.props.children)).filter((c) => typeof c === 'string');
export const nav = { navigate: (...a) => navs.push(a), popTo: (...a) => navs.push(a), goBack: () => navs.push(['goBack']), setParams() {}, isFocused: () => globalThis.__focused ?? true, addListener: () => () => {} };
export const render = async (Screen, params = {}) => {
  let r;
  await act(async () => { r = create(React.createElement(Screen, { navigation: nav, route: { params } })); });
  return r;
};
export const button = (r, label) => {
  const found = r.root.findAll((n) => n.type === 'Pressable' && (n.props.accessibilityLabel === label || texts({ root: n }).includes(label)));
  assert.ok(found.length > 0, `'${label}' 버튼이 있어야 함`);
  return found.at(-1).props.onPress; // 라벨을 감싼 가장 안쪽 Pressable
};
export const shows = (r, text) => texts(r).some((t) => t.includes(text));
