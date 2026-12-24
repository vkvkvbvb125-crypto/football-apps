// Kickday 홈 시안(20·21) ↔ 실제 화면 캡처와 나란히 비교 — 헤드리스 Chromium 만 쓴다 (화면·마우스·키보드를 건드리지 않음).
// 1) 미리보기 웹 번들: package.json "main" 을 scripts/kickday-preview/index.tsx 로 잠시 바꾸고
//    EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview npx expo export -p web --output-dir <dist>  (끝나면 main 되돌리기)
// 2) node capture.mjs <dist> <출력 폴더> <docs/kickday-kit/screens> <chromium 실행 파일> [playwright-core 경로]
// 결과: home-20.png·home-21.png (360×756 @2x = 시안 PNG 720×1512와 같은 크기), home-20-compare.png·home-21-compare.png (왼쪽 시안 | 오른쪽 실제)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [dist, out, kitScreens, exe, pw = 'playwright-core'] = process.argv.slice(2);
const { chromium } = await import(pw.includes(path.sep) || pw.includes('/') ? pathToFileURL(path.join(pw, 'index.mjs')).href : pw);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = p.startsWith('/__kit/') ? path.join(kitScreens, path.basename(p)) : p.startsWith('/__out/') ? path.join(out, path.basename(p)) : path.join(dist, p);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: exe });
for (const [no, role] of [['20', 'admin'], ['21', 'member']]) {
  const page = await browser.newPage({ viewport: { width: 360, height: 756 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await page.clock.install({ time: new Date('2026-12-24T10:00:00+09:00') });
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort()); // 미리보기는 서버가 없다
  await page.goto(`${origin}/?role=${role}`);
  await page.getByText('경기 찾기').first().waitFor({ timeout: 30000 });
  await page.clock.runFor(1500);
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, `home-${no}.png`) });
  await page.close();

  // 같은 크기(720×1512)로 나란히: 왼쪽 시안, 오른쪽 실제
  const cmp = await browser.newPage({ viewport: { width: 1480, height: 1560 }, deviceScaleFactor: 1 });
  await cmp.setContent(`<body style="margin:0;background:#2a2f33;font:600 16px sans-serif;color:#fff">
    <div style="display:flex;gap:40px;padding:0 0 0 0"><div><div style="height:48px;line-height:48px">시안 ${no}.png</div><img src="${origin}/__kit/${no}.png" width="720" height="1512"></div>
    <div><div style="height:48px;line-height:48px">실제 (scripts/kickday-preview, 360×756 @2x)</div><img src="${origin}/__out/home-${no}.png" width="720" height="1512"></div></div></body>`);
  await cmp.waitForLoadState('networkidle');
  await cmp.screenshot({ path: path.join(out, `home-${no}-compare.png`) });
  await cmp.close();
  console.log(`captured ${no} (${role})`);
}
await browser.close();
server.close();
