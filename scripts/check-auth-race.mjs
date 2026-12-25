// 로그인·가입·비밀번호 재설정이 겹치거나 답이 늦을 때: node scripts/check-auth-race.mjs
// supabase-js 와 앱 코드는 진짜, 서버(fetch)만 가짜. 실서비스 호출·소리·경기 화면 없음.
import './no-match-load.mjs';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { act, browser, button, create, flush, nav, React, real, render, shows, storage, texts } from './screen-harness.mjs';

real.auth = true;
Object.assign(process.env, { EXPO_PUBLIC_SUPABASE_URL: 'http://server', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k', EXPO_PUBLIC_KAKAO_REST_API_KEY: 'k', EXPO_PUBLIC_NAVER_CLIENT_ID: 'n' });
console.warn = console.error = () => {};

// ── 가짜 서버: 로그인 요청은 test 가 답할 때까지 기다리고, 중단 신호를 무시한다 ──
const asked = []; // { path, method, token, answer(status, body) }
let hang = false; // 로그아웃 요청에 답하지 않는다
globalThis.fetch = (url, init) => {
  const { pathname } = new URL(url);
  if (/health|settings/.test(pathname)) return Promise.resolve(Response.json({ external: { google: false } }));
  if (/logout/.test(pathname)) return hang ? new Promise(() => {}) : Promise.resolve(new Response(null, { status: 204 }));
  return new Promise((ok) => asked.push({ path: pathname.split('/').pop(), method: init?.method ?? 'GET', token: new Headers(init?.headers).get('authorization')?.slice(7), respond: ok, answer: (status, body) => ok(Response.json(body, { status })) }));
};
const limits = []; // 20초 제한 — 기다리지 않고 직접 울린다
const realTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => { if (ms !== 20_000) return realTimeout(fn, ms, ...a); limits.push(fn); return 0; };

const { onlineFetch } = await import('../src/lib/online.ts');
const jwt = (sub) => ['{"alg":"HS256"}', JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 }), 'x'].map((s) => Buffer.from(s).toString('base64url')).join('.');
const session = (id) => ({ access_token: jwt(id), refresh_token: `r-${id}`, expires_in: 3600, token_type: 'bearer', user: { id, email: `${id}@b.co` } });
const sb = createClient('http://server', 'k', { auth: { storage: globalThis.__storage, storageKey: 't', autoRefreshToken: false, persistSession: true, detectSessionInUrl: false }, global: { fetch: onlineFetch } });
globalThis.__fake.supabase = sb;

const auth = await import('../src/features/auth/services/authService.ts');
const { useAuthStore } = await import('../src/features/auth/stores/authStore.ts');
const { handleIncomingUrl } = await import('../src/features/auth/incomingUrl.ts');
const { OFFLINE } = await import('../src/features/auth/authErrors.ts');
const { loginAsked, useHandoff } = await import('../src/lib/handoff.ts');
const { hideToast, tell, tellTop, ToastHost } = await import('../src/components/Toast.tsx');
const { LoginHandoff } = await import('../src/features/auth/LoginHandoff.tsx');
const { EmailLoginScreen } = await import('../src/features/auth/screens/EmailLoginScreen.tsx');
const { SignUpScreen } = await import('../src/features/auth/screens/SignUpScreen.tsx');
const { SocialLoginScreen } = await import('../src/features/auth/screens/SocialLoginScreen.tsx');
const { TERMS } = await import('../src/features/auth/terms.ts');

