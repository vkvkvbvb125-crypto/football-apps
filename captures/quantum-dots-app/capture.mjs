// node capture.mjs <playwright-core 폴더> <chrome-headless-shell> <dist> <out> [초]
// 헤드리스 연속 캡처 (창·마우스·포커스 안 건드림). 가짜 시계로 1/30초씩 넘기며 홈 전체 화면을 찍는다.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const [pw, exe, dist, out, sec] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(pw);
const seconds = +(sec ?? 7);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf', '.css': 'text/css' };
const srv = await new Promise((ok) => {
  const s = http.createServer((q, r) => {
    let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
    r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok(s));
});
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
page.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 300)));
page.on('console', (m) => ['warning', 'error'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 200)));
await page.route((u) => !u.href.startsWith(base), (r) => r.abort());
await page.clock.install({ time: new Date('2026-12-22T20:20:00+09:00') });
await page.goto(`${base}/?tab=home&phase=pre`);
await page.getByRole('tablist').waitFor({ timeout: 30000 });
await page.getByText('다음 경기').first().waitFor({ timeout: 30000 });
await page.evaluate(() => document.fonts.ready);
await page.clock.runFor(3000);
await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
await page.clock.runFor(1500);
await page.screenshot();
const canvases = await page.locator('canvas').count();
console.log('canvases', canvases);
if (canvases < 2) throw new Error('GL 점 공 2개(홈·탭바)가 안 떴음');
for (let i = 0; i < seconds * 30; i++) {
  await page.clock.runFor(1000 / 30);
  await page.screenshot({ path: path.join(out, String(i).padStart(4, '0') + '.png') });
}
// 동작 줄이기 정지 그림도 한 장
const still = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' });
await still.route((u) => !u.href.startsWith(base), (r) => r.abort());
await still.clock.install({ time: new Date('2026-12-22T20:20:00+09:00') });
await still.goto(`${base}/?tab=home&phase=pre`);
await still.getByText('다음 경기').first().waitFor({ timeout: 30000 });
await still.evaluate(() => document.fonts.ready);
await still.clock.runFor(3000);
console.log('still canvases', await still.locator('canvas').count());
await still.screenshot({ path: path.join(out, 'reduced-motion.png') });
srv.close();
await browser.close();
console.log('done');
