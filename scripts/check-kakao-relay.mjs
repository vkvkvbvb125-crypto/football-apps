// 카카오 로그인 중계 페이지(web/auth/kakao/index.html) 점검.
// 실행: node scripts/check-kakao-relay.mjs
// 2026-12-20: 카카오가 kickday:// 로 직접 돌아오게 해서 콘솔 등록이 안 되거나 Android에서 앱 복귀가 안 됐다.
// 이제 https 중계 페이지를 거친다. 페이지의 인라인 스크립트를 가짜 window로 돌려서
// ① 허용된 값만 ② kickday://auth-callback 한 곳으로만 넘기는지, ③ 앱이 그 주소를 쓰는지 본다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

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

// 앱이 카카오에 넘기는 redirect_uri가 이 페이지 주소이고, 같은 값으로 토큰을 교환해야 한다
const svc = fs.readFileSync(path.join(ROOT, 'src/features/auth/services/authService.ts'), 'utf8');
assert.match(svc, /const kakaoRedirectUri = Platform\.OS === 'web' \? redirectTo : 'https:\/\/kickday\.app\/auth\/kakao';/);
const kakaoFn = svc.slice(svc.indexOf('export async function signInWithKakao'), svc.indexOf('export async function signInWithNaver'));
assert.match(kakaoFn, /redirect_uri=\$\{encodeURIComponent\(kakaoRedirectUri\)\}/, '인가 요청이 중계 주소를 써야 한다');
assert.match(kakaoFn, /redirect_uri: kakaoRedirectUri/, '토큰 교환도 같은 중계 주소를 써야 한다');
assert.match(kakaoFn, /params\.state !== state/, '돌아온 state를 검증해야 한다');

console.log('ok: kakao relay');
