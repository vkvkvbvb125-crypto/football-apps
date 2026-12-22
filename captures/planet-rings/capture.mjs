// 헤드리스 연속 캡처 (창·마우스·포커스 안 건드림). 가짜 시계로 1/30초씩 넘기며 찍는다.
// node capture.mjs <playwright-core 폴더> <chrome-headless-shell> [초]  → frames/<bg>/0000.png ...
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.argv[2]);
const seconds = +(process.argv[4] ?? 7);
const here = import.meta.dirname;
const dist = path.join(here, 'home', 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const srv = await new Promise((ok) => {
  const s = http.createServer((q, r) => {
    let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
    r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok(s));
});
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.argv[3], args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const bg of ['a', 'b']) {
  const out = path.join(here, 'frames', bg);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  page.on('pageerror', (e) => console.log('ERR', bg, e.message.slice(0, 300)));
  page.on('console', (m) => m.type() === 'warning' && console.log('WARN', bg, m.text().slice(0, 200)));
  await page.route((u) => !u.href.startsWith(base), (r) => r.abort());
  await page.clock.install({ time: new Date('2026-12-22T20:20:00+09:00') });
  await page.goto(`${base}/?v=after&bg=${bg}`);
  await page.getByRole('tablist').waitFor({ timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(3000);
  // 시계를 멈춰 두고 직접 넘긴다 — 안 멈추면 캡처에 걸린 실제 시간만큼 구가 더 돈다.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
  await page.clock.runFor(1500); // 첫 GL 프레임이 그려져 정지 이미지가 빠질 때까지
  await page.screenshot(); // 버리는 한 장 — 첫 장에 GL 캔버스가 합성되기 전 정지 이미지가 찍히는 것 방지
  if (!(await page.locator('canvas').count())) throw new Error('3D 구가 안 떴음: ' + bg);
  for (let i = 0; i < seconds * 30; i++) {
    await page.clock.runFor(1000 / 30);
    await page.screenshot({ path: path.join(out, String(i).padStart(4, '0') + '.png'), clip: { x: 0, y: 0, width: 390, height: 500 } });
  }
  console.log(bg, 'done');
  await page.close();
}
srv.close();
await browser.close();
