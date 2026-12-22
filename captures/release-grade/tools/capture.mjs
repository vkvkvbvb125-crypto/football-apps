// 헤드리스 전후 캡처 + 실측. node capture.mjs <playwright-core 폴더> <chrome-headless-shell.exe>  → raw/*.png, raw/measure.json
// 전 = ?v=rich (풍성한 배치 시안), 후 = ?v=rel (출시 수준 시안). 글자 바탕은 contrast.py 가 스크린샷 픽셀로 다시 잰다. 창을 띄우지 않는다 (클릭은 헤드리스 안의 가상 입력).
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
const out = path.join(here, 'raw');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.argv[3] });
const shoot = async (page, file) => {
  let prev = null;
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 700));
    const cur = await page.screenshot();
    if (prev?.equals(cur)) return fs.writeFileSync(file, cur);
    prev = cur;
  }
  throw new Error('화면이 안정되지 않음: ' + file);
};

// 화면 안에서 재는 것: 누르는 곳 크기, 글자색/바탕 대비, 글자 크기, 간격 값
const measure = () => {
  // green 시안은 그라데이션을 걷어 바탕이 #050D0B 단색이다
  const BASE = [5, 13, 11]; // 화면 배경 그라데이션의 가장 밝은 끝 #0B2119. 바탕색 #050D0B 도 이 값으로 바꿔 잰다 — 밝은 글자에 가장 불리한 쪽
  const nav = [...document.querySelectorAll('[role=tablist]')].pop();
  const rgba = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
  const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }); };
  const bgOf = (e) => {
    const chain = []; let grad = false;
    for (let x = e; x; x = x.parentElement) { const cs = getComputedStyle(x); const c = rgba(cs.backgroundColor); chain.push(c.join() === '5,13,11,1' ? [...BASE, 1] : c); if (cs.backgroundImage !== 'none' && x !== document.body) grad = true; }
    return { bg: chain.reverse().reduce((under, top) => over(top, under), BASE), grad };
  };
  const label = (e) => (e.getAttribute('aria-label') || e.innerText || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 24);
  const touch = [...document.querySelectorAll('button,[role=button],[role=tab],[role=radio],[role=checkbox],input')].filter(shown).map((e) => {
    const r = e.getBoundingClientRect();
    return { name: label(e), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, y: Math.round(r.top), nav: !!nav?.contains(e) && r.top > 700, disabled: e.getAttribute('aria-disabled') === 'true' || getComputedStyle(e).opacity < 1 };
  });
  const texts = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, el = n.parentElement;
    if (!n.data.trim() || el.closest('[aria-hidden=true]') || !shown(el)) continue;
    const cs = getComputedStyle(el); const { bg, grad } = bgOf(el); const fg = over(rgba(cs.color), bg);
    let op = 1; for (let x = el; x; x = x.parentElement) op *= Number(getComputedStyle(x).opacity);
    const rr = el.getBoundingClientRect();
    const hit = document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
    const occ = !hit || !(el.contains(hit) || hit.contains(el));
    texts.push({ occ, rect: [rr.left, rr.top, rr.width, rr.height], t: n.data.trim().slice(0, 20), fs: parseFloat(cs.fontSize), fw: cs.fontWeight, fg: hex(fg), bg: hex(bg), ratio: Math.round(ratio(fg, bg) * 100) / 100, grad, nav: !!nav?.contains(el) && el.getBoundingClientRect().top > 700, dim: op < 1 });
  }
  const space = {};
  const root = document.querySelector('[data-testid]') ?? document.body;
  for (const e of root.querySelectorAll('div')) {
    if (nav?.contains(e) || !shown(e)) continue;
    const cs = getComputedStyle(e);
    for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'rowGap', 'columnGap']) {
      const v = parseFloat(cs[k]); if (v > 0) (space[v] ??= []).push(k + ':' + (e.innerText || '').replace(/\s+/g, ' ').slice(0, 16));
    }
  }
  return { touch, texts, space: Object.fromEntries(Object.entries(space).map(([k, v]) => [k, { n: v.length, ex: [...new Set(v)].slice(0, 4) }])) };
};

const result = {};
for (const [app, name, qs, act] of [['home', 'home', '', null], ['home', 'home-voted', '', 'vote'], ['matchday', 'pre', 'phase=pre', null], ['matchday', 'day', 'phase=day', 'start'], ['matchday', 'post', 'phase=post', null]]) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
  const srv = await serve(path.join(here, app, 'dist'));
  const base = `http://127.0.0.1:${srv.address().port}`;
  for (const v of ['rich', 'rel']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    page.on('pageerror', (e) => console.log('ERR', name, v, e.message.slice(0, 300)));
    await page.route((u) => !u.href.startsWith(base), (r) => r.abort());
    await page.clock.install({ time: new Date('2026-12-22T20:20:00+09:00') });
    await page.goto(`${base}/?v=${v}&${qs}`);
    await page.getByRole('tablist').last().waitFor({ timeout: 30000 });
    await page.evaluate(() => document.fonts.ready);
    await page.clock.runFor(3000);
    await page.clock.pauseAt(new Date('2026-12-22T20:21:00+09:00'));
    // 클릭은 헤드리스 브라우저 안의 가상 입력 — 실제 마우스·키보드·화면과 무관
    if (act === 'start') {
      await page.getByText('시작', { exact: true }).click();
      await page.clock.runFor(4 * 60_000 + 36_000);
    }
    if (act === 'vote') {
      await page.getByRole('radio', { name: '참석', exact: true }).first().click();
      await page.clock.runFor(3000);
    }
    await page.evaluate(() => { document.activeElement?.blur?.(); document.querySelectorAll('div').forEach((d) => { if (d.scrollTop) d.scrollTop = 0; }); });
    await shoot(page, path.join(out, `${name}-${v}.png`));
    result[`${name}-${v}`] = await page.evaluate(measure);
    if (name === 'home' && v === 'rel') {
      // 벤토가 첫 화면 아래라 전체 길이도 한 장
      await page.setViewportSize({ width: 390, height: 1400 });
      await page.clock.runFor(50);
      await shoot(page, path.join(out, 'home-rel-full.png'));
      await page.setViewportSize({ width: 390, height: 844 });
    }
    if (name === 'day' && v === 'rel') {
      // 득점 직후: A팀 골 한 번 → 득점자 고르기 줄이 뜬다
      await page.getByRole('button', { name: 'A팀 골 추가' }).click();
      await page.clock.runFor(1500);
      await shoot(page, path.join(out, 'day-rel-goal.png'));
      result['day-rel-goal'] = await page.evaluate(measure);
    }
    const clipped = await page.evaluate(() => [...document.querySelectorAll('div[dir],span')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.textContent));
    console.log(name, v, 'clipped:', clipped);
    await page.close();
  }
  srv.close();
}
fs.writeFileSync(path.join(out, 'measure.json'), JSON.stringify(result, null, 1));
await browser.close();
