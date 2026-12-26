// node shoot.mjs <dist> <원본 출력 폴더> <headless chromium 실행 파일> <playwright-core 폴더> <할 일>
// 할 일: still | scroll | w360 | motionA | motionB | check390 | check360 | reduced | probe:<스크롤> — 서로 독립이라 동시에 돌려도 된다
// 창을 띄우지 않고, 소리와 타이머는 막는다. 홈 화면만 연다.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import assert from 'node:assert/strict';
const [dist, out, exe, pw, what] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(path.join(pw, 'index.mjs')).href);
const lensJs = fs.readFileSync(path.join(import.meta.dirname, 'lens.js'), 'utf8');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const p = [path.join(dist, u), path.join(dist, 'assets', u)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? (path.extname(u) ? null : path.join(dist, 'index.html'));
  if (!p) { console.log('없는 파일', u); r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
const SCROLL = 194; // 글자와 카드가 바 뒤로 지나가는 자리
const TABS = { home: '홈', settle: '정산', me: '내 정보' };

async function open({ width = 390, scroll = 0, reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = async () => { throw new Error('소리 재생 시도'); }; });
  await page.clock.install({ time: new Date('2026-12-24T10:00:00+09:00') });
  await page.route((u) => !u.href.startsWith(origin) && !u.href.startsWith('data:'), (r) => r.abort());
  await page.goto(`${origin}/?role=admin&weather&pop=60&booked`);
  await page.locator('#stage [role=tab]').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const run = async (ms) => { await page.clock.runFor(ms); await page.waitForTimeout(250); };
  await page.clock.pauseAt(new Date('2026-12-24T10:01:00+09:00')); // 이제 시간은 runFor 로만 흐른다 — 장면 간격이 고정된다
  await run(1500);
  // 무대의 탭바만 남기고 앱이 원래 그린 탭바는 숨긴다(같은 부품이라 똑같이 생겼다 — check 에서 픽셀로 비교)
  const show = (which) => page.evaluate((w) => { for (const b of document.querySelectorAll('[role=tablist]')) if (b.querySelectorAll('[role=tab]').length === 5) b.style.visibility = (b.closest('#stage') ? 'stage' : 'app') === w ? '' : 'hidden'; }, which);
  if (scroll) await page.evaluate((y) => { const d = [...document.querySelectorAll('div')].filter((e) => getComputedStyle(e).overflowY === 'auto' && e.clientHeight > 400 && e.scrollHeight > e.clientHeight + 50)[0]; d.scrollTop = y; }, scroll);
  await run(600);
  const app = scroll ? null : (await show('app'), await page.screenshot());
  await show('none');
  const back = await page.screenshot();
  await show('stage');
  await page.addScriptTag({ content: lensJs });
  await page.evaluate((u) => lens.backdrop(u), `data:image/png;base64,${back.toString('base64')}`);
  const mode = (m) => page.evaluate((k) => lens.mode(k), m);
  const tap = (k) => page.locator('#stage').getByRole('tab', { name: new RegExp('^' + TABS[k]) }).click({ force: true });
  const text = await page.evaluate(() => document.body.innerText);
  assert(!/김범준|경기 시작 ·|남은 시간/.test(text), '쓰면 안 되는 글자');
  return { page, ctx, run, mode, tap, app, show };
}
const save = (n, b) => fs.writeFileSync(path.join(out, n + '.png'), b);

const STILL = { still: ['', {}], scroll: ['scroll-', { scroll: SCROLL }], w360: ['w360-', { width: 360 }] };
if (STILL[what]) {
  {
    const [tag, o] = STILL[what];
    const s = await open(o);
    if (s.app) save(`${tag}app-bar`, s.app);
    for (const m of ['A', 'B', 'android']) {
      await s.mode(m);
      for (const k of Object.keys(TABS)) { await s.tap(k); await s.run(1600); save(`${tag}${k}-${m}`, await s.page.screenshot()); }
      await s.tap('home'); await s.run(1600);
    }
    await s.ctx.close();
  }
}
if (what.startsWith('motion')) {
  const dir = path.join(out, 'frames'); fs.mkdirSync(dir, { recursive: true });
  const s = await open({ scroll: SCROLL });
  for (const m of [what.slice(6)]) {
    await s.mode(m); let n = 0;
    for (const k of ['settle', 'me', 'home']) {
      await s.tap(k);
      for (let i = 0; i < 45; i++) { await s.page.clock.runFor(20); fs.writeFileSync(path.join(dir, `${m}-${String(n++).padStart(3, '0')}.png`), await s.page.screenshot({ clip: { x: 0, y: 424, width: 390, height: 420 } })); }
    }
  }
  await s.ctx.close();
}
if (what.startsWith('check')) {
  for (const width of [Number(what.slice(5))]) {
    const s = await open({ width }); await s.mode('B');
    const step = async (k, ms) => { await s.tap(k); let min = 1e9, max = -1e9, rest = 0, over = 0; for (let t = 0; t < ms; t += 16) { await s.page.clock.runFor(16); const q = await s.page.evaluate(() => lens.state()); min = Math.min(min, q.left); max = Math.max(max, q.right); if (Math.abs(q.x - q.to) > 0.7 || Math.abs(q.s) > 0.012) rest = t + 16; over = Math.max(over, Math.abs(q.s)); } return { k, left: +min.toFixed(1), right: +max.toFixed(1), rest, stretch: +over.toFixed(3) }; };
    for (const k of ['settle', 'me', 'home']) { const r = await step(k, 1200); console.log(width, JSON.stringify(r)); assert(r.left >= 0 && r.right <= width, '화면 밖으로 나감'); }
    // 빠르게 연달아: 자리가 한 장면에 튀지 않는다
    let prev = (await s.page.evaluate(() => lens.state())).x, jump = 0;
    for (const k of ['me', 'home', 'settle', 'home', 'me', 'settle']) { await s.tap(k); for (let i = 0; i < 6; i++) { await s.page.clock.runFor(16); const q = await s.page.evaluate(() => lens.state()); jump = Math.max(jump, Math.abs(q.x - prev)); prev = q.x; assert(q.left >= 0 && q.right <= width); } }
    console.log(width, '연타 때 한 장면(16ms) 최대 이동', jump.toFixed(1)); assert(jump < 45);
    const boxes = await s.page.locator('#stage [role=tab]').evaluateAll((a) => a.map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }));
    console.log(width, '터치 칸', JSON.stringify(boxes), JSON.stringify(await s.page.evaluate(() => lens.size))); assert(boxes.every(([w, h]) => w >= 44 && h >= 44));
    await s.ctx.close();
  }
}
if (what === 'reduced') {
  const r = await open({ reduced: true }); await r.mode('B'); await r.tap('settle'); await r.page.clock.runFor(34);
  const q = await r.page.evaluate(() => lens.state()); assert(q.x === q.to && q.s === 0, '동작 줄이기인데 움직임'); console.log('동작 줄이기: 바로 놓임'); await r.ctx.close();
}
if (what.startsWith('probe')) { // 고르는 용도: 이 스크롤에서 렌즈 뒤로 무엇이 지나가나
  const s = await open({ scroll: Number(what.slice(6)) }); await s.mode('B');
  for (const k of Object.keys(TABS)) { await s.tap(k); await s.run(1600); save(`probe-${what.slice(6)}-${k}`, await s.page.screenshot()); }
}
await browser.close(); server.close();