const settle = async () => { for (let i = 0; i < 12; i++) await flush(); };
const who = async () => [useAuthStore.getState().session?.user.id ?? null, (await sb.auth.getSession()).data.session?.user.id ?? null];
const quiet = (p) => { p.catch(() => {}); return p; };
const login = (id) => quiet(auth.signInWithPassword(`${id}@b.co`, 'pw'));
const join = (id) => quiet(auth.signUpWithPassword(`${id}@b.co`, 'Abcd1234!', id, TERMS.map((t) => t.key)));
/** 끝나지 않으면 실패로 친다 */
const soon = (p) => Promise.race([p, new Promise((_, no) => realTimeout(() => no(new assert.AssertionError({ message: '답이 끝나지 않음' })), 300))]);
const state = () => useAuthStore.getState();
const LOST = /비밀번호를 바꾸지 않았어요/;
const link = (id) => `kickday://auth-callback#access_token=${jwt(id)}&refresh_token=r-${id}&type=recovery`;
/** 비밀번호를 바꾸는 요청이 누구 토큰으로 나갔는지 */
const puts = () => asked.filter((x) => x.method === 'PUT').map((x) => JSON.parse(Buffer.from(x.token.split('.')[1], 'base64url')).sub);
/** 재설정 링크를 눌러 새 비밀번호 화면까지 */
const ready = async (id) => {
  const p = quiet(handleIncomingUrl(link(id)));
  await settle();
  asked.at(-1).answer(200, session(id).user);
  await soon(p);
  assert.equal(state().recovery, 'ready');
};
const BUSY = /다른 로그인을 확인하고 있어요/;
const reset = async () => { await sb.auth.signOut({ scope: 'local' }); await settle(); asked.length = limits.length = 0; storage.delete('kickday.link'); storage.delete('kickday.recovery'); useAuthStore.setState({ notice: null, recovery: null }); hideToast(); nav.isFocused = () => true; };
const ring = async () => { limits.splice(0).forEach((fn) => fn()); await settle(); };
/** 움직임 없이 화면을 띄우고 누른다 */
const press = (r, label) => act(async () => { button(r, label)(); await settle(); });
const reply = (i, status, body) => act(async () => { asked[i].answer(status, body); await settle(); });
const field = (r, label) => r.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onChangeText).at(-1).props.onChangeText;
const joinForm = async () => {
  const r = await render(SignUpScreen, { email: 'B@b.co' });
  await act(async () => { field(r, '이름')('김'); field(r, '비밀번호')('Abcd1234!'); });
  await act(async () => { r.root.findAll((n) => n.props.title === '모두 동의' && n.props.onChange)[0].props.onChange(true); });
  return r;
};
const loginForm = async () => { const r = await render(EmailLoginScreen, { email: 'A@b.co' }); await act(async () => field(r, '비밀번호')('pw')); return r; };
/** 제공사 창에서 동의하고 돌아옴 */
const agree = async (url) => ({ type: 'success', url: `kickday://auth-callback?code=c&state=${new URL(url).searchParams.get('state')}` });
const WRONG = { code: 'invalid_credentials', message: 'Invalid login credentials' };

