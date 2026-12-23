// 화면 20개 기준 캡처 — 헤드리스 Chromium 만 쓴다 (화면·마우스·키보드 포커스를 건드리지 않음). 390×844 @2x.
// 1) 웹 번들: package.json "main" 을 잠시 scripts/screens-preview/index.tsx 로 바꾸고
//    EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview npx expo export -p web --output-dir <dist>
//    (끝나면 package.json 되돌리기)
// 2) node capture.mjs <dist> <출력 폴더> [chromium 실행 파일]   (playwright-core 가 설치된 폴더에서)
// 정렬 규칙 전후 비교용 탭 캡처: SET=tabs node capture.mjs <matchday-preview dist> <출력 폴더> [exe]
//    (matchday-preview 번들 — scripts/matchday-preview/capture.mjs 참고)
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

// [파일 이름, ?screen=, 화면이 뜬 걸 알 수 있는 글자, 찍기 전 동작]
const SHOTS = [
  ['03-permissions', 'permissions', '두 가지만 허용해 주세요'],
  ['15-mypage', 'mypage', '내 팀'],
  ['16-settings', 'settings', '앱 정보'],
  ['19-error', 'error', '화면을 보여 주지 못했어요'],
  ['20-offline', 'offline', '인터넷 연결이 끊겼어요'],
  ['15-entry-team-tab', 'team', '초대 코드'],
  ['10-notifications', 'notifications', '초대 코드', (p) => p.locator('[aria-label^="알림"]').first().click(), '[샘플] 정산 요청'],
  ['10-notifications-empty', 'team', '초대 코드', (p) => p.locator('[aria-label^="알림"]').first().click(), '알림이 없어요'],
  ['10-notifications-error', 'notifications-error', '초대 코드', (p) => p.locator('[aria-label^="알림"]').first().click(), '알림을 불러오지 못했어요'],
  ['07-member-search', 'team', '초대 코드', async (p) => { await p.getByText('전체보기 ›').first().click(); await p.getByPlaceholder('이름으로 찾기').fill('준'); }, '멤버 (8)'],
  ['07-member-search-empty', 'team', '초대 코드', async (p) => { await p.getByText('전체보기 ›').first().click(); await p.getByPlaceholder('이름으로 찾기').fill('홍길동'); }, '멤버가 없어요'],
];

// 탭 4개 (matchday-preview 번들, 샘플 데이터)
const TABS = [
  ['home', 'phase=pre&tab=home', '홈'],
  ['schedule', 'phase=pre&tab=attendance', '일정'],
  ['matchday', 'phase=day', '지금 할 일'],
  ['team', 'phase=pre&tab=team', '초대 코드'],
].map(([name, q, ready]) => [name, q, ready]);

fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: exe });
for (const [name, screen, ready, act, after] of process.env.SET === 'tabs' ? TABS : SHOTS) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await page.route((u) => !u.href.startsWith(`http://127.0.0.1:${port}`), (r) => r.abort());
  await page.goto(`http://127.0.0.1:${port}/?${screen.includes('=') ? screen : `screen=${screen}`}`);
  await page.getByText(ready).first().waitFor({ timeout: 30000 });
  if (act) await act(page);
  if (after) await page.getByText(after).first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log(`captured ${name}`);
  await page.close();
}
await browser.close();
server.close();
