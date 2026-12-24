// kickday.app 정적 페이지 점검. 실행: node scripts/check-web-pages.mjs  (네트워크에 닿지 않는다)
// 첫 화면은 게시된 판의 동작을 그대로 지키고, 방침·삭제 안내는 생성기 결과와 같아야 한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { render } from './build-web-terms.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// ── 첫 화면: 배포되는 스크립트를 가짜 document로 돌린다 ──
const script = read('web/index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
function open(url, userAgent = 'Android') {
  const { pathname, search } = new URL(url, 'https://kickday.app');
  const els = {};
  vm.runInNewContext(script, { location: { pathname, search }, navigator: { userAgent }, document: { getElementById: (id) => (els[id] ??= {}) } });
  return els;
}
for (const [url, href] of [
  ['/', 'kickday://'],
  ['/s/abc?x=1&y=2', 'kickday://s/abc?x=1&y=2'],
  ['/invite/ABC', 'kickday://invite/ABC'],
  ['/join?code=ABC', 'kickday://join?code=ABC'],
]) assert.equal(open(url).open.href, href);
assert.equal(open('/s/abc').title.textContent, '정산 내역을 확인하세요');
assert.equal(open('/invite/ABC').title, undefined, '정산 링크에서만 문구가 바뀐다');
assert.equal(open('/').store.href, 'https://play.google.com/store/apps/details?id=com.kickday.app');
assert.match(open('/', 'iPhone').store.href, /^https:\/\/apps\.apple\.com\/app\//);

// ── 방침·삭제 안내: 손으로 고치면 다음 생성 때 사라진다 ──
// 약관(tos·terms)은 보지 않는다 — 앱 terms.ts는 새 약관이고 web/은 아직 게시된 옛 약관이다.
const made = render();
for (const p of ['web/privacy/index.html', 'web/account-deletion/index.html']) assert.equal(read(p), made[p], `${p}가 생성 결과와 다르다`);

// ── 배포 설정 ──
assert.match(read('web/_redirects'), /^\/delete-account\/ \/account-deletion\/ 302$/m);
assert.match(read('web/.assetsignore'), /^app-ads\.txt$/m, 'app-ads.txt는 광고 결정 전까지 공개하지 않는다');
console.log('ok: 웹 페이지');
