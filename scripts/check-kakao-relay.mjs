// 카카오 로그인 중계 페이지(web/auth/kakao/index.html) 점검.
// 실행: node scripts/check-kakao-relay.mjs
// 2026-12-20: 카카오가 kickday:// 로 직접 돌아오게 해서 콘솔 등록이 안 되거나 Android에서 앱 복귀가 안 됐다.
// 이제 https 중계 페이지를 거친다. 페이지의 인라인 스크립트를 가짜 window로 돌려서
// ① 허용된 값만 ② kickday://auth-callback 한 곳으로만 넘기는지 보고, ③ 앱의 signInWithKakao를
// 실제로 돌려 중계 주소 사용·state 검증·취소 시 토큰 교환 안 함을 본다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'web/auth/kakao/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const scheme = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo.scheme;

function run(search) {
  const replaced = [];
  const timers = [];
  const msg = { textContent: '', children: [], appendChild(c) { this.children.push(c); } };
  vm.runInNewContext(script, {
    URLSearchParams,
    window: { location: { search, replace: (u) => replaced.push(u) } },
    document: { getElementById: () => msg, createElement: () => ({}) },
    setTimeout: (fn) => timers.push(fn),
  });
  timers.forEach((fn) => fn());
  return { replaced, msg };
}

const BASE = `${scheme}://auth-callback?`;

// 정상: code·state를 그대로 넘긴다
assert.deepEqual(run('?code=abc&state=xyz').replaced, [`${BASE}code=abc&state=xyz`]);

// 허용 목록 밖의 값은 버린다 — 리다이렉트 주소를 끼워 넣어도 목적지는 그대로다
{
  const { replaced, msg } = run('?code=abc&state=xyz&redirect_uri=https%3A%2F%2Fevil.example&next=//evil');
  assert.deepEqual(replaced, [`${BASE}code=abc&state=xyz`]);
  assert.equal(msg.children[0].href, `${BASE}code=abc&state=xyz`, '다시 시도 링크도 같은 곳이어야 한다');
}

// 취소·오류도 앱에 넘긴다(앱이 access_denied를 취소로 처리한다)
assert.deepEqual(run('?error=access_denied&error_description=User%20denied&state=s1').replaced, [
  `${BASE}state=s1&error=access_denied&error_description=User+denied`,
]);

// 특수문자는 다시 인코딩된다 — &·# 로 파라미터를 끼워 넣을 수 없다
assert.deepEqual(run('?code=a%26state%3Devil%23x&state=s').replaced, [`${BASE}code=a%26state%3Devil%23x&state=s`]);

// code도 error도 없으면 앱을 열지 않는다
for (const q of ['', '?', '?state=only', '?foo=bar']) {
  const { replaced, msg } = run(q);
  assert.deepEqual(replaced, [], `${JSON.stringify(q)}에서 앱을 열면 안 된다`);
  assert.match(msg.textContent, /다시 시도해 주세요/);
}

// ── 앱 쪽: authService.ts를 실제로 돌려서 본다(정규식 대신) ──
// typescript로 CJS로 바꾸고 expo·supabase는 가짜로 끼운다. 키는 가짜 값이다.
const require = createRequire(import.meta.url);
const ts = require('typescript');
const svcSrc = fs.readFileSync(path.join(ROOT, 'src/features/auth/services/authService.ts'), 'utf8');
const svcJs = ts.transpileModule(svcSrc, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const { getQueryParams } = await import(pathToFileURL(path.join(ROOT, 'node_modules/expo-auth-session/build/QueryParams.js')).href);
const RELAY = 'https://kickday.app/auth/kakao';

function loadSvc(browserResult) {
  const calls = { open: [], invoke: [], verify: [] };
  const fake = {
    'react-native': { Platform: { OS: 'android' } },
    'expo-web-browser': {
      maybeCompleteAuthSession() {},
      async openAuthSessionAsync(url, ret) { calls.open.push({ url, ret }); return browserResult(new URL(url).searchParams.get('state')); },
    },
    'expo-linking': { createURL: (p) => `${scheme}://${p}` },
    'expo-auth-session/build/QueryParams': { getQueryParams },
    'expo-crypto': { getRandomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)) },
    '../../../lib/supabase': {
      supabase: {
        functions: { async invoke(name, opts) { calls.invoke.push({ name, opts }); return { data: { token_hash: 'th' }, error: null }; } },
        auth: { async verifyOtp(o) { calls.verify.push(o); return { data: { session: 'SESSION' }, error: null }; } },
      },
    },
    '../../../lib/handoff': { askingLogin: (_, job) => job() },
    '../../../lib/online': { passwordFor: {} },
    '../authErrors': { OFFLINE: '', LINK_EXPIRED: '', isOffline: () => false, authError: (e) => e },
    '../authRedirects': { EMAIL_CONFIRM_REDIRECT: '', PASSWORD_RESET_REDIRECT: '', signUpMetadata: () => ({}) },
  };
  const module = { exports: {} };
  vm.runInNewContext(svcJs, {
    module, exports: module.exports, URL, URLSearchParams, Error, Array, Promise,
    setTimeout: () => 0, console: { warn() {} }, fetch: async () => ({ json: async () => ({}) }),
    process: { env: { EXPO_PUBLIC_KAKAO_REST_API_KEY: 'fake-key' } },
    require: (id) => { if (!(id in fake)) throw new Error(`stub 없음: ${id}`); return fake[id]; },
  });
  return { svc: module.exports, calls };
}
const back = (q) => ({ type: 'success', url: `${scheme}://auth-callback?${q}` });