const blocks = {
  async '가입과 로그인은 어느 쪽이 먼저든 하나만'() {
    let a = login('A');
    await settle();
    await assert.rejects(soon(join('B')), BUSY, '로그인 중에 가입을 또 보냄');
    assert.deepEqual(asked.map((x) => x.path), ['token']);
    asked[0].answer(200, session('A'));
    await a;
    assert.deepEqual(await who(), ['A', 'A']);
    await reset();
    // 가입이 먼저 — 바로 세션이 서는 서버
    const b = join('B');
    await settle();
    await assert.rejects(soon(login('A')), BUSY);
    let opened = 0;
    browser.open = async () => { opened++; return { type: 'cancel' }; };
    await assert.rejects(auth.signInWithSocial('kakao'));
    assert.deepEqual([asked.map((x) => x.path), opened], [['signup'], 0]);
    asked[0].answer(200, session('B'));
    assert.deepEqual(await b, { needsEmailConfirm: false });
    assert.deepEqual(await who(), ['B', 'B']);
    assert.equal(loginAsked(), false);
    await reset();
    // 메일 확인이 켜진 서버 — 세션 없이 끝나고 잠금이 풀린다
    const c = join('C');
    await settle();
    asked[0].answer(200, { id: 'C', email: 'c@b.co' });
    assert.deepEqual(await c, { needsEmailConfirm: true });
    assert.deepEqual([loginAsked(), await who()], [false, [null, null]]);
    // 가입 실패 → 다시, 간편 로그인 취소 → 가입
    let d = join('D');
    await settle();
    asked[1].answer(422, { code: 'user_already_exists', message: 'User already registered' });
    await assert.rejects(soon(d), /이미 가입된 이메일/);
    assert.equal(await auth.signInWithSocial('kakao'), false);
    d = join('D');
    await settle();
    asked[2].answer(200, session('D'));
    await d;
    assert.deepEqual(await who(), ['D', 'D']);
  },
  async '화면: 로그인 답을 기다리면 가입 버튼이, 가입을 기다리면 로그인 버튼이 잠긴다'() {
    let r = await loginForm();
    await press(r, '로그인');
    await act(async () => r.unmount());
    r = await joinForm();
    assert.ok(shows(r, '로그인하는 중'), '가입 화면이 로그인 중인 것을 모름');
    await press(r, '로그인하는 중');
    assert.deepEqual(asked.map((x) => x.path), ['token']);
    assert.ok(!shows(r, BUSY.source));
    await reply(0, 400, WRONG);
    await press(r, '가입하고 시작하기');
    assert.deepEqual(asked.map((x) => x.path), ['token', 'signup'], '로그인이 실패했는데 가입할 수 없음');
    assert.ok(shows(r, '가입하는 중'));
    await act(async () => r.unmount());
    r = await loginForm();
    await press(r, '가입하는 중');
    const s = await render(SocialLoginScreen);
    await press(s, '카카오로 로그인');
    assert.equal(asked.length, 2, '가입을 기다리는 중에 로그인을 보냄');
    await reply(1, 422, { code: 'user_already_exists', message: 'User already registered' });
    assert.ok(shows(r, '로그인') && !shows(r, '가입하는 중'));
    await act(async () => { r.unmount(); s.unmount(); });
  },
  async '중단을 무시하는 요청도 20초에 끝나고, 늦은 성공이 새 세션을 덮지 않는다'() {
    const a = login('A');
    await settle();
    await ring();
    assert.equal(loginAsked(), false, '20초가 지났는데 잠금이 남음');
    await assert.rejects(soon(a), { message: OFFLINE });
    const b = login('B');
    await settle();
    asked[0].answer(200, session('A')); // B 를 기다리는 사이 A 의 늦은 답
    await settle();
    assert.deepEqual([await who(), loginAsked()], [[null, null], true], '늦은 답이 받아들여졌거나 새 요청의 잠금을 풂');
    asked[1].answer(200, session('B'));
    await b;
    assert.deepEqual(await who(), ['B', 'B']);
    await reset();
    // 머리만 오고 본문이 늦음
    const c = login('C');
    await settle();
    let body;
    asked[0].respond(new Response(new ReadableStream({ start: (s) => { body = s; } }), { status: 200, headers: { 'content-type': 'application/json' } }));
    await settle();
    await ring();
    assert.equal(loginAsked(), false, '본문을 기다리며 잠금이 남음');
    await assert.rejects(soon(c), { message: OFFLINE });
    const d = login('D');
    await settle();
    asked[1].answer(200, session('D'));
    await d;
    body.enqueue(new TextEncoder().encode(JSON.stringify(session('C')))); body.close();
    await settle();
    assert.deepEqual(await who(), ['D', 'D'], '늦은 본문이 새 세션을 덮음');
    await reset();
    // 가입
    const e = join('E');
    await settle();
    await ring();
    await assert.rejects(soon(e), { message: OFFLINE });
    asked[0].answer(200, session('E'));
    await settle();
    assert.deepEqual(await who(), [null, null]);
    // 간편 로그인: 우리 함수의 늦은 답은 세션 발급까지 이어지지 않는다
    browser.open = agree;
    const f = quiet(auth.signInWithSocial('naver'));
    await settle();
    assert.equal(asked[1].path, 'naver-login');
    await ring();
    await assert.rejects(soon(f), { message: OFFLINE });
    asked[1].answer(200, { token_hash: 'th' });
    await settle();
    assert.equal(asked.length, 2, '포기한 로그인이 이어짐');
    // 제때 온 답과 오류는 그대로 전해진다
    const g = quiet(auth.signInWithSocial('naver'));
    await settle();
    asked[2].answer(200, { token_hash: 'th' });
    await settle();
    asked[3].answer(200, session('G'));
    assert.equal(await g, true);
    assert.deepEqual(await who(), ['G', 'G']);
    await reset();
    const h = login('H');
    await settle();
    asked[0].answer(400, WRONG);
    await assert.rejects(soon(h), /맞지 않아요/);
  },
  async '화면을 옮긴 뒤 온 실패는 지금 화면에 한 번만'() {
    let host;
    await act(async () => { host = create(React.createElement(ToastHost)); });
    const said = (t) => texts(host).filter((x) => x.includes(t)).length;
    // 이메일 로그인 → 위에 가입 화면을 엶 (로그인 화면은 아래에 남아 있다)
    let r = await loginForm();
    await press(r, '로그인');
    nav.isFocused = () => false;
    await reply(0, 400, WRONG);
    assert.deepEqual([said('이메일 로그인 실패 · 이메일 또는 비밀번호가 맞지 않아요'), shows(r, '맞지 않아요')], [1, false], '안내가 한 번이 아님');
    await act(async () => { hideToast(); r.unmount(); });
    assert.equal(said('맞지 않아요'), 0);
    // 로그인 화면들은 아래에 버튼과 링크가 모여 있다 — 안내는 위에, 다른 화면의 토스트는 그대로 아래에
    const spot = async (show) => { await act(async () => show('안내')); const [w] = [host.toJSON().props.style].flat(2).filter((s) => s && ('top' in s || 'bottom' in s)); await act(async () => hideToast()); return Object.keys(w).filter((k) => k !== 'left'); };
    assert.ok((await spot(tellTop)).includes('top') && (await spot(tell)).includes('bottom'));
    // 간편 로그인 → 뒤로
    nav.isFocused = () => true;
    browser.open = agree;
    r = await render(SocialLoginScreen);
    await press(r, '카카오로 로그인');
    await act(async () => r.unmount());
    r = await render(SocialLoginScreen); // 다시 들어온 화면
    await reply(1, 500, { error: 'boom' });
    assert.deepEqual([said('카카오로 로그인하지 못했어요'), shows(r, '카카오로 로그인하지 못했어요')], [1, false]);
    await act(async () => { hideToast(); r.unmount(); });
    // 가입 → 뒤로: 실패, 그리고 메일을 보낸 것
    for (const [status, body, text] of [[422, { code: 'user_already_exists', message: 'User already registered' }, '회원가입 실패 · 이미 가입된 이메일'], [200, { id: 'B', email: 'b@b.co' }, '가입 확인 메일을 보냈어요']]) {
      r = await joinForm();
      await press(r, '가입하고 시작하기');
      await act(async () => r.unmount());
      await reply(asked.length - 1, status, body);
      assert.equal(said(text), 1, text);
      await act(async () => hideToast());
    }
    // 그대로 있으면 그 화면 안에만
    r = await loginForm();
    await press(r, '로그인');
    await reply(asked.length - 1, 400, WRONG);
    assert.deepEqual([said('맞지 않아요'), shows(r, '맞지 않아요')], [0, true]);
    await act(async () => { r.unmount(); host.unmount(); });
  },
  async '홈으로 가는 전환은 로그인에만 — 가입은 전과 같이 바로 바뀐다'() {
    let turns = 0;
    const off = useHandoff.subscribe((s, p) => { if (s.active && !p.active) turns++; });
    let r;
    await act(async () => { r = create(React.createElement(LoginHandoff, { showLogin: true, login: null }, null)); });
    const go = async (start, id) => { const p = start(id); await settle(); await act(async () => { asked.at(-1).answer(200, session(id)); await p; await settle(); }); const n = turns; assert.equal(loginAsked(), false); await act(reset); return n; };
    assert.equal(await go(join, 'B'), 0);
    assert.equal(await go(login, 'A'), 1);
    off();
    await act(async () => r.unmount());
  },
};
Object.assign(blocks, {
  async '재설정: 링크 → 새 비밀번호 저장, 다시 켜도 이어짐'() {
    await ready('A');
    assert.ok(!storage.get('kickday.link').includes('access_token'));
    useAuthStore.setState({ recovery: null }); // 앱을 다시 켬
    await state().checkSession();
    assert.equal(state().recovery, 'ready');
    // 켜면서 만료된 토큰을 새로 받아도(세션 알림이 먼저 온다) 이어진다
    useAuthStore.setState({ recovery: null, recoveryFor: null });
    storage.set('t', JSON.stringify({ ...session('A'), expires_at: 1 }));
    const opening = state().checkSession();
    await settle();
    assert.equal(asked.at(-1).path, 'token');
    asked.at(-1).answer(200, session('A'));
    await soon(opening);
    assert.deepEqual([state().recovery, state().recoveryFor], ['ready', 'A'], '토큰을 새로 받았더니 재설정을 건너뜀');
    let save = quiet(state().finishRecovery('Abcd1234!'));
    await settle();
    assert.deepEqual(puts(), ['A']);
    asked.at(-1).answer(422, { code: 'same_password', message: 'New password should be different from the old password.' });
    await assert.rejects(soon(save), /지금 쓰던 비밀번호와 다르게/);
    assert.equal(state().recovery, 'ready', '저장이 거절됐는데 재설정이 끝남');
    save = quiet(state().finishRecovery('Abcd1234@'));
    await settle();
    asked.at(-1).answer(200, session('A').user);
    await soon(save);
    assert.deepEqual([puts(), state().recovery, storage.has('kickday.recovery'), loginAsked(), await who()], [['A', 'A'], null, false, false, ['A', 'A']]);
    await state().checkSession();
    assert.equal(state().recovery, null);
  },
  async '재설정: 로그인·가입과 한 번에 하나, 막힌 링크는 다시 쓸 수 있다'() {
    let host;
    await act(async () => { host = create(React.createElement(ToastHost)); });
    for (const start of [login, join]) {
      const b = start('B');
      await settle();
      await act(async () => { await soon(handleIncomingUrl(link('A'))); await settle(); });
      assert.deepEqual([asked.map((x) => x.path).filter((x) => x === 'user'), state().recovery], [[], null], '로그인 중에 재설정 링크를 처리함');
      assert.ok(shows(host, '메일의 링크를 다시 눌러 주세요'), '왜 안 되는지 말하지 않음');
      assert.ok(!storage.has('kickday.link'), '못 쓴 링크를 다 쓴 것으로 적음');
      asked.at(-1).answer(200, session('B'));
      await b;
      assert.deepEqual([await who(), state().recovery], [['B', 'B'], null]);
      await act(async () => ready('A')); // 끝난 뒤 다시 누르면 된다
      assert.deepEqual(await who(), ['A', 'A']);
      await act(reset);
    }
    // 링크를 확인하는 중에는 로그인·가입이, 저장하는 중에는 새 링크가 막힌다
    const opening = quiet(handleIncomingUrl(link('A')));
    await settle();
    assert.equal(state().recovery, 'checking');
    await assert.rejects(soon(login('B')), BUSY);
    await assert.rejects(soon(join('B')), BUSY);
    asked[0].answer(200, session('A').user);
    await soon(opening);
    const save = quiet(state().finishRecovery('Abcd1234!'));
    await settle();
    await act(async () => { await soon(handleIncomingUrl(link('B'))); });
    await assert.rejects(soon(login('B')), BUSY);
    assert.deepEqual([asked.map((x) => `${x.method} ${x.path}`), state().recovery], [['GET user', 'PUT user'], 'ready']);
    asked[1].answer(200, session('A').user);
    await soon(save);
    assert.equal(state().recovery, null);
    await act(async () => { hideToast(); host.unmount(); });
  },
  async '재설정: 준비한 계정과 지금 계정이 다르면 변경 요청을 보내지 않는다'() {
    const blocked = async (name) => {
      await assert.rejects(soon(state().finishRecovery('Abcd1234!')), LOST, name);
      assert.deepEqual([puts(), state().recovery, storage.has('kickday.recovery'), loginAsked()], [[], null, false, false], name);
      await reset();
    };
    // SDK 세션이 다른 계정으로 바뀜 → 그 순간 준비가 풀리고 안내한다
    await ready('A');
    let leaked = false;
    const off = useAuthStore.subscribe((s) => { if (s.session?.user.id === 'B' && s.recovery) leaked = true; });
    const swap = sb.auth.setSession({ access_token: jwt('B'), refresh_token: 'r-B' });
    await settle();
    asked.at(-1).answer(200, session('B').user);
    await swap;
    off();
    assert.deepEqual([leaked, state().recovery, storage.has('kickday.recovery')], [false, null, false], '계정이 바뀌었는데 재설정 준비가 남음');
    assert.match(state().notice, LOST);
    await blocked('세션 교체 뒤');
    // 로그아웃
    await ready('A');
    await sb.auth.signOut({ scope: 'local' });
    assert.equal(state().recovery, null);
    await blocked('로그아웃 뒤');
    // 앱만 다른 계정을 보고 있음
    await ready('A');
    useAuthStore.setState({ session: session('B') });
    await blocked('앱 계정이 다름');
    // SDK 만 다른 계정을 들고 있음 (알림 없이)
    await ready('A');
    storage.set('t', JSON.stringify({ ...session('B'), expires_at: Math.floor(Date.now() / 1000) + 3600 }));
    await blocked('SDK 계정이 다름');
    // 확인한 바로 뒤, 요청을 만들기 직전에 바뀜
    await ready('A');
    const real = sb.auth.updateUser;
    sb.auth.updateUser = function (...a) { storage.set('t', JSON.stringify({ ...session('B'), expires_at: Math.floor(Date.now() / 1000) + 3600 })); return real.apply(this, a); };
    await blocked('확인 직후 바뀜').finally(() => { sb.auth.updateUser = real; });
    // 누구인지 모르는 준비 상태
    useAuthStore.setState({ session: session('A'), recovery: 'ready', recoveryFor: null });
    await blocked('대상을 모름');
  },
  async '재설정: 확인할 수 없으면 보내지 않고, 준비는 남긴다'() {
    await ready('A');
    const real = sb.auth.getSession;
    sb.auth.getSession = async () => ({ data: { session: null }, error: Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 }) });
    await assert.rejects(soon(state().finishRecovery('Abcd1234!')), { message: OFFLINE });
    sb.auth.getSession = real;
    assert.deepEqual([puts(), state().recovery, loginAsked()], [[], 'ready', false]);
    // 링크를 확인한 뒤 SDK 가 다른 계정을 들고 있으면 준비로 넘어가지 않는다
    await reset();
    const opening = quiet(handleIncomingUrl(link('A')));
    await settle();
    sb.auth.getSession = async () => ({ data: { session: session('B') }, error: null });
    asked[0].answer(200, session('A').user);
    await soon(opening).finally(() => { sb.auth.getSession = real; });
    assert.deepEqual([state().recovery, storage.has('kickday.recovery'), loginAsked()], [null, false, false]);
    assert.match(state().notice, LOST);
    // 늦게 끝난 세션 확인이 그사이 바뀐 계정을 되돌리지 않는다
    await reset();
    let old;
    sb.auth.getSession = () => new Promise((ok) => { old = ok; });
    const check = state().checkSession();
    sb.auth.getSession = real;
    await ready('A');
    old({ data: { session: session('B') }, error: null });
    await check;
    assert.deepEqual([await who(), state().recovery], [['A', 'A'], 'ready'], '늦은 확인이 앱 계정을 되돌림');
    // 20초 안에 답이 없는 링크: 풀리고, 늦은 답은 버리고, 링크는 다시 쓸 수 있다
    await reset();
    const slow = quiet(handleIncomingUrl(link('A')));
    await settle();
    await ring();
    await soon(slow);
    assert.deepEqual([state().recovery, state().notice, loginAsked(), storage.has('kickday.link')], [null, OFFLINE, false, false]);
    asked[0].answer(200, session('A').user);
    await settle();
    assert.deepEqual(await who(), [null, null]);
    // 간편 로그인 창을 기다리는데 재설정 링크가 돌아옴 → 그 계정으로 로그인시키지 않는다
    sb.auth.signInWithOAuth = async () => ({ data: { url: 'https://example.com' }, error: null });
    browser.open = async () => ({ type: 'success', url: link('A') });
    await assert.rejects(soon(auth.signInWithSocial('google')), /로그인하지 못했어요/);
    assert.deepEqual(await who(), [null, null]);
  },
});
Object.assign(blocks, {
  async '어긋남: SDK 만 다른 계정이면 저장을 막고, 앱과 SDK 모두 로그아웃한다'() {
    const other = (expires_at = Math.floor(Date.now() / 1000) + 3600) => storage.set('t', JSON.stringify({ ...session('B'), expires_at }));
    const homes = []; // 재설정이 풀린 채 로그인이 살아 있던 순간 = 홈이 열린다
    const off = useAuthStore.subscribe((s) => { if (s.session && !s.recovery) homes.push(s.session.user.id); });
    const real = sb.auth.updateUser;
    try {
      for (const late of [false, true]) { // 누르기 전에 바뀜, 요청을 만들기 직전에 바뀜
        await ready('A'); homes.length = 0;
        if (late) sb.auth.updateUser = function (...a) { other(); return real.apply(this, a); }; else other();
        await assert.rejects(soon(state().finishRecovery('Abcd1234!')), LOST);
        sb.auth.updateUser = real;
        assert.deepEqual([puts(), homes, await who(), state().recovery, storage.has('kickday.recovery'), loginAsked()], [[], [], [null, null], null, false, false]);
        assert.match(state().notice, LOST);
        await state().checkSession(); // 다시 켬
        assert.deepEqual([homes, await who(), state().recovery], [[], [null, null], null]);
        await reset();
      }
      // SDK 의 로그인을 지울 수도 없는 때(만료 + 끊김)에도 앱은 앞사람의 홈을 열지 않는다
      await ready('A'); homes.length = 0;
      const out = sb.auth.signOut; other();
      sb.auth.signOut = async () => ({ error: new Error('offline') });
      await assert.rejects(soon(state().finishRecovery('Abcd1234!')), LOST).finally(() => { sb.auth.signOut = out; });
      assert.deepEqual([homes, state().session, state().recovery], [[], null, null]);
      await reset();
      // 로그아웃 요청의 답이 없어도 20초에 끝난다
      await ready('A'); homes.length = 0; other(); hang = true;
      const p = quiet(state().finishRecovery('Abcd1234!'));
      await settle(); await ring(); hang = false;
      await assert.rejects(soon(p), LOST);
      assert.deepEqual([homes, await who(), loginAsked()], [[], [null, null], false]);
      // 새 링크로 다시 하면 된다
      await ready('B');
      const save = quiet(state().finishRecovery('Abcd1234!')); await settle();
      assert.deepEqual(puts(), ['B']);
      asked.at(-1).answer(200, session('B').user); await soon(save);
      assert.deepEqual([await who(), state().recovery], [['B', 'B'], null]);
    } finally { off(); hang = false; sb.auth.updateUser = real; }
  },
  async '두 번째 링크: 준비 중에는 요청 없이 거절하고, 켜면서 실패한 링크도 준비를 풀지 않는다'() {
    let host;
    await act(async () => { host = create(React.createElement(ToastHost)); });
    const kept = async (why) => { assert.deepEqual([state().recovery, state().recoveryFor, storage.get('kickday.recovery'), await who(), loginAsked()], ['ready', 'A', 'A', ['A', 'A'], false], why); };
    const reopen = async () => { useAuthStore.setState({ recovery: null, recoveryFor: null }); await state().checkSession(); };
    await act(async () => ready('A'));
    const n = asked.length, mark = storage.get('kickday.link');
    for (const url of [link('B'), link('A').replace('r-A', 'r-A2')]) {
      await act(async () => { await soon(handleIncomingUrl(url)); });
      await kept('새 링크가 준비를 바꿈');
      assert.ok(shows(host, '이미 새 비밀번호를 정하고 있어요'));
      await act(async () => hideToast());
    }
    assert.deepEqual([asked.length, storage.get('kickday.link')], [n, mark], '거절한 링크를 보냈거나 다 쓴 것으로 적음');
    await act(async () => handleIncomingUrl('kickday://auth-callback#error=access_denied&error_code=otp_expired'));
    await kept('만료된 링크가 준비를 바꿈');
    assert.ok(shows(host, '만료됐거나 이미 사용됐어요'));
    assert.equal(state().notice, null, '저장한 뒤에 뒤늦은 안내가 나옴');
    await act(async () => hideToast());
    await reopen(); await kept('다시 켜니 준비가 사라짐');
    // 저장 실패 → 다시 켬 → 재시도
    let save = quiet(state().finishRecovery('Abcd1234!')); await settle();
    asked.at(-1).answer(500, { message: 'boom' }); await assert.rejects(soon(save));
    await kept('저장 실패'); await reopen(); await kept('저장 실패 뒤 다시 켬');
    // 앱을 켜면서 받은 링크가 실패(만료, 끊김) — 저장된 준비를 확인하기 전이든 뒤든 그대로 이어진다
    for (const early of [false, true]) for (const fail of ['만료', '끊김']) {
      const homes = []; useAuthStore.setState({ recovery: null, recoveryFor: null, session: early ? null : state().session, initialized: !early });
      const off = useAuthStore.subscribe((s) => { if (s.session && !s.recovery) homes.push(1); });
      const bad = quiet(handleIncomingUrl(link('B'), true));
      const boot = early && state().checkSession();
      await settle();
      if (fail === '만료') asked.at(-1).answer(403, { code: 'session_not_found', message: 'x' }); else await ring();
      await act(async () => { await soon(bad); await boot; });
      off();
      await kept(`${fail} ${early}`); assert.deepEqual([homes, state().notice], [[], null]);
      await act(async () => hideToast());
      await reopen(); await kept(`${fail} 뒤 다시 켬`);
      storage.delete('kickday.link');
    }
    save = quiet(state().finishRecovery('Abcd1234@')); await settle();
    asked.at(-1).answer(200, session('A').user); await soon(save);
    await reopen();
    assert.deepEqual([state().recovery, storage.has('kickday.recovery'), await who()], [null, false, ['A', 'A']], '끝난 재설정이 되살아남');
    // 다른 계정 것으로 남은 표시는 지운다 — 나중에 그 계정으로 로그인했을 때 되살아나지 않게
    storage.set('kickday.recovery', 'Z'); await reopen(); await settle();
    assert.deepEqual([state().recovery, storage.has('kickday.recovery')], [null, false]);
    await act(async () => { hideToast(); host.unmount(); });
  },
});
const only = process.argv[2] ?? '';
let bad = 0;
for (const [name, run] of Object.entries(blocks).filter(([n]) => n.includes(only) || /[\\/]/.test(only))) {
  useHandoff.setState({ active: false, asking: null });
  while (auth.socialPending()) await new Promise((r) => realTimeout(r, 50)); // 간편 로그인 창이 닫히고 1초는 돌아온 주소를 무시한다
  await act(reset);
  await run().then(() => console.log('PASS', name), (e) => { bad++; console.log('FAIL', name, '·', e.message.split('\n')[0], e.stack.match(/check-auth-race\.mjs:\d+/g)?.[0]); });
}
process.exit(bad ? 1 : 0);
