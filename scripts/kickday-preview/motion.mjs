// 움직임 점검 — 정지 캡처로 볼 수 없는 것을 프레임마다 재서 확인한다. 인자는 shots.mjs 와 같고 폭·사례는 없다.
// node motion.mjs <dist> <chromium 실행 파일> <playwright-core 경로>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const [dist, exe, pw] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(path.join(pw, 'index.mjs')).href);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.otf': 'font/otf', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  let file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: exe });

async function open(query, reducedMotion = 'no-preference') {
  const page = await browser.newPage({ viewport: { width: 360, height: 756 }, reducedMotion, hasTouch: true, isMobile: true, timezoneId: 'Asia/Seoul' });
  await page.addInitScript(() => { const T = Date; const off = new T('2026-12-24T10:00:00+09:00') - T.now(); globalThis.Date = class extends T { constructor(...a) { a.length ? super(...a) : super(T.now() + off); } static now() { return T.now() + off; } }; });
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort());
  await page.goto(`${origin}/?${query}`);
  await page.locator('[role=tablist]').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(900);
  return page;
}
// 글자가 든 가장 가까운 움직이는 상자의 [화면 y, 투명도, 배율]을 ms 동안 프레임마다 모은다
const track = (page, text, ms) => page.evaluate(([text, ms]) => new Promise((done) => {
  const out = []; const t0 = performance.now();
  const step = () => {
    const el = [...document.querySelectorAll('[dir=auto]')].filter((e) => e.innerText.trim() === text && e.getBoundingClientRect().width).at(-1);
    if (el) { let o = 1; for (let p = el; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; const b = el.closest('[role=button],[tabindex="0"]'); out.push([+el.getBoundingClientRect().top.toFixed(1), +o.toFixed(2), b ? +new DOMMatrix(getComputedStyle(b).transform).a.toFixed(3) : 1]); }
    performance.now() - t0 < ms ? requestAnimationFrame(step) : done(out);
  };
  step();
}), [text, ms]);
const range = (a) => `${Math.min(...a)}~${Math.max(...a)}`;

const tests = {
  async '로딩 → 본 화면'() {
    const page = await open('state=loading');
    const card = () => page.evaluate(() => { const el = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).borderTopLeftRadius === '23px').at(-1).getBoundingClientRect(); const hi = [...document.querySelectorAll('[dir=auto]')].find((e) => e.innerText.includes('한 게임 어때요')).getBoundingClientRect(); return [hi.top, el.top, el.height].map((v) => +v.toFixed(1)); });
    const before = await card();
    const move = track(page, '경기 찾기', 700);
    await page.evaluate(() => globalThis.finishLoading());
    const frames = await move;
    const after = await card();
    assert.deepEqual(after, before, `카드가 움직임 ${before} → ${after}`);
    assert.ok(frames.some((f) => f[1] > 0 && f[1] < 1), '카드 등장 투명도 변화 없음');
    assert.ok(Math.max(...frames.map((f) => f[0])) - Math.min(...frames.map((f) => f[0])) <= 10.5, '등장 이동 10 초과');
    return `인사 위·카드 위·카드 높이 ${before} → ${after}, 빠른 버튼 투명도 ${range(frames.map((f) => f[1]))}, 이동 ${range(frames.map((f) => f[0]))}`;
  },
  async '버튼 누름'() {
    const page = await open('role=admin');
    const box = await page.getByRole('button', { name: '팀 관리' }).first().boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    const down = await track(page, '팀 관리', 250);
    await page.mouse.move(5, 300);
    await page.mouse.up();
    const min = Math.min(...(await Promise.resolve(down)).map((f) => f[2]));
    assert.ok(min < 0.98 && min > 0.95, `배율 ${min}`);
    return `배율 1 → ${min}`;
  },
  async '구장 시트 열고 닫기'() {
    const page = await open('state=voted');
    const move = track(page, '주차 안내', 900);
    await page.getByRole('button', { name: '구장 정보 보기' }).click();
    const up = (await move).map((f) => f[0]);
    assert.ok(new Set(up).size > 6 && up.at(-1) < up[0] - 200, '올라오는 움직임 없음');
    assert.ok(Math.min(...up) >= up.at(-1) - 6, '튀어 넘침');
    await page.getByRole('button', { name: '확인', exact: true }).click();
    const gone = Date.now();
    await page.getByText('주차 안내').waitFor({ state: 'hidden', timeout: 5000 });
    const closed = Date.now() - gone;
    return `y ${up[0]} → ${up.at(-1)}, 프레임 ${new Set(up).size}, 닫힘 ${closed}ms`;
  },
  async '탭 전환'() {
    const page = await open('role=admin');
    const move = page.evaluate(() => new Promise((done) => { const xs = new Set(); const t0 = performance.now(); const step = () => { for (const e of document.querySelectorAll('[dir=auto]')) if (e.innerText === '초대 코드') xs.add(Math.round(e.getBoundingClientRect().left)); performance.now() - t0 < 900 ? requestAnimationFrame(step) : done([...xs]); }; step(); }));
    await page.getByRole('tab', { name: '팀' }).click();
    const xs = await move;
    assert.ok(xs.length > 3, `x 변화 ${xs}`);
    return `x ${xs[0]} → ${xs.at(-1)}, 프레임 ${xs.length}`;
  },
  async '투표 → 안내 줄·코트, 명단 칸 이동'() {
    const page = await open('role=admin');
    await page.getByRole('button', { name: '참석', exact: true }).click();
    await page.getByText('참석으로 저장했어요').waitFor({ timeout: 3000 });
    await page.getByRole('button', { name: '구장 정보 보기' }).waitFor({ timeout: 3000 });
    await page.getByRole('button', { name: '보류' }).click();
    await page.getByText('보류로 바꿨어요').waitFor({ timeout: 3000 });
    await page.getByRole('button', { name: '참석 명단' }).click();
    await page.getByRole('tab', { name: /보류 1/ }).click();
    await page.waitForTimeout(600);
    assert.ok(await page.getByText('팀장 · 나').isVisible());
    await page.getByRole('button', { name: '뒤로 가기' }).click();
    await page.getByRole('button', { name: '구장 정보 보기' }).waitFor({ state: 'detached', timeout: 3000 });
    return '참석=안내 줄+코트, 보류=토스트+공, 명단 반영·뒤로 가기';
  },
  async '동작 줄이기'() {
    const page = await open('state=loading', 'reduce');
    const move = track(page, '경기 찾기', 500);
    await page.evaluate(() => globalThis.finishLoading());
    const f = await move;
    assert.ok(f.length && f.every((x) => x[1] === 1 && x[0] === f[0][0]), '줄이기인데 움직임');
    const v = await open('state=voted', 'reduce');
    const m2 = track(v, '주차 안내', 700);
    await v.getByRole('button', { name: '구장 정보 보기' }).click();
    const ys = new Set((await m2).map((x) => x[0]));
    assert.ok(ys.size <= 2, `시트가 미끄러짐 ${[...ys]}`);
    return '카드 바로 보임, 시트는 미끄러지지 않고 페이드';
  },
};
const results = await Promise.allSettled(Object.values(tests).map((t) => t()));
results.forEach((r, i) => console.log(r.status === 'fulfilled' ? 'PASS' : 'FAIL', Object.keys(tests)[i], '·', r.value ?? r.reason.message.split('\n')[0]));
await browser.close();
server.close();
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0;