// 정상: 인가·토큰 교환 모두 중계 주소, state는 32자리 hex(암호학적 난수 16바이트)
{
  const { svc, calls } = loadSvc((st) => back(`code=c1&state=${st}`));
  assert.equal(await svc.signInWithSocial('kakao'), true);
  const u = new URL(calls.open[0].url);
  assert.equal(u.searchParams.get('redirect_uri'), RELAY, '인가 요청이 중계 주소를 써야 한다');
  assert.equal(calls.open[0].ret, `${scheme}://auth-callback`);
  assert.match(u.searchParams.get('state'), /^[0-9a-f]{32}$/);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.invoke)), [{ name: 'kakao-login', opts: { body: { code: 'c1', state: u.searchParams.get('state'), redirect_uri: RELAY } } }], '토큰 교환도 같은 중계 주소');
  // 매번 다른 state
  const again = loadSvc((st) => back(`code=c1&state=${st}`));
  await again.svc.signInWithSocial('kakao');
  assert.notEqual(new URL(again.calls.open[0].url).searchParams.get('state'), u.searchParams.get('state'));
}

// state 누락·불일치: 거부하고 토큰 교환을 부르지 않는다
for (const q of ['code=c1', 'code=c1&state=', 'code=c1&state=wrong', '']) {
  const { svc, calls } = loadSvc(() => back(q));
  await assert.rejects(svc.signInWithSocial('kakao'), /카카오로 로그인하지 못했어요/, q);
  assert.equal(calls.invoke.length, 0, `${q}: kakao-login을 부르면 안 된다`);
}

// state 는 맞는데 code 가 없음: 취소가 아니라 실패다
{
  const { svc, calls } = loadSvc((st) => back(`state=${st}`));
  await assert.rejects(svc.signInWithSocial('kakao'), /카카오로 로그인하지 못했어요/);
  assert.equal(calls.invoke.length, 0);
}

// 동의 화면에서 취소(access_denied): 취소로 끝나고(null) 토큰 교환을 부르지 않는다
{
  const { svc, calls } = loadSvc((st) => back(`error=access_denied&error_description=User+denied&state=${st}`));
  assert.equal(await svc.signInWithSocial('kakao'), false);
  assert.equal(calls.invoke.length, 0, 'access_denied에서 kakao-login을 부르면 안 된다');
}
// 그 밖의 오류는 오류로 올린다(역시 교환 없음)
{
  const { svc, calls } = loadSvc((st) => back(`error=server_error&error_description=boom&state=${st}`));
  await assert.rejects(svc.signInWithSocial('kakao'), /카카오로 로그인하지 못했어요/);
  assert.equal(calls.invoke.length, 0);
}
// 브라우저를 닫음: null, 교환 없음
{
  const { svc, calls } = loadSvc(() => ({ type: 'cancel' }));
  assert.equal(await svc.signInWithSocial('kakao'), false);
  assert.equal(calls.invoke.length, 0);
}

console.log('ok: kakao relay');
