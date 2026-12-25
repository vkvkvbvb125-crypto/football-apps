// 로그인·가입이 겹치거나 답이 늦을 때: node scripts/check-auth-race.mjs
// supabase-js 와 앱 코드는 진짜, 서버(fetch)만 가짜. 실서비스 호출·소리·경기 화면 없음.
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { act, browser, button, create, flush, nav, React, real, render, shows, storage, texts } from './screen-harness.mjs';

real.auth = true;
Object.assign(process.env, { EXPO_PUBLIC_SUPABASE_URL: 'http://server', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k', EXPO_PUBLIC_KAKAO_REST_API_KEY: 'k', EXPO_PUBLIC_NAVER_CLIENT_ID: 'n' });
console.warn = console.error = () => {};

// ── 가짜 서버: 로그인 요청은 test 가 답할 때까지 기다리고, 중단 신호를 무시한다 ──
const asked = []; // { path, answer(status, body), body(…) }
globalThis.fetch = (url) => {
  const { pathname } = new URL(url);
  if (/health|settings/.test(pathname)) return Promise.resolve(Response.json({ external: { google: false } }));
  if (/logout/.test(pathname)) return Promise.resolve(new Response(null, { status: 204 }));
  return new Promise((ok) => asked.push({ path: pathname.split('/').pop(), respond: ok, answer: (status, body) => ok(Response.json(body, { status })) }));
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
const { OFFLINE } = await import('../src/features/auth/authErrors.ts');
const { loginAsked, useHandoff } = await import('../src/lib/handoff.ts');
const { hideToast, ToastHost } = await import('../src/components/Toast.tsx');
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
const BUSY = /다른 로그인을 확인하고 있어요/;
const reset = async () => { await sb.auth.signOut({ scope: 'local' }); await settle(); asked.length = limits.length = 0; hideToast(); nav.isFocused = () => true; };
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
const only = process.argv[2] ?? '';
let bad = 0;
for (const [name, run] of Object.entries(blocks).filter(([n]) => n.includes(only) || /[\\/]/.test(only))) {
  useHandoff.setState({ active: false, asking: null });
  await act(reset);
  await run().then(() => console.log('PASS', name), (e) => { bad++; console.log('FAIL', name, '·', e.message.split('\n')[0], e.stack.match(/check-auth-race\.mjs:\d+/g)?.[0]); });
}
process.exit(bad ? 1 : 0);
