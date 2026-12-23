// 풋살장 찾기 캡처 — 헤드리스 Chromium 만 쓴다 (화면·마우스·키보드를 건드리지 않음). 390×844 @2x.
// 1) package.json "main" 을 scripts/venue-map-preview/index.tsx 로 잠시 바꾸고
//    EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview npx expo export -p web --output-dir <dist>
// 2) node capture.mjs <dist> <출력 폴더> [chromium 실행 파일]   (playwright-core 를 찾을 수 있는 곳에서)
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
const origin = `http://127.0.0.1:${server.address().port}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: exe });

async function open(withLocation) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
    ...(withLocation ? { permissions: ['geolocation'], geolocation: { latitude: 37.5478, longitude: 127.0506 } } : {}),
  });
  const page = await ctx.newPage();
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort());
  await page.goto(origin);
  // 구장 목록이 뜰 때까지 (Supabase 주소가 막혀 재시도 끝에 샘플로 넘어가는 데 몇 초 걸린다)
  const t0 = Date.now();
  await page.getByText(/\d+곳/).first().waitFor({ timeout: 60000 });
  console.log(`loaded in ${Date.now() - t0}ms`);
  await page.waitForTimeout(800);
  return { ctx, page };
}
const shot = async (page, name) => {
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log(`captured ${name}`);
};

{
  const { ctx, page } = await open(true);
  await shot(page, '01-map');
  await page.getByLabel('성수 하이퍼풋살 2구장').click();
  await shot(page, '02-pin-selected-card');
  await page.getByLabel('저장', { exact: true }).click();
  await shot(page, '03-saved');
  await page.getByText('목록', { exact: true }).click();
  await shot(page, '04-list');
  await page.getByText(/^저장 \d/).click();
  await page.getByText('지도', { exact: true }).click();
  await shot(page, '05-saved-filter-map');
  await ctx.close();
}
{
  const { ctx, page } = await open(false);
  await shot(page, '06-no-location');
  await page.getByText(/^저장 \d/).click();
  await shot(page, '07-saved-empty');
  await ctx.close();
}
await browser.close();
server.close();
