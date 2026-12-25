// 재설정하던 계정이 아닌 로그인이 되살아나지 않는지: node scripts/check-auth-restore.mjs
// lib/supabase·supabase-js(오류 판별 포함)·앱 코드는 진짜, 서버(fetch)와 기기 저장소만 가짜. boot() 는 저장소만 남기고 앱을 새로 켠다.
import './no-match-load.mjs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import '@supabase/supabase-js'; // 틀(screen-harness)의 가짜가 걸리기 전에 진짜를 불러 둔다
import { act, button, flush, navs, real, render, secure, shows, storage, texts } from './screen-harness.mjs';
import { newKey, seal, SERVICE, unseal } from './sealed.mjs';

real.auth = real.supabase = true;
Object.assign(process.env, { EXPO_PUBLIC_SUPABASE_URL: 'http://server', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' });
console.warn = console.error = () => {};
delete globalThis.BroadcastChannel; // 휴대폰에는 없다. 두면 먼저 켠 앱들이 함께 움직인다
registerHooks({ // 켤 때마다 앱 모듈을 새로 불러온다
  resolve(spec, ctx, next) {
    const boot = (spec.match(/\?boot=\d+$/) ?? ctx.parentURL?.match(/\/src\/.*(\?boot=\d+)$/)?.slice(1))?.[0];
    const r = next(spec.replace(/\?boot=\d+$/, ''), ctx);
    return boot && /\/src\/.*\.tsx?$/.test(r.url) ? { ...r, url: r.url + boot } : r;
  },
  load: (url, ctx, next) => next(/\.tsx\?boot=/.test(url) ? url.split('?')[0] : url, ctx), // 틀은 .tsx 로 끝나는 주소만 바꿔 준다
});
const realTimeout = globalThis.setTimeout; // SDK 의 재시도(최대 30초)와 15·20초 제한을 기다리지 않는다
globalThis.setTimeout = (fn, ms, ...a) => ([15_000, 20_000].includes(ms) ? 0 : realTimeout(fn, Math.min(ms ?? 0, 1), ...a));

let skew = 0; // SDK 는 갱신에 실패하면 잠시 다시 묻지 않는다 — 시계를 넘긴다
const clock = Date.now; Date.now = () => clock() + skew;
const now = () => Math.floor(Date.now() / 1000);
const jwt = (sub) => ['{"alg":"HS256"}', JSON.stringify({ sub, exp: now() + 3600 }), 'x'].map((s) => Buffer.from(s).toString('base64url')).join('.');
const session = (id) => ({ access_token: jwt(id), refresh_token: `r-${id}`, expires_in: 3600, token_type: 'bearer', user: { id, email: `${id}@b.co` } });
const online = () => { offline = false; skew += 120_000; };
let offline = false, hold = null; // hold: 토큰 갱신의 답을 붙잡는다
let puts = [];
globalThis.fetch = async (url, init) => {
  if (offline) throw new TypeError('Network request failed');
  const { pathname, search } = new URL(url), body = init?.body ? JSON.parse(init.body) : {};
  if (/refresh_token/.test(search)) { await hold; return Response.json(session(body.refresh_token.slice(2))); }
  if (/grant_type=password/.test(search)) return Response.json(session(body.email[0].toUpperCase()));
  if (/logout/.test(pathname)) return new Response(null, { status: 204 });
  if (/\/user$/.test(pathname)) {
    const id = JSON.parse(Buffer.from(new Headers(init.headers).get('authorization').split('.')[1], 'base64url')).sub;
    if (init.method === 'PUT') puts.push(id);
    return Response.json(session(id).user);
  }
  return Response.json({});
};
const AUTH = 'sb-server-auth-token', KEY = 'kickday.recovery';
const SLOT = SERVICE + AUTH;
const keep = (id, expired) => {
  const s = JSON.stringify({ ...session(id), expires_at: expired ? 1 : now() + 3600 });
  if (!secure.has(SLOT)) secure.set(SLOT, newKey());
  storage.set(AUTH, seal(AUTH, s, secure.get(SLOT)));
};
const stored = () => JSON.parse(unseal(AUTH, storage.get(AUTH), secure.get(SLOT)) ?? 'null')?.user.id ?? null;
const settle = async () => { for (let i = 0; i < 20; i++) await flush(); };
const { removeItem: remove, setItem: put } = globalThis.__storage, { deleteItemAsync: forget, setItemAsync: lockIn, getItemAsync: unlock } = globalThis.__secure;
const free = () => { Object.assign(globalThis.__storage, { removeItem: remove, setItem: put }); Object.assign(globalThis.__secure, { deleteItemAsync: forget, setItemAsync: lockIn, getItemAsync: unlock }); };
let n = 0, last;
const boots = [];
/** 앱을 켠다. homes: 재설정이 아닌데 로그인이 서 있던 순간(홈이 열리고 자료를 불러온다)의 계정들 */
const boot = async (wait = true) => {
  last?.supabase.auth.stopAutoRefresh();
  const q = `?boot=${++n}`, homes = [], seen = new Set();
  const { supabase } = await import(`../src/lib/supabase.ts${q}`);
  const { useAuthStore } = await import(`../src/features/auth/stores/authStore.ts${q}`);
  assert.equal(new Set([...boots, supabase]).size, boots.push(supabase), '새로 켜지지 않음');
  const service = await import(`../src/features/auth/services/authService.ts${q}`);
  const note = (s) => { if (s.session) { seen.add(s.session.user.id); if (!s.recovery) homes.push(s.session.user.id); } if (s.lastUserId) seen.add(s.lastUserId); };
  note(useAuthStore.getState()); // 구독하기 전에 이미 정해진 것도 본다
  useAuthStore.subscribe(note);
  last = { q, store: useAuthStore, supabase, homes, seen, state: useAuthStore.getState, service, login: (id) => service.signInWithPassword(`${id}@b.co`, 'pw') };
  if (wait) { for (let i = 0; i < 40 && !last.state().initialized; i++) await settle(); assert.ok(last.state().initialized); await settle(); note(last.state()); }
  return last;
};
const is = (app, id, recovery, why) => assert.deepEqual([app.state().session?.user.id ?? null, stored(), app.state().recovery], [id, id, recovery], why);
/** 기기에서 로그인을 지우기가 안 된다 — 본문도, 그 자리의 '지움' 표시도, 열쇠도. silent: 오류 없이 그대로 남는다. all: 표식도 못 지운다 */
const stuck = ({ silent, all } = {}) => {
  const fail = async () => { if (!silent) throw new Error('disk'); };
  globalThis.__storage.removeItem = (k) => (k === AUTH || all ? fail() : remove(k));
  globalThis.__storage.setItem = (k, v) => (v === 'kd1.gone' ? fail() : put(k, v));
  globalThis.__secure.deleteItemAsync = fail;
  globalThis.__secure.setItemAsync = (k, v, o) => (v === 'kd1.gone' ? fail() : lockIn(k, v, o));
};
/** 로그인은 기기에 남았지만(id) 앱에는 어디에도 없다 */
const barred = (app, id, why, how = 'barred') => assert.deepEqual([app.state().initialized, app.state().session, app.state().recovery, app.state().lastUserId ?? null, app.state().unreachable, app.state().undeleted ?? null, stored()], [true, null, null, null, false, id && how, id], why);
const LOST = /비밀번호를 바꾸지 않았어요/, OFFLINE = /인터넷에 연결되지/;
const ready = async () => { keep('A'); storage.set(KEY, 'A'); const app = await boot(); is(app, 'A', 'ready'); return app; };
/** B 는 어디에도 보이지 않고, 다시 켜도 그대로이며, 로그인은 된다 */
const shut = async (app, why) => {
  await settle();
  is(app, null, null, why);
  assert.ok(!app.seen.has('B') && !app.homes.length, `${why}: 다른 계정이 보임`);
  assert.deepEqual(puts, []);
  const again = await boot();
  is(again, null, null, `${why} → 다시 켬`);
  assert.deepEqual(again.homes, []);
  await again.login('b'); await settle();
  is(again, 'B', null, `${why} → 직접 로그인`);
  is(await boot(), 'B', null, `${why} → 로그인하고 다시 켬`);
};

const blocks = {
  async '저장 중 다른 계정의 만료 세션이 갱신되면 막는다'() {
    const app = await ready();
    keep('B', true);
    await assert.rejects(app.state().finishRecovery('Abcd1234!'), LOST);
    assert.match(app.state().notice, LOST);
    await shut(app, '저장 중 갱신');
  },
  async '오프라인에서 다시 이어질 때 다른 계정의 만료 세션이 갱신되면 막는다'() {
    for (const via of ['checkSession', 'refresh']) { // 화면의 다시 확인, SDK 의 자동 갱신
      const app = await ready();
      keep('B', true); offline = true;
      if (via === 'checkSession') await app.state().checkSession();
      online();
      if (via === 'checkSession') await app.state().checkSession(); else await app.supabase.auth.getSession();
      await shut(app, via); await clean();
    }
  },
  async '오프라인에서 지우고, 다시 켜도 다른 계정이 돌아오지 않는다'() {
    const app = await ready();
    keep('B', true); offline = true;
    await assert.rejects(app.state().finishRecovery('Abcd1234!'));
    await app.state().checkSession();
    online();
    await shut(app, '끊긴 채 저장');
    await clean();
    // 재설정 중에 꺼졌고, 켤 때 다른 계정의 만료 세션이 남아 있다
    for (const off of [true, false]) {
      storage.set(KEY, 'A'); keep('B', true); offline = off;
      const cold = await boot();
      assert.deepEqual([cold.state().session, cold.state().unreachable, [...cold.seen]], [null, false, []], '켤 때 다른 계정의 저장된 일정이나 화면이 열림');
      online();
      await shut(cold, `켤 때 끊김 ${off}`); await clean();
    }
  },
  async '기기에서 지우지 못하면 다음에 켤 때도 막고 다시 지운다'() {
    const app = await ready();
    keep('B');
    stuck();
    await assert.rejects(app.state().finishRecovery('Abcd1234!'), LOST);
    for (const a of [app, await boot(), await boot()]) {
      await settle();
      assert.deepEqual([a.state().session, a.state().recovery, a.homes, a.seen.has('B'), stored()], [null, null, [], false, 'B']);
    }
    // 못 지운 채로도 직접 로그인하면 된다
    await last.login('c'); await settle();
    is(last, 'C', null); assert.ok(!storage.has(KEY));
    free();
    await clean();
    storage.set(KEY, 'A'); keep('B');
    await shut(await boot(), '다시 지움');
  },
  async '갱신의 답이 늦게 와도 지운 로그인이 돌아오지 않는다'() {
    const app = await ready();
    keep('B', true); let go; hold = new Promise((ok) => { go = ok; });
    const save = app.state().finishRecovery('Abcd1234!').catch((e) => e);
    await settle();
    await Promise.race([app.state().checkSession(), settle()]);
    go(); hold = null;
    assert.ok((await save) instanceof Error); assert.match(app.state().notice, LOST);
    await shut(app, '늦은 갱신');
  },
  async '같은 계정: 끊겨도, 갱신돼도, 다시 켜도 재설정이 이어지고 저장된다'() {
    let app = await ready();
    keep('A', true); offline = true;
    await assert.rejects(app.state().finishRecovery('Abcd1234!'), OFFLINE);
    await app.state().checkSession();
    assert.deepEqual([app.state().recovery, app.state().unreachable, stored()], ['ready', true, 'A']);
    await assert.rejects(app.state().finishRecovery('Abcd1234!'), OFFLINE, '확인하지 못했을 뿐인데 준비가 풀림');
    assert.equal(app.state().recovery, 'ready');
    app = await boot(); // 끊긴 채 켬
    assert.deepEqual([app.state().unreachable, app.state().lastUserId, stored()], [true, 'A', 'A']);
    online();
    await app.supabase.auth.getSession(); await app.state().checkSession(); await settle(); // 자동 갱신이 먼저 온다
    is(app, 'A', 'ready'); assert.deepEqual(app.homes, [], '재설정을 건너뛰고 홈이 열림');
    await app.state().finishRecovery('Abcd1234!'); await settle();
    assert.deepEqual(puts, ['A']); is(app, 'A', null); assert.ok(!storage.has(KEY));
    is(await boot(), 'A', null);
  },
  async '새 링크·보통 로그인·로그아웃은 전과 같다'() {
    const link = (id) => `kickday://auth-callback#access_token=${jwt(id)}&refresh_token=r-${id}&type=recovery`;
    // 표시가 A 로 남은 채 B 의 링크를 누름 → 확인한 B 로 재설정
    storage.set(KEY, 'A');
    for (const early of [true, false]) {
      const app = await boot(!early);
      assert.equal(await app.state().startRecovery(link('B')), true); await settle();
      is(app, 'B', 'ready'); assert.deepEqual([app.homes, storage.get(KEY)], [[], 'B']);
      is(await boot(), 'B', 'ready');
      await last.state().signOut(); await settle(); // 그만두기
      is(last, null, null); assert.ok(!storage.has(KEY));
      storage.set(KEY, 'A');
    }
    await clean();
    // 재설정과 상관없는 만료 세션: 끊기면 모름, 이어지면 그대로 로그인
    keep('B', true); offline = true;
    let app = await boot();
    assert.deepEqual([app.state().unreachable, app.state().lastUserId, stored()], [true, 'B', 'B']);
    online(); await app.state().checkSession();
    is(app, 'B', null); assert.equal(app.state().unreachable, false);
    // 만료 + 끊김에서 로그아웃해도 정말 로그아웃된다
    keep('B', true); offline = true;
    await app.state().signOut(); offline = false; await settle();
    is(app, null, null, '끊긴 채 로그아웃'); is(await boot(), null, null, '로그아웃한 계정이 돌아옴');
  },
};
Object.assign(blocks, {
  async '그만두기: 끊긴 채 지우지 못하면 완료라고 하지 않고, 몇 번을 다시 켜도 막는다'() {
    for (const how of [{}, { silent: true }, { all: true }]) for (const from of ['재설정', '홈']) {
      const why = `${JSON.stringify(how)} ${from}`;
      keep('A'); if (from === '재설정') storage.set(KEY, 'A');
      const app = await boot(); is(app, 'A', from === '재설정' ? 'ready' : null, why);
      keep('A', true); offline = true; stuck(how); app.homes.length = 0;
      await app.state().signOut(); await settle();
      barred(app, 'A', why);
      assert.equal(app.state().notice, null, why);
      // 끊긴 채, 이어진 채, 그사이 다른 계정의 것이 남아도 — 켤 때마다 막는다
      for (const [off, id] of [[true, 'A'], [false, 'A'], [false, 'A'], [false, 'B'], [true, 'B']]) {
        keep(id, off); if (off) offline = true; else online();
        const cold = await boot();
        barred(cold, id, `${why} 다시 켬 ${off} ${id}`);
        assert.deepEqual([cold.homes, [...cold.seen]], [[], []], `${why} 켜는 순간 로그인이 보임`);
        await cold.supabase.auth.getSession(); await cold.state().checkSession(); await settle(); // 갱신과 다시 확인
        barred(cold, id, `${why} 갱신 ${off} ${id}`); assert.deepEqual([cold.homes, [...cold.seen]], [[], []]);
      }
      online(); await last.state().retryErase(); // 아직 고장
      barred(last, 'B', `${why} 다시 시도 실패`);
      // 저장소가 돌아옴: 다시 시도로 지우거나, 다시 켤 때 저절로
      free();
      if (from === '홈') await last.state().retryErase(); else await boot();
      barred(last, null, `${why} 정리`); assert.equal(last.state().notice, null);
      assert.ok(!storage.get(KEY), `${why} 표식이 남음`);
      for (const id of ['A', 'B']) { // 같은 계정, 다른 계정으로 다시 로그인
        await last.login(id.toLowerCase()); await settle(); is(last, id, null, `${why} 다시 로그인`);
        is(await boot(), id, null, `${why} 다시 로그인하고 켬`);
      }
      await last.state().signOut(); await settle(); barred(last, null, `${why} 보통 로그아웃`); assert.ok(!storage.get(KEY));
      barred(await boot(), null); await clean();
    }
  },
  async '지우지 못한 채로도 직접 로그인하거나 새 링크를 쓰면 된다'() {
    for (const how of [{}, { all: true }]) for (const id of ['A', 'B']) for (const via of ['login', 'link']) {
      const app = await ready(); keep('A', true); offline = true; stuck(how);
      await app.state().signOut(); online(); barred(app, 'A');
      const why = `${JSON.stringify(how)} ${id} ${via}`, on = await boot(); barred(on, 'A', why);
      if (via === 'login') await on.login(id.toLowerCase());
      else { await on.state().startRecovery(`kickday://auth-callback#access_token=${jwt(id)}&refresh_token=r-${id}&type=recovery`); is(on, id, 'ready', why); await on.state().finishRecovery('Abcd1234!'); }
      await settle(); is(on, id, null, why); assert.equal(on.state().undeleted, null);
      is(await boot(), id, null, `${why} 다시 켬`); is(await boot(), id, null, `${why} 두 번 다시 켬`);
      await clean();
    }
  },
  async '표식도 적지 못하면 막아 두었다고 하지 않는다'() {
    keep('A'); const app = await boot();
    keep('A', true); offline = true; stuck(); const set = globalThis.__storage.setItem;
    globalThis.__storage.setItem = async () => { throw new Error('full'); };
    await app.state().signOut().finally(() => { globalThis.__storage.setItem = set; });
    barred(app, 'A', '', 'open');
    free(); online();
    await app.state().retryErase(); barred(app, null); is(await boot(), null, null);
  },
  async '화면: 경고가 실제와 같고, 다른 화면에 다녀오거나 다시 지우기에 실패해도 남는다'() {
    const get = globalThis.__storage.getItem;
    const SAFE = '막아 두었어요', RISK = '앱을 다시 켜면';
    // 표식: 적힘 | 오류 | 오류 없이 안 적힘 | 적혔는지 읽지 못함
    for (const write of ['적힘', '오류', '조용히', '못 읽음']) for (const from of ['홈', '재설정']) {
      const why = `${write} ${from}`, sure = write === '적힘';
      keep('A'); if (from === '재설정') storage.set(KEY, 'A');
      const app = await boot(); is(app, 'A', from === '재설정' ? 'ready' : null, why);
      const screen = async (name) => (await import(`../src/features/auth/screens/${name}.tsx${app.q}`))[name];
      const Login = await screen('LoginScreen'), Email = await screen('EmailLoginScreen'), Forgot = await screen('ForgotPasswordScreen');
      keep('A', true); offline = true; stuck(); const set = globalThis.__storage.setItem;
      if (write === '오류') globalThis.__storage.setItem = async () => { throw new Error('full'); };
      if (write === '조용히') globalThis.__storage.setItem = async () => {};
      if (write === '못 읽음') globalThis.__storage.getItem = async (k) => { if (k === KEY) throw new Error('disk'); return get(k); };
      await app.state().signOut(); await settle();
      let r = await render(Login);
      const says = (when) => {
        assert.deepEqual([shows(r, SAFE), shows(r, RISK)], [sure, !sure], `${why} ${when}: ${texts(r).filter((t) => /지우지/.test(t))}`);
        button(r, '다시 지우기');
      };
      const tap = (label) => act(async () => { button(r, label)(); await settle(); });
      const visit = async (label, Screen) => { // 갔다가 돌아온다 — 첫 화면은 아래에 남아 있을 때도, 새로 뜰 때도 있다
        await tap(label); assert.equal(`${navs.at(-1)[0]}Screen`, Screen.name);
        const over = await render(Screen); says(`${label} 아래`); await act(async () => { over.unmount(); r.unmount(); });
        r = await render(Login); says(`${label} 갔다 옴`);
      };
      says('처음');
      await visit('이메일로 로그인', Email);
      await tap('다시 지우기'); says('다시 지우기 실패');
      await visit('비밀번호 찾기', Forgot);
      await act(async () => app.store.setState({ notice: '다른 안내' })); says('다른 안내가 옴'); assert.ok(shows(r, '다른 안내'));
      await tap('다시 지우기'); says('또 실패');
      // 실제: 지금 저장소 그대로 앱을 다시 켠다 (끊김이 풀린 채)
      globalThis.__storage.setItem = set; globalThis.__storage.getItem = get;
      const snap = new Map(storage), keys = new Map(secure), mark = storage.get(KEY) ?? null; online();
      const cold = await boot();
      if (mark === 'signed-out') barred(cold, 'A', `${why} 실제로 막힘`); else is(cold, 'A', from === '재설정' ? 'ready' : null, `${why} 실제로 되살아남`);
      assert.equal(sure || write === '못 읽음', mark === 'signed-out', why);
      storage.clear(); for (const [k, v] of snap) storage.set(k, v); secure.clear(); for (const [k, v] of keys) secure.set(k, v);
      last = app;
      // 쓰기만 돌아옴 → 다시 지우기는 실패해도 이제는 막혔다고 말한다
      await tap('다시 지우기');
      assert.deepEqual([shows(r, SAFE), shows(r, RISK), storage.get(KEY)], [true, false, 'signed-out'], `${why} 쓰기 돌아옴`);
      // 지우기도 돌아옴 → 경고가 사라진다. 또는 다시 로그인하면 사라진다
      if (from === '홈') { free(); await tap('다시 지우기'); barred(app, null); assert.ok(!storage.get(KEY)); }
      else { await act(async () => { await app.login('a'); await settle(); }); is(app, 'A', null); }
      assert.ok(!texts(r).some((t) => /지우지 못했어요|다시 지우기/.test(t)), `${why} 풀린 뒤에도 경고가 남음`);
      await act(async () => r.unmount());
      await clean();
    }
  },
  async '표식을 읽지 못하면 로그인을 들이지 않고, 읽히면 이어 간다'() {
    const get = globalThis.__storage.getItem;
    for (const mark of [true, false]) {
      if (mark) { const app = await ready(); keep('A', true); offline = true; stuck(); await app.state().signOut(); online(); } else keep('A');
      globalThis.__storage.getItem = async (k) => { if (k === KEY) throw new Error('disk'); return get(k); };
      const app = await boot().finally(() => { globalThis.__storage.getItem = get; });
      assert.deepEqual([app.state().session, app.state().unreachable, app.homes], [null, true, []]);
      await app.state().checkSession(); await settle();
      if (mark) barred(app, 'A'); else is(app, 'A', null);
      await clean();
    }
  },
  async '화면: 잠겨서 못 연 것, 끊긴 것, 예전 저장을 지운 것·못 지운 것을 서로 다르게 말한다'() {
    const screen = async (path, app) => Object.values(await import(`../src/features/${path}.tsx${app.q}`))[0];
    const says = async (app, path, yes, no) => { const r = await render(await screen(path, app), { navigation: { navigate() {} } }); for (const t of yes) assert.ok(shows(r, t), `'${t}' 이 없음: ${texts(r)}`); for (const t of no) assert.ok(!shows(r, t), `'${t}' 이 보임`); return r; };
    const LOCKED = '로그인 정보를 열지 못했어요', SCHEDULE = '일정을 불러오지 못했어요', ERROR = 'offline/ConnectionErrorScreen', LOGIN = 'auth/screens/LoginScreen';
    keep('A'); globalThis.__secure.getItemAsync = async () => { throw new Error('locked'); };
    let app = await boot(); assert.deepEqual([app.state().session, app.state().unreachable, app.state().locked, stored()], [null, true, true, 'A']);
    let r = await says(app, ERROR, [LOCKED, '로그아웃된 것은 아니에요', '휴대폰 잠금'], [SCHEDULE]); free();
    await act(async () => { button(r, '다시 시도')(); await settle(); }); is(app, 'A', null, '풀린 뒤 다시 시도'); await act(async () => r.unmount());
    keep('A', true); offline = true; app = await boot(); assert.deepEqual([app.state().unreachable, app.state().locked], [true, false]);
    r = await says(app, ERROR, [SCHEDULE], [LOCKED, '휴대폰 잠금']); await act(async () => r.unmount()); online(); await clean();
    const plain = JSON.stringify({ ...session('A'), expires_at: now() + 3600 }), NEW = '한 번만 다시 로그인', LEFT = '예전 방식으로 저장된 로그인 정보를 이 기기에서 지우지 못했어요', RISK = '로그인된 채로 열리거나';
    storage.set(AUTH, plain); app = await boot(); assert.deepEqual([app.homes, app.state().session, storage.get(AUTH)], [[], null, 'kd1.old']);
    r = await says(app, LOGIN, [NEW], [LEFT, '다시 지우기', RISK]); await act(async () => r.unmount()); await clean();
    storage.set(AUTH, plain); stuck(); globalThis.__storage.setItem = async (k, v) => { if (k === AUTH) throw new Error('disk'); return put(k, v); };
    app = await boot(); assert.deepEqual([app.homes, app.state().session, storage.get(AUTH)], [[], null, plain]);
    r = await says(app, LOGIN, [LEFT, '앱은 이 정보로 로그인하지 않아요'], [NEW, RISK]);
    await act(async () => { button(r, '다시 지우기')(); await settle(); }); assert.ok(shows(r, LEFT), '못 지웠는데 안내가 사라짐'); assert.equal(app.state().session, null);
    free(); await act(async () => { button(r, '다시 지우기')(); await settle(); }); assert.ok(!shows(r, LEFT)); assert.ok(!storage.has(AUTH)); assert.deepEqual([app.homes, puts], [[], []]); await act(async () => r.unmount());
    await app.login('a'); await settle(); is(await boot(), 'A', null, '다시 로그인하고 켬');
  },
  async '로그아웃하는 도중에 꺼져도 다시 켜면 로그아웃돼 있다'() {
    const app = await ready(); keep('A', true); let go; hold = new Promise((ok) => { go = ok; });
    const out = app.state().signOut(); await settle();
    const cold = await boot(); barred(cold, null); assert.deepEqual([cold.homes, cold.state().notice], [[], null]);
    go(); hold = null; await out; await settle();
    barred(app, null); barred(await boot(), null);
  },
});
const clean = async () => { free(); offline = false; hold = null; puts = []; await last?.supabase.auth.signOut({ scope: 'local' }); await settle(); storage.clear(); secure.clear(); };
const only = process.argv[2] ?? '';
let bad = 0;
for (const [name, run] of Object.entries(blocks).filter(([k]) => new RegExp(only).test(k))) {
  await clean();
  await run().then(() => console.log('PASS', name), (e) => { bad++; console.log('FAIL', name, '·', e.message.replace(/\s+/g, ' ').slice(0, 220), e.stack.match(/check-auth-restore\.mjs:\d+/g)?.slice(0, 2).join(' ')); });
}
process.exit(bad ? 1 : 0);
