// 자동 로그인: 앱을 껐다 켜도 로그인이 이어지고, 서버가 거절할 때만 까닭과 함께 로그인 화면으로 가는지 — node scripts/check-auth-relaunch.mjs
// 켤 때마다 새 프로세스다. 기기 저장소는 파일 하나, 서버(fetch)와 간편 로그인 창만 가짜이고 supabase-js·lib·authStore 는 진짜. 화면은 보지 않는다(상태만).
import './no-match-load.mjs';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newKey, seal, SERVICE, unseal } from './sealed.mjs';
import '@supabase/supabase-js'; // 틀의 가짜가 걸리기 전에 진짜를 불러 둔다

const AUTH = 'sb-server-auth-token', PW = 'Sample-pw-7391!';
const [step, file, arg] = process.argv.slice(2);

if (step && file) await launch(); else await main();

/** 앱을 한 번 켠다. 마지막 줄에 상태를 JSON 으로 적고 끝난다 */
async function launch() {
  const { flush, real, secure, storage } = await import('./screen-harness.mjs');
  real.auth = real.supabase = true;
  Object.assign(process.env, { EXPO_PUBLIC_SUPABASE_URL: 'http://server', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k', EXPO_PUBLIC_KAKAO_REST_API_KEY: 'k', EXPO_PUBLIC_NAVER_CLIENT_ID: 'k' });
  const said = []; for (const k of ['log', 'warn', 'error']) console[k] = (...a) => said.push(a.join(' '));
  for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) storage.set(k, v);
  for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(`${file}.keys`, 'utf8')))) secure.set(k, v);
  const save = () => { fs.writeFileSync(file, JSON.stringify(Object.fromEntries(storage))); fs.writeFileSync(`${file}.keys`, JSON.stringify(Object.fromEntries(secure))); };
  for (const k of ['setItem', 'removeItem']) { const was = globalThis.__storage[k]; globalThis.__storage[k] = async (...a) => { await was(...a); save(); }; }
  for (const k of ['setItemAsync', 'deleteItemAsync']) { const was = globalThis.__secure[k]; globalThis.__secure[k] = async (...a) => { await was(...a); save(); }; }
  const later = globalThis.setTimeout; // SDK 의 재시도 간격과 제한 시간을 줄인다
  globalThis.setTimeout = (fn, ms, ...a) => later(fn, ms >= 15_000 ? 300 : Math.min(ms ?? 0, 1), ...a);

  // 아무도 잡지 않은 거부가 하나라도 있으면 Node 가 이 프로세스를 오류로 끝내고 그 줄은 FAIL 이 된다 — 여기서 걸러 내지 않는다
  let mode = arg, refreshes = 0, calls = 0;
  const { getItemAsync } = globalThis.__secure; globalThis.__secure.getItemAsync = async (...a) => { if (mode === 'locked') throw new Error('locked'); return getItemAsync(...a); }; // 보안 저장소가 잠깐 답하지 않는다
  for (const k of ['setItem', 'removeItem']) { const was = globalThis.__storage[k]; globalThis.__storage[k] = async (...a) => { if (mode === 'jam' && a[0] === AUTH) throw new Error('disk'); return was(...a); }; } // 로그인 자리를 지우지도 덮지도 못한다
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const session = () => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp })}.c2ln`, refresh_token: `r${Date.now()}${Math.random()}`, expires_in: 3600, expires_at: exp, token_type: 'bearer', user: { id: 'u1' } }; };
  const refused = (status, body) => Response.json(body, { status });
  const answers = {
    '503': () => refused(503, {}), '429': () => refused(429, { code: 'over_request_rate_limit' }), '409': () => refused(409, { code: 'conflict' }), '401-no-code': () => refused(401, { message: 'Invalid API key' }),
    page: () => new Response('<html>'), page403: () => new Response('<html>', { status: 403 }), portal: () => Response.json({ login: true }), hang: () => new Promise(() => {}),
    // 중간에서 붙인 코드, 인증 서버의 코드지만 갱신 판정이 아닌 것
    code403: () => refused(403, { code: 'blocked', message: 'Forbidden' }), code400: () => refused(400, { error_code: 'waf_rule_12' }), grant400: () => refused(400, { error: 'invalid_grant' }), form400: () => refused(400, { code: 'validation_failed', message: 'bad body' }), code418: () => refused(418, { code: 'refresh_token_not_found' }),
    // 새 토큰처럼 보이지만 모자란 200 — 하나씩 빠진 것
    only: () => Response.json({ access_token: session().access_token }), ...Object.fromEntries([['refresh_token', undefined], ['refresh_token', 7], ['expires_in', undefined], ['expires_in', 0], ['user', undefined], ['user', {}], ['access_token', 'abc'], ['access_token', { a: 1 }]].map(([k, v], i) => [`half${i}`, () => Response.json({ ...session(), [k]: v })])),
    // 인증 서버의 판정 (supabase/auth internal/tokens/service.go, 응답 모양은 API 판마다 둘)
    ...Object.fromEntries(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_banned'].flatMap((c) => [[c, () => refused(400, { code: c, message: 'Invalid Refresh Token: x' })], [`${c}-old`, () => refused(400, { code: 400, error_code: c, msg: 'Invalid Refresh Token: x' })]])),
    foreign: () => refused(400, { code: 'validation_failed', message: 'Invalid Refresh Token: Not Issued By This Server' }), older: () => refused(400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token: Refresh Token Not Found' }),
  };
  globalThis.fetch = async (url) => {
    calls++;
    if (mode === 'offline') throw new TypeError('Network request failed');
    if (/grant_type=refresh_token/.test(url)) { refreshes++; return answers[mode]?.() ?? Response.json(session()); }
    if (/logout/.test(url)) return new Response(null, { status: 204 });
    if (/functions/.test(url)) return Response.json({ token_hash: 'h' });
    return Response.json(/\/user\b/.test(url) ? session().user : session());
  };
  globalThis.__browser = { open: async (url) => { const q = new URL(url).searchParams, s = session(); return { type: 'success', url: q.get('provider') ? `kickday://auth-callback#access_token=${s.access_token}&refresh_token=${s.refresh_token}` : `kickday://auth-callback?code=c&state=${q.get('state')}` }; } };

  const { useAuthStore } = await import('../src/features/auth/stores/authStore.ts');
  const shown = new Set(); // 화면이 볼 수 있던 상태: 확인 중이 아닌데 로그인이 없고 끊긴 것도 아니면 로그인 화면이다
  const see = (s) => shown.add(!s.initialized ? 'wait' : s.session ? 'home' : s.unreachable ? 'offline' : 'login');
  see(useAuthStore.getState()); useAuthStore.subscribe(see);
  const until = async (ok) => { for (let i = 0; i < 400 && !ok(useAuthStore.getState()); i++) { await flush(); await new Promise((r) => later(r, 5)); } };
  await until((s) => s.initialized);
  const first = [...shown];
  if (step === 'login') { const a = await import('../src/features/auth/services/authService.ts'); await (arg === 'email' ? a.signInWithPassword('a@b.co', PW) : a.signInWithSocial(arg)); }
  if (step === 'logout') await useAuthStore.getState().signOut();
  if (step === 'retry') { mode = 'ok'; await useAuthStore.getState().checkSession(); }
  if (step === 'erase') await useAuthStore.getState().retryErase();
  if (step === 'traces') { // 로그아웃·계정 전환 때 sessionCleanup 이 부르는 것들
    const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts'); const { forgetTours } = await import('../src/features/tour/tourStore.ts');
    if (arg === 'stuck') globalThis.__storage.removeItem = async () => { throw new Error('disk'); };
    useTeamStore.getState().reset(); await forgetTours();
  }
  await flush();
  const s = useAuthStore.getState();
  save();
  process.stdout.write(`\n${JSON.stringify({ shown: first, user: s.session?.user.id ?? null, unreachable: s.unreachable, notice: s.notice, undeleted: s.undeleted, locked: s.unreachable && s.locked, refreshes, calls, leaked: said.join().includes(PW) })}`, () => process.exit(0));
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kd-relaunch-'));
  const phone = (name) => {
    const disk = path.join(dir, `${name}.json`); fs.writeFileSync(disk, '{}'); fs.writeFileSync(`${disk}.keys`, '{}');
    const read = () => JSON.parse(fs.readFileSync(disk, 'utf8')), write = (o) => fs.writeFileSync(disk, JSON.stringify(o));
    const keys = () => JSON.parse(fs.readFileSync(`${disk}.keys`, 'utf8')), session = () => JSON.parse(unseal(AUTH, read()[AUTH], keys()[SERVICE + AUTH]) ?? 'null');
    return {
      read, write, keys, session, token: () => session()?.refresh_token ?? null,
      expire: () => write({ ...read(), [AUTH]: seal(AUTH, JSON.stringify({ ...session(), expires_at: 1 }), keys()[SERVICE + AUTH]) }),
      run: (step, arg = 'ok') => new Promise((ok, no) => execFile(process.execPath, [fileURLToPath(import.meta.url), step, disk, arg], { timeout: 60_000 }, (e, out, err) => (e ? no(new Error(`${step} ${arg}: ${err || e.message}`.slice(0, 400))) : ok(JSON.parse(out.trim().split('\n').at(-1)))))),
    };
  };
  const stays = (r, why) => { assert.equal(r.user, 'u1', why); assert.ok(!r.shown.includes('login'), `${why}: 로그인 화면 상태를 거침`); };
  const jobs = {};
  for (const by of ['email', 'kakao', 'naver', 'google']) jobs[`${by}: 로그인 → 끔 → 홈, 만료돼도 갱신해 홈, 로그아웃 → 끔 → 로그인 화면`] = async () => {
    const p = phone(by); const a = await p.run('login', by);
    assert.equal(a.user, 'u1'); assert.ok(!a.leaked && !JSON.stringify(p.read()).includes(PW), '비밀번호가 남음');
    const plain = () => { const all = JSON.stringify(p.read()); return [p.token(), p.session().access_token, 'refresh_token', p.keys()[SERVICE + AUTH]].filter((t) => all.includes(t)); };
    assert.ok(p.token()); assert.deepEqual(plain(), [], '토큰이나 열쇠가 글 그대로 남음');
    let r = await p.run('open'); stays(r, '다시 켬'); assert.equal(r.refreshes, 0);
    p.expire(); const was = p.token(); r = await p.run('open'); stays(r, '만료 뒤 다시 켬'); assert.equal(r.refreshes, 1); assert.notEqual(p.token(), was, '새 토큰을 저장하지 않음'); assert.deepEqual(plain(), []);
    r = await p.run('logout'); assert.deepEqual([r.user, r.notice, p.read()[AUTH], p.read()['kickday.recovery']], [null, null, undefined, undefined]); assert.deepEqual(p.keys(), {}, '열쇠가 남음');
    r = await p.run('open'); assert.deepEqual([r.user, r.unreachable, r.notice], [null, false, null]); assert.ok(!r.shown.includes('home'));
  };
  for (const how of [...['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_banned'].flatMap((c) => [c, `${c}-old`]), 'foreign', 'older']) jobs[`서버가 거절(${how}) → 지우고 까닭을 말한다`] = async () => {
    const p = phone(how); await p.run('login', 'email'); p.expire();
    const r = await p.run('open', how); assert.deepEqual([r.user, r.unreachable, p.token()], [null, false, null]); assert.match(r.notice ?? '', /로그인이 만료됐어요/);
  };
  const OLD = /더 안전하게 저장하도록 바뀌었어요. 한 번만 다시 로그인/;
  for (const by of ['email', 'kakao', 'naver', 'google']) jobs[`${by}: 예전 버전이 글 그대로 적어 둔 로그인 → 쓰지도 보내지도 않고 지운 뒤 까닭을 말하고, 다시 로그인하면 이어진다`] = async () => {
    for (const expired of [false, true]) for (const jam of [false, true]) {
      const n = `plain-${by}${expired}${jam}`, p = phone(n); await p.run('login', by); const s = { ...p.session(), ...(expired && { expires_at: 1 }) }, raw = JSON.stringify(s);
      p.write({ [AUTH]: raw }); fs.writeFileSync(path.join(dir, `${n}.json.keys`), '{}');
      if (jam) for (const step of ['open', 'open', 'retry', 'erase']) { // 지울 수 없는 채 거듭 켜고, 다시 확인하고, 다시 지운다
        const r = await p.run(step, 'jam'); assert.deepEqual([r.user, r.unreachable, r.undeleted, r.notice, r.calls, p.read()[AUTH] === raw], [null, false, step === 'retry' ? null : 'old', step === 'retry' ? r.notice : null, 0, step !== 'retry'], step);
        if (step === 'retry') { assert.match(r.notice, OLD); p.write({ [AUTH]: raw }); } // retry 는 저장소가 돌아온 뒤다
      }
      if (jam && expired) { const r = await p.run('erase', 'ok'); assert.deepEqual([r.user, r.undeleted, r.calls], [null, null, 0]); } // 저장소가 돌아오면 지워진다
      else for (let i = 0; i < 2; i++) { const r = await p.run('open'); assert.deepEqual([r.user, r.unreachable, r.undeleted, r.calls], [null, false, null, 0]); if (jam) assert.equal(r.notice, null); /* 이미 듣고 다시 지우기를 눌렀다 */ else assert.match(r.notice ?? '', OLD); assert.ok(!r.shown.includes('home')); }
      assert.ok(!JSON.stringify(p.read()).includes(s.refresh_token), '글 그대로인 토큰이 남음');
      if (!jam) { await p.run('login', by); stays(await p.run('open'), '다시 로그인하고 켬'); p.expire(); const r = await p.run('open'); stays(r, '갱신'); assert.equal(r.refreshes, 1); assert.match(p.read()[AUTH], /^kd1:/); }
    }
  };
  jobs['로그아웃 때 본문은 못 지우고 열쇠만 지움 → 다시 켜면 까닭 없는 로그인 화면, 돌아오면 마저 지운다'] = async () => {
    const p = phone('keyonly'); await p.run('login', 'email'); const body = p.read()[AUTH];
    let r = await p.run('logout', 'jam'); assert.deepEqual([r.user, r.undeleted, r.notice, p.read()[AUTH], p.token()], [null, null, null, body, null]);
    for (const how of ['jam', 'jam', 'ok']) { r = await p.run('open', how); assert.deepEqual([r.user, r.unreachable, r.undeleted, r.notice, r.calls], [null, false, null, null, 0], how); }
    assert.equal(p.read()[AUTH], undefined); await p.run('login', 'google'); stays(await p.run('open'), '다시 로그인하고 켬');
  };
  for (const how of ['없어짐', '바뀜']) jobs[`열쇠가 ${how} → 까닭을 말하고 로그인 화면, 다시 로그인하면 이어진다`] = async () => {
    const p = phone(how); await p.run('login', 'email'); fs.writeFileSync(path.join(dir, `${how}.json.keys`), how === '바뀜' ? JSON.stringify({ [SERVICE + AUTH]: newKey() }) : '{}');
    const r = await p.run('open'); assert.deepEqual([r.user, r.unreachable], [null, false]); assert.match(r.notice ?? '', /저장된 로그인을 열 수 없어요/);
    await p.run('login', 'kakao'); stays(await p.run('open'), '다시 로그인하고 켬');
  };
  for (const how of ['locked', 'offline', '503', '429', '409', '401-no-code', 'page', 'page403', 'portal', 'hang', 'code403', 'code400', 'grant400', 'form400', 'code418', 'only', ...Array.from({ length: 8 }, (_, i) => `half${i}`)]) jobs[`잠깐의 장애(${how}) → 로그인을 지우지 않고, 돌아온 뒤 다시 시도하면 바로 홈`] = async () => {
    const p = phone(how); await p.run('login', 'email'); p.expire(); const was = p.token();
    const kept = p.read()[AUTH]; let r = await p.run('open', how); assert.deepEqual([r.user, r.unreachable, r.locked, r.notice, p.token()], [null, true, how === 'locked', null, was]); assert.equal(p.read()[AUTH], kept, '세션이 바뀜'); assert.ok(!r.shown.includes('login'));
    r = await p.run('retry', how); assert.equal(r.user, 'u1', '다시 시도가 먹지 않음'); assert.equal(r.unreachable, false);
  };
  jobs['로그아웃하면 마지막 팀과 홈 안내 기록도 지우고, 올리지 못한 경기 기록과 기기 설정은 둔다'] = async () => {
    const p = phone('traces'), keep = { 'matchday:local:u1:t:m': '{}', 'futsalclub:onboarding_seen': 'true' };
    const all = { ...keep, 'kickday.team': 't', 'kickday.tour.u1': '[]' };
    p.write(all); await p.run('traces', 'stuck'); assert.deepEqual(p.read(), all, '지우기 실패'); await p.run('traces'); assert.deepEqual(p.read(), keep);
  };
  let bad = 0; const q = Object.entries(jobs);
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = q.shift());) await j[1]().then(() => console.log('PASS', j[0]), (e) => { bad++; console.log('FAIL', j[0], '·', e.message.replace(/\s+/g, ' ').slice(0, 260)); }); }));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
}
