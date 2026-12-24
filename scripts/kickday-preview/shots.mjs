// 실제 홈 화면 캡처 (라벨·비교 없음) — 헤드리스 Chromium 만 쓴다. 번들 만드는 법은 capture.mjs 머리말과 같다.
// node shots.mjs <dist> <출력 폴더> <chromium 실행 파일> <playwright-core 경로>            → 최종 4장 (412×915 @3x)
// node shots.mjs ... admin:dues:320 member:voted:360                                        → 점검용 (역할:상태:폭, 전체 캡처)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [dist, out, exe, pw, ...cases] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(path.join(pw, 'index.mjs')).href);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const server = http.createServer((req, res) => {
  let file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: exe });

async function shoot(role, state, width, height, scale, name, phone) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await page.clock.install({ time: new Date('2026-12-24T10:00:00+09:00') });
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort()); // 서버·운영 DB 에 닿지 않는다
  await page.goto(`${origin}/?role=${role}&state=${state}`);
  await page.getByText('팀 소식').first().waitFor({ timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(1500);
  await page.waitForTimeout(800);
  if (phone) await page.screenshot({ path: path.join(out, `${name}-screen.png`) });
  // 화면 높이를 내용 길이만큼 늘려 한 번에 찍는다 → 탭바는 맨 아래 한 번만 나온다
  const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).overflowY === 'auto').map((d) => d.scrollHeight - d.clientHeight)));
  await page.setViewportSize({ width, height: height + extra });
  await page.clock.runFor(500);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `${name}-full.png`) });
  // 44 미만 터치 영역·가로로 잘린 글자
  const bad = await page.evaluate(() => {
    const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth; };
    return [
      ...[...document.querySelectorAll('[role=button],[role=tab],[tabindex="0"]')].filter(seen).map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width < 43.5 || r.height < 43.5).map(([e, r]) => `touch ${Math.round(r.width)}x${Math.round(r.height)} ${e.innerText}`),
      ...[...document.querySelectorAll('[dir=auto]')].filter(seen).filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'hidden').map((e) => `cut ${e.innerText}`),
    ];
  });
  console.log(name, `${width}x${height}+${Math.round(extra)}`, bad);
  await page.close();
}
await Promise.all(cases.length
  ? cases.map((c) => { const [role, state, w] = c.split(':'); return shoot(role, state, Number(w), 756, 2, c.replaceAll(':', '-'), false); })
  : ['admin', 'member'].map((role) => shoot(role, '', 412, 915, 3, `home-${role}`, true)));
await browser.close();
server.close();
