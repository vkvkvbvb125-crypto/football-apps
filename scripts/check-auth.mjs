// 시작·로그인·초대·팀 만들기 점검: node scripts/check-auth.mjs — 로그인 서버와 팀 서비스만 가짜, 나머지는 실제 코드. 가입·메일·간편 로그인은 일어나지 않는다.
import assert from 'node:assert/strict';
import { browser, flush, pending, real, storage, take } from './screen-harness.mjs';

real.auth = true;
Object.assign(process.env, { EXPO_PUBLIC_KAKAO_REST_API_KEY: 'k', EXPO_PUBLIC_NAVER_CLIENT_ID: 'n' });
storage.set('kickday.invite', JSON.stringify({ code: 'oldcode12345', at: Date.now() - 8 * 24 * 3600_000, owner: null })); // 일주일 지난 초대
const user = (id) => ({ user: { id, email: `${id}@example.com` } });
const sb = globalThis.__fake.supabase;
let onAuth = () => {};
let server = { session: null }; // supabase 가 지금 들고 있는 로그인
const answer = {}; // 다음 호출의 답
const calls = [];
const call = (name) => async (...a) => (calls.push([name, ...a]), answer[name] ?? { data: {}, error: null });
Object.assign(sb.auth, {
  getSession: async () => ({ data: server, error: null }),
  onAuthStateChange: (fn) => { onAuth = fn; },
  signInWithPassword: call('signIn'), signUp: call('signUp'), resetPasswordForEmail: call('reset'), updateUser: call('update'), verifyOtp: call('verify'), exchangeCodeForSession: call('exchange'),
  setSession: async (t) => { calls.push(['setSession', t]); const r = answer.setSession; if (r.data?.session) login(r.data.session); return r; },
});
const login = (session) => { server = { session }; onAuth('SIGNED_IN', session); };
const logout = () => { server = { session: null }; onAuth('SIGNED_OUT', null); };
globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
console.warn = () => {};

