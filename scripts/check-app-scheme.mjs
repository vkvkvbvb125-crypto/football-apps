// 앱 스킴 일치 점검 — app.json의 scheme과 코드·중계 페이지·문서가 앱으로 돌려보내는 주소의 스킴이 같은지.
// 실행: node scripts/check-app-scheme.mjs
// 2026-12-20: app.json은 futsalclub인데 중계 페이지(web/auth/naver·reset)는 kickday://auth-callback으로
// 보내서, Android에서 네이버 로그인·비밀번호 재설정 뒤 앱이 안 열렸다. 다시 갈리면 여기서 걸린다.
// web/ 중계 페이지는 이 브랜치에 없을 수 있다(feature/landing-v3) — 있으면 같이 검사한다.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scheme = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo.scheme;
assert.equal(typeof scheme, 'string', 'app.json expo.scheme은 문자열 하나여야 한다');

const files = [];
const walk = (p) => {
  if (!fs.existsSync(p)) return;
  if (fs.statSync(p).isDirectory()) {
    for (const f of fs.readdirSync(p)) if (f !== 'node_modules') walk(path.join(p, f));
  } else if (/\.(tsx?|mjs|js|html|md)$/.test(p)) files.push(p);
};
['App.tsx', 'README.md', 'src', 'supabase/functions', 'web'].forEach((p) => walk(path.join(ROOT, p)));

// 앱으로 돌아오는 경로(auth-callback·join) 앞에 붙은 스킴을 전부 모은다
const bad = [];
let authCallbackSeen = 0;
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(/\b([a-z][a-z0-9+.-]*):\/\/(auth-callback|join)\b/g)) {
    if (m[1] !== scheme) bad.push(`${path.relative(ROOT, f)}: ${m[0]}`);
    else if (m[2] === 'auth-callback') authCallbackSeen++;
  }
}
assert.deepEqual(bad, [], `app.json scheme(${scheme})과 다른 스킴으로 앱에 돌려보내는 곳:\n${bad.join('\n')}`);
assert.ok(authCallbackSeen > 0, `${scheme}://auth-callback 참조가 하나도 없다 — 검사가 아무것도 안 본 것`);

// 중계 페이지가 있으면 둘 다 반드시 앱 스킴의 auth-callback으로 넘겨야 한다
for (const page of ['web/auth/naver/index.html', 'web/auth/kakao/index.html', 'web/auth/reset/index.html']) {
  const p = path.join(ROOT, page);
  if (fs.existsSync(p)) assert.ok(fs.readFileSync(p, 'utf8').includes(`${scheme}://auth-callback`), `${page}가 ${scheme}://auth-callback으로 넘기지 않는다`);
}

console.log(`ok: scheme=${scheme}, ${files.length}개 파일, ${scheme}://auth-callback 참조 ${authCallbackSeen}곳`);
