// 매치데이 세 단계 화면 캡처 — 헤드리스 Chromium 만 쓴다 (화면·마우스·키보드 포커스를 건드리지 않음).
// 1) 미리보기 웹 번들 만들기: 저장소 사본에서 package.json "main" 을 scripts/matchday-preview/index.tsx 로 바꾸고
//    EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview npx expo export -p web --output-dir <dist>
// 2) node capture.mjs <dist> <출력 폴더> [chromium 실행 파일]   (playwright-core 가 설치된 폴더에서)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [dist, out, exe] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--mute-audio'] });
for (const phase of (process.env.PHASES ?? 'pre,day,post,autopost').split(',')) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  // 미리보기는 서버가 없다 — 바깥 요청(날씨·실시간 등)은 바로 끊는다
  await page.route((u) => !u.href.startsWith(`http://127.0.0.1:${port}`), (r) => r.abort());
  await page.goto(`http://127.0.0.1:${port}/?phase=${phase}`);
  await page.getByText('지금 할 일').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);
  // 화면 전체(스크롤 영역 포함) — 스크롤 컨테이너 높이만큼 뷰포트를 늘려 찍는다
  const h = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollHeight)));
  await page.screenshot({ path: path.join(out, `matchday-${phase}.png`) });
  await page.setViewportSize({ width: 390, height: Math.min(h + 40, 4000) });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `matchday-${phase}-full.png`) });
  console.log(`captured ${phase}`);
  await page.close();
}
await browser.close();
server.close();
