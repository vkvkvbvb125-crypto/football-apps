// 움직임 시안 녹화·핵심 프레임·실측. node motion.mjs <playwright-core 폴더> <chrome-headless-shell.exe>
// 창을 띄우지 않는다(헤드리스). 클릭·스크롤은 헤드리스 브라우저 안의 가상 입력.
// still: 시계를 멈추고 40ms씩 넘기며 찍는다 → 핵심 프레임 PNG(2배율) + GIF 프레임. video: 실제 시간으로 녹화 → webm.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.argv[2]);
const here = import.meta.dirname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const serve = (dist) => new Promise((ok) => {
  const srv = http.createServer((q, r) => {
    let f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
    r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok(srv));
});
// 실측 함수는 capture.mjs 것을 그대로 쓴다
const src = fs.readFileSync(path.join(here, 'capture.mjs'), 'utf8');
const measure = eval('(' + src.match(/const measure = (\(\) => \{[\s\S]*?\r?\n\};)\r?\n/)[1].slice(0, -1) + ')');

const out = path.join(here, 'motion');
for (const d of ['frames', 'gif', 'video']) fs.mkdirSync(path.join(out, d), { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.argv[3] });
const T0 = new Date('2026-12-22T20:20:00+09:00');
const srv = { home: await serve(path.join(here, 'home', 'dist')), matchday: await serve(path.join(here, 'matchday', 'dist')) };
const url = (app, qs) => `http://127.0.0.1:${srv[app].address().port}/?v=rel&m=1${qs}`;
const result = {};

// 장면: (p) => { p.key(이름), p.tick(ms) }
const scenes = {
  // 1. 낙관적 반영 — 참석 버튼
  'optimistic-home': ['home', '', async (p) => {
    await p.rise(); await p.tick(700);
    await p.key('1-before');
    const b = await p.page.getByRole('radio', { name: '참석', exact: true }).first().boundingBox();
    await p.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.page.mouse.down(); await p.tick(120); await p.key('2-press');
    await p.page.mouse.up(); await p.tick(40); await p.key('3-instant');
    await p.tick(1600); await p.key('4-saved');
  }],
  // 1. 낙관적 반영 — 득점 버튼
  'optimistic-day': ['matchday', '&phase=day', async (p) => {
    await p.rise(); await p.tick(700);
    await p.page.getByText('시작', { exact: true }).click(); await p.tick(1000);
    await p.key('1-before');
    const b = await p.page.getByRole('button', { name: 'A팀 골 추가' }).boundingBox();
    await p.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.page.mouse.down(); await p.tick(120); await p.key('2-press');
    await p.page.mouse.up(); await p.tick(120); await p.key('3-instant');
    await p.tick(400); await p.key('4-after');
    // 득점자 고르기: 같은 줄이 그대로 이어져야 한다(다시 떠오르지 않음)
    const y0 = await p.page.evaluate(() => [...document.querySelectorAll('div')].find((d) => d.innerText === '득점자 미입력')?.getBoundingClientRect().top ?? null);
    await p.page.getByRole('button', { name: '박도윤', exact: true }).click(); await p.tick(40); await p.key('5-tag');
    const tr = [];
    for (let i = 0; i < 6; i++) { tr.push(await p.page.evaluate(() => { const e = [...document.querySelectorAll('div')].find((d) => /^박도윤$/.test(d.innerText) && d.closest('[style*=opacity]')); const r = [...document.querySelectorAll('div')].filter((d) => d.innerText?.startsWith('2Q')); return r.map((x) => getComputedStyle(x.parentElement).opacity + '/' + getComputedStyle(x.parentElement).transform).slice(0, 1)[0]; })); await p.tick(40); }
    result[`tag-${p.mode}`] = { y0, rowStyleAfterTag: tr };
    await p.tick(400); await p.key('6-after');
  }],
  // 2. 차례로 나타나기
  'stagger-home': ['home', '', async (p) => {
    await p.key('1-before');
    await p.rise(); await p.tick(160); await p.key('2-mid');
    await p.tick(640); await p.key('3-after');
  }],
  'stagger-day': ['matchday', '&phase=day', async (p) => {
    await p.key('1-before');
    await p.rise(); await p.tick(160); await p.key('2-mid');
    await p.tick(640); await p.key('3-after');
  }],
  // 3. 상단 고정
  'sticky-home': ['home', '', async (p) => {
    await p.rise(); await p.tick(700);
    await p.key('1-before');
    await p.scrollTo(() => p.page.evaluate(() => document.querySelector('[aria-label="다음 경기 요약"]')?.getAttribute('aria-hidden') !== 'true'));
    await p.tick(80); await p.key('2-mid');
    await p.tick(400); await p.key('3-after');
    result[`sticky-home-${p.mode}`] = await p.page.evaluate(measure);
  }],
  'sticky-day': ['matchday', '&phase=day', async (p) => {
    await p.rise(); await p.tick(700);
    await p.page.getByText('시작', { exact: true }).click();
    for (const t of ['A팀', 'B팀', 'A팀', 'A팀']) {
      await p.page.getByRole('button', { name: `${t} 골 추가` }).click(); await p.tick(200);
      await p.page.getByRole('button', { name: '건너뛰기' }).click(); await p.tick(200);
    }
    await p.tick(400);
    await p.key('1-before');
    await p.scrollTo(() => p.page.evaluate(() => document.querySelector('[aria-label="점수·타이머 요약"]')?.getAttribute('aria-hidden') !== 'true'));
    await p.tick(80); await p.key('2-mid');
    await p.tick(400); await p.key('3-after');
    result[`sticky-day-${p.mode}`] = await p.page.evaluate(measure);
  }],
};

for (const mode of ['normal', 'reduce']) {
  for (const [name, [app, qs, run]] of Object.entries(scenes)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
    for (const kind of (process.env.KINDS ?? 'still').split(',')) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: kind === 'still' ? 2 : 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
        reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference',
        ...(kind === 'video' && { recordVideo: { dir: path.join(out, 'video', 'tmp'), size: { width: 390, height: 844 } } }),
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('ERR', name, e.message.slice(0, 300)));
      await page.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.abort());
      await page.addInitScript(() => { globalThis.__hold = true; });
      await page.clock.install({ time: T0 });
      await page.goto(url(app, qs));
      await page.getByRole('tablist').last().waitFor({ timeout: 30000 });
      await page.evaluate(() => document.fonts.ready);
      const gif = [];
      const p = {
        page, mode,
        rise: () => page.evaluate(() => { globalThis.__hold = false; dispatchEvent(new Event('rise')); }),
        key: async (k) => { if (kind === 'still') await page.screenshot({ path: path.join(out, 'frames', `${name}-${mode}-${k}.png`) }); },
        tick: async (ms) => {
          if (kind === 'video') return page.waitForTimeout(ms);
          for (let t = 0; t < ms; t += 40) { await page.clock.runFor(40); gif.push(await page.screenshot({ scale: 'css' })); }
        },
        // 스크롤은 손가락처럼 조금씩 — 요약 줄이 나타날 때까지
        scrollTo: async (done) => {
          await page.mouse.move(195, 420);
          for (let i = 0; i < 40 && !(await done()); i++) { await page.mouse.wheel(0, 40); await p.tick(40); }
        },
      };
      if (kind === 'still') { await page.clock.runFor(3000); await page.clock.pauseAt(new Date(T0.getTime() + 60_000)); }
      else await page.waitForTimeout(1500);
      await run(p);
      if (kind === 'video') await page.waitForTimeout(800);
      await ctx.close();
      if (kind === 'video') fs.renameSync(await page.video().path(), path.join(out, 'video', `${name}-${mode}.webm`));
      else gif.forEach((b, i) => fs.writeFileSync(path.join(out, 'gif', `${name}-${mode}-${String(i).padStart(3, '0')}.png`), b));
      console.log(name, mode, kind, 'ok', gif.length);
    }
  }
}
fs.writeFileSync(path.join(out, 'measure.json'), JSON.stringify(result, null, 1));
for (const s of Object.values(srv)) s.close();
await browser.close();
