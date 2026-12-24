// 노란 글씨 전후 캡처 — screens-preview·matchday-preview 웹 번들 두 개를 받아 14장 찍는다 (번들 만드는 법: capture.mjs 머리 주석).
// EXE=<chromium> node capture-yellow.mjs <screens dist> <matchday dist> <출력 폴더>   (playwright-core 가 설치된 폴더에서)
// usage: node ya-cap.mjs <screens dist> <matchday dist> <out>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const [sd, md, out] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json' };
const serve = (dist) => new Promise((r) => { const s = http.createServer((req, res) => { let f = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html'); res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }); s.listen(0, '127.0.0.1', () => r(s)); });
const S = await serve(sd), M = await serve(md);
const SHOTS = [
  [S, 'permissions', 'screen=permissions', '두 가지만 허용해 주세요'],
  [S, 'mypage', 'screen=mypage', '내 팀'],
  [S, 'settings', 'screen=settings', '앱 정보'],
  [S, 'error', 'screen=error', '화면을 보여 주지 못했어요'],
  [S, 'offline', 'screen=offline', '인터넷 연결이 끊겼어요'],
  [S, 'notifications', 'screen=notifications', '초대 코드', (p) => p.locator('[aria-label^="알림"]').first().click(), '[샘플] 정산 요청'],
  [S, 'member-search', 'screen=team', '초대 코드', async (p) => { await p.getByText('전체보기 ›').first().click(); await p.getByPlaceholder('이름으로 찾기').fill('준'); }, '멤버 (8)'],
  [M, 'home', 'phase=pre&tab=home', '홈', null, null, true],
  [M, 'schedule', 'phase=pre&tab=attendance', '일정', null, null, true],
  [M, 'settlement', 'phase=post&tab=settlement', '정산', null, null, true],
  [M, 'team', 'phase=pre&tab=team', '초대 코드', null, null, true],
  [M, 'matchday-pre', 'phase=pre', '지금 할 일', null, null, true],
  [M, 'matchday-day', 'phase=day', '지금 할 일', null, null, true],
  [M, 'matchday-post', 'phase=post', '지금 할 일', null, null, true],
];
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.EXE });
for (const [srv, name, q, ready, act, after, full] of SHOTS) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const port = srv.address().port;
  await page.route((u) => !u.href.startsWith(`http://127.0.0.1:${port}`), (r) => r.abort());
  await page.goto(`http://127.0.0.1:${port}/?${q}`);
  try {
    await page.getByText(ready).first().waitFor({ timeout: 30000 });
    if (act) await act(page);
    if (after) await page.getByText(after).first().waitFor({ timeout: 10000 });
  } catch (e) { console.log('WARN', name, e.message.split('\n')[0]); }
  await page.waitForTimeout(1500);
  if (full) {
    const h = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollHeight)));
    await page.setViewportSize({ width: 390, height: Math.min(h + 40, 4000) });
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log('captured', name);
  await page.close();
}
await browser.close(); S.close(); M.close();