const { useAuthStore } = await import('../src/features/auth/stores/authStore.ts');
const { authError, CREDENTIAL_MISMATCH, LINK_EXPIRED, OFFLINE } = await import('../src/features/auth/authErrors.ts');
const auth = await import('../src/features/auth/services/authService.ts');
const { handleIncomingUrl } = await import('../src/features/auth/incomingUrl.ts');
const { cleanCode, keepInvite } = await import('../src/features/team/stores/pendingInviteStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
await import('../src/lib/sessionCleanup.ts');
const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
const invite = () => JSON.parse(storage.get('kickday.invite') ?? 'null');
const state = () => useAuthStore.getState();
await settle();

// ── 1. 오류를 할 일로. 서버의 영어 원문은 나가지 않는다 ──
const said = (e) => authError(e, '기본 안내').message;
assert.equal(said({ message: 'Invalid login credentials', status: 400 }), CREDENTIAL_MISMATCH);
assert.equal(said({ name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }), OFFLINE);
assert.match(said({ message: 'User already registered' }), /이미 가입된 이메일/);
assert.match(said({ message: 'Email not confirmed' }), /가입 확인이 끝나지 않았어요/);
assert.match(said({ message: 'For security purposes, you can only request this after 42 seconds.' }), /^42초/);
assert.equal(said({ message: 'Something odd' }), '기본 안내');
answer.signIn = { error: { message: 'Invalid login credentials' } };
await assert.rejects(auth.signInWithPassword(' a@b.co ', 'x'), { message: CREDENTIAL_MISMATCH });
assert.equal(calls.at(-1)[1].email, 'a@b.co');
// 비밀번호 찾기: 가입한 이메일에만 오는 답이어도 화면에는 똑같이 끝난다. 연결이 끊긴 것은 말한다
answer.reset = { error: { message: 'For security purposes, you can only request this after 42 seconds.', status: 429 } };
await auth.resetPassword('a@b.co');
answer.reset = { error: { message: 'Failed to fetch' } };
await assert.rejects(auth.resetPassword('a@b.co'), { message: OFFLINE });
// 가입: 동의한 항목이 함께 간다
answer.signUp = { data: { session: null }, error: null };
assert.deepEqual(await auth.signUpWithPassword('a@b.co', 'pw', ' 김범준 ', ['age', 'tos']), { needsEmailConfirm: true });
assert.deepEqual(calls.at(-1)[1].options.data.agreed_terms, ['age', 'tos']);
// 간편 로그인: 취소와 실패를 나눈다. 서버에 묻지 못한 구글은 보이지 않는다
assert.equal(await auth.signInWithSocial('naver'), false);
browser.open = async () => ({ type: 'success', url: 'kickday://auth-callback?error=access_denied' });
assert.equal(await auth.signInWithSocial('naver'), false);
browser.open = async () => ({ type: 'success', url: 'kickday://auth-callback?error=server_error&error_description=boom' });
await assert.rejects(auth.signInWithSocial('naver'), /네이버로 로그인하지 못했어요/);
assert.ok(!(await auth.readySocials()).includes('google'));
// 키가 있으면 카카오 · 네이버 · Google 순으로 모두 보인다. 구글은 서버에서 켜져 있을 때
assert.deepEqual(auth.knownSocials().list, ['kakao', 'naver']);
// 네이버: 등록한 중계 주소로 네이버를 열고, 돌아온 code 를 같은 주소와 함께 우리 함수로 보내 로그인한다. state 가 다르면 보내지 않는다
{
  const asked = [], sent = [];
  sb.functions = { invoke: async (fn, { body }) => (sent.push([fn, body]), { data: { token_hash: 'th' }, error: null }) };
  answer.verify = { data: { session: user('N') }, error: null };
  const back = (change = '') => async (url) => { asked.push(new URL(url)); return { type: 'success', url: `kickday://auth-callback?code=c1&state=${asked.at(-1).searchParams.get('state')}${change}` }; };
  browser.open = back();
  assert.equal(await auth.signInWithSocial('naver'), true);
  const [u] = asked, state = u.searchParams.get('state'), redirect_uri = 'https://kickday.app/auth/naver';
  assert.deepEqual([u.origin + u.pathname, u.searchParams.get('client_id'), u.searchParams.get('redirect_uri')], ['https://nid.naver.com/oauth2.0/authorize', 'n', redirect_uri]);
  assert.deepEqual(sent, [['naver-login', { code: 'c1', state, redirect_uri }]]);
  assert.deepEqual(calls.at(-1), ['verify', { token_hash: 'th', type: 'magiclink' }]);
  browser.open = back('x');
  await assert.rejects(auth.signInWithSocial('naver'), /네이버로 로그인하지 못했어요/);
  assert.equal(sent.length, 1, 'state 가 다른데 로그인을 요청함');
}
{
  const no = globalThis.fetch;
  globalThis.fetch = async () => ({ json: async () => ({ external: { google: true } }) });
  assert.deepEqual(await auth.readySocials(), ['kakao', 'naver', 'google']);
  globalThis.fetch = no;
}
// 간편 로그인에서 돌아온 주소를 메일 링크로 오해하지 않는다. 창이 닫히고 잠시 뒤부터 다시 받는다
await handleIncomingUrl('kickday://auth-callback#error=server_error');
assert.equal(state().notice, null);
await new Promise((r) => setTimeout(r, 1050));

// ── 2. 초대: 일주일 지난 것은 버리고, 로그인 전에 받은 것은 처음 로그인한 사람의 것 ──
assert.equal(invite(), null, '오래된 초대가 남음');
assert.equal(cleanCode(' ABCD-1234 efgh!'), 'abcd1234efgh');
await handleIncomingUrl('kickday://join?code=ABCD1234efgh');
assert.deepEqual([invite().code, invite().owner], ['abcd1234efgh', null]);
login(user('A'));
assert.equal(invite().owner, 'A', '로그인한 뒤 초대가 이어지지 않음');
logout();
assert.equal(invite(), null, '로그아웃했는데 초대가 남음');
login(user('A'));
keepInvite('forA12345678');
login(user('B')); // 로그아웃을 거치지 않고 다른 계정으로
assert.equal(invite(), null, '다른 사람의 초대가 넘어감');

// ── 3. 계정이 바뀌는 바로 그 순간 이전 사람의 자료가 없다 (다음 그리기를 기다리지 않는다) ──
const team = (id, name = id, role = 'admin') => ({ team: { id, name }, membershipId: `m-${id}`, role });
const fillB = () => { useTeamStore.setState({ activeTeam: team('tB'), memberships: [team('tB')], loaded: true }); useAnnouncementsStore.setState({ announcements: [{ id: 'a' }], loaded: true }); };
const empty = () => { const t = useTeamStore.getState(); return !t.activeTeam && t.memberships.length === 0 && !t.loaded && useAnnouncementsStore.getState().announcements.length === 0; };
fillB();
let atSwitch;
const off = useAuthStore.subscribe(() => { atSwitch = empty(); });
login(user('C'));
assert.ok(atSwitch && empty(), '계정을 바꾼 순간 이전 팀이 남음');
fillB();
login({ ...user('C'), access_token: '새 토큰' }); // 토큰만 새로 받음
assert.ok(!empty(), '토큰 갱신에 자료를 지움');
useAuthStore.setState({ session: null, unreachable: true }); // 끊겨서 모르는 것
assert.ok(!empty(), '연결이 끊겼을 뿐인데 자료를 지움');
login(user('D')); // 끊긴 사이 다른 사람이 로그인
assert.ok(empty(), '끊겼다 돌아온 뒤 다른 계정에 이전 자료가 남음');
off();
logout();

// ── 4. 비밀번호 재설정 ──
const link = 'https://kickday.app/auth-callback#access_token=t&refresh_token=r&type=recovery';
answer.setSession = { data: {}, error: { message: 'Failed to fetch' } };
await handleIncomingUrl(link, true);
await settle();
assert.deepEqual([state().recovery, state().notice, storage.has('kickday.link')], [null, OFFLINE, false], '끊긴 링크를 다 쓴 것으로 적음');
answer.setSession = { data: { session: user('A') }, error: null };
let leaked = false;
const watch = useAuthStore.subscribe((n) => { if (n.session && !n.recovery) leaked = true; });
await handleIncomingUrl(link, true);
await settle();
watch();
assert.ok(!leaked, '링크를 확인하는 동안 앱 화면이 열림');
assert.equal(state().recovery, 'ready');
assert.ok(!storage.get('kickday.link').includes('access_token'), '토큰을 기기에 적음');
// 바꾸다가 앱이 꺼짐 → 다시 켜면 재설정 화면부터
useAuthStore.setState({ recovery: null });
await state().checkSession();
assert.equal(state().recovery, 'ready', '앱을 다시 열자 비밀번호를 안 바꾸고 들어감');
answer.update = { error: { message: 'New password should be different from the old password.' } };
await assert.rejects(state().finishRecovery('x'), /지금 쓰던 비밀번호와 다르게/);
assert.equal(state().recovery, 'ready');
answer.update = { error: null };
await state().finishRecovery('y');
await state().checkSession();
assert.equal(state().recovery, null, '끝났는데 재설정 화면이 또 나옴');
// 안드로이드가 최근 앱에서 옛 주소를 다시 줌
const before = calls.length;
await handleIncomingUrl(link, true);
assert.equal(calls.length, before, '이미 쓴 링크를 다시 처리함');
// 이미 쓴 링크를 메일에서 또 누름
logout();
answer.setSession = { data: {}, error: { message: 'Invalid Refresh Token' } };
await handleIncomingUrl(link);
assert.deepEqual([state().recovery, state().notice], [null, LINK_EXPIRED]);
useAuthStore.setState({ notice: null });
await handleIncomingUrl('https://kickday.app/auth-callback#error=access_denied&error_code=otp_expired');
assert.equal(state().notice, LINK_EXPIRED);
login(user('A'));
assert.equal(state().notice, null, '로그인했는데 옛 안내가 남음');

// ── 5. 팀 만들기: 답을 못 받아도 두 팀이 되지 않는다 ──
pending.length = 0;
const make = (name = '새 팀') => { const p = useTeamStore.getState().createTeam(name, 'futsal'); p.catch(() => {}); return p; };
const mine = async (...list) => (await take('fetchMyMemberships', '나')).resolve(list);
useTeamStore.setState({ memberships: [], activeTeam: null, loaded: true });
useAuthStore.setState({ session: { user: { id: '나' } } });
// 답을 못 받으면 스스로 정하지 않는다: 그사이 생긴 내 팀을 보여 주고 고르게 한다
const cut = () => new TypeError('Failed to fetch');
const own = (id, name, more = {}) => { const t = team(id, name); return { ...t, team: { ...t.team, created_by: '나', created_at: '2026-12-24T01:00:00Z', ...more } }; };
const asks = async (p, ids) => { const e = await p.then(() => assert.fail('묻지 않고 들어감'), (e) => e); assert.deepEqual(e.made?.map((t) => t.id), ids, e.message); };
const pick = (name, picked, region) => { const p = useTeamStore.getState().createTeam(name, 'futsal', region, picked); p.catch(() => {}); return p; };
const asked = (kind) => pending.some((x) => x.kind === kind);
let p = make();
(await take('createTeam', '새 팀')).reject(cut());
await mine(own('t1', '새 팀'));
await asks(p, ['t1']);
assert.equal(useTeamStore.getState().activeTeam, null, '고르기 전에 팀을 염');
p = pick('새 팀', 't1');
await mine(own('t1', '새 팀'));
await p;
assert.equal(useTeamStore.getState().activeTeam.team.id, 't1'); assert.ok(!asked('createTeam'));
// 확인까지 끊김 → 다시 누르면 만들기 전에 먼저 확인한다. 이름이 같은 팀이 둘이면 둘 다 보여 준다
p = make('둘째');
(await take('createTeam', '둘째')).reject(cut());
(await take('fetchMyMemberships', '나')).reject(cut());
await assert.rejects(p, /두 번 만들어지지 않게/);
keepInvite('abcd1234efgh');
p = make('둘째');
await mine(own('t1', '새 팀'), own('t2', '둘째'), own('t3', '둘째'));
await asks(p, ['t2', 't3']);
assert.ok(!asked('createTeam'), '묻기 전에 또 만듦');
// 이름을 고쳐 적고 다시 눌러도 남의 팀·다른 기기에서 만든 팀 이름을 바꾸지 않는다
p = make('셋째');
await mine(own('t1', '새 팀'), own('t2', '둘째', { home_place_name: '부산' }), own('t3', '둘째'));
await asks(p, ['t2', 't3']); assert.ok(!asked('updateTeamName'), '고르기 전에 이름을 바꿈');
p = pick('셋째', 't2', { placeName: '서울 송파구', address: '서울 송파구', latitude: 1, longitude: 2 });
await mine(own('t1', '새 팀'), own('t2', '둘째', { home_place_name: '부산' }), own('t3', '둘째'));
await p;
assert.equal(useTeamStore.getState().activeTeam.team.id, 't2'); assert.ok(!asked('updateTeamName') && !asked('updateTeamHomeLocation'), '이미 정해 둔 지역을 덮음');
assert.equal(invite(), null, '팀에 들어서기 전에 초대를 지우지 않음 — 참여 화면이 또 열린다');
// 그사이 초대로 들어가거나 남의 팀에서 팀장이 된 것은 내가 만든 팀이 아니다 → 묻지 않고 새로 만든다
p = make('넷째');
(await take('createTeam', '넷째')).reject(cut());
await mine(own('t1', '새 팀'), own('t2', '둘째'), own('t3', '둘째'), own('t4', '초대받은 팀', { created_by: '남' }));
await assert.rejects(p, /두 번 만들어지지 않게/);
p = make('넷째');
await mine(own('t1', '새 팀'), own('t2', '둘째'), own('t3', '둘째'), own('t4', '초대받은 팀', { created_by: '남' }));
(await take('createTeam', '넷째')).resolve('t5');
await mine(own('t5', '넷째'));
await p;
assert.equal(useTeamStore.getState().activeTeam.team.id, 't5');
// '아니요, 새로 만들기' → 본 팀은 다시 묻지 않고 만든다
p = make('다섯째');
(await take('createTeam', '다섯째')).reject(cut());
await mine(own('t5', '넷째'), own('t6', '다른 기기 팀'));
await asks(p, ['t6']);
p = pick('다섯째', 'new');
(await take('createTeam', '다섯째')).reject(cut());
await mine(own('t5', '넷째'), own('t6', '다른 기기 팀'), own('t7', '다섯째'));
await asks(p, ['t7']);
p = pick('다섯째', 't7'); await mine(own('t7', '다섯째')); await p;
// 원래 있던 팀을 모른다(목록을 못 불러왔다) → 예전 팀을 방금 만든 팀으로 보지 않고 모두 보여 준다
useTeamStore.setState({ memberships: [], activeTeam: null, loaded: true, membershipsFailed: true });
p = make('여섯째');
(await take('createTeam', '여섯째')).reject(cut());
await mine(own('t1', '예전 팀'), own('t8', '여섯째'));
await asks(p, ['t1', 't8']); assert.equal(useTeamStore.getState().activeTeam, null);
p = pick('여섯째', 't8'); await mine(own('t1', '새 팀'), own('t8', '여섯째')); await p;
// 서버가 거절한 것은 만들어지지 않은 것 — 확인하지 않고 그대로 알린다
p = make('셋째');
(await take('createTeam', '셋째')).reject({ code: '42501', message: '거절' });
await assert.rejects(p, { message: '거절' });
// 이미 들어간 팀의 코드
p = useTeamStore.getState().joinTeam('codecode');
(await take('joinTeamByInvite', 'codecode')).resolve('t1');
await mine(team('t1', '새 팀'), team('t2', '둘째'));
assert.equal(await p, true);
assert.equal(useTeamStore.getState().activeTeam.team.id, 't1', '참여한 팀이 열리지 않음');
console.log('시작·로그인·초대·팀 만들기 점검 통과');
process.exit(0);
