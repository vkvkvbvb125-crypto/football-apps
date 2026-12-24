// 앱 전체 화면 캡처 — EXE=<chromium> node capture-all.mjs <screens dist> <matchday dist> <출력> [스플래시 png]  (docs/screens-20/captures/all-screens/README.md)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core';
const [sd, md, out, splashPng] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf', '.json': 'application/json' };
const serve = (dist) => new Promise((r) => { const s = http.createServer((req, res) => { let f = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html'); res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }); s.listen(0, '127.0.0.1', () => r(s)); });
const S = await serve(sd), M = await serve(md);
const click = (t, o = {}) => (p) => p.getByText(t, { exact: true, ...o }).first().click();
const aria = (l) => (p) => p.locator(`[aria-label="${l}"]`).first().click();
const seq = (...fs) => async (p) => { for (const f of fs) { await f(p); await p.waitForTimeout(700); } };
// [파일, 번들, 쿼리, 준비 글자, 동작, 동작 뒤 글자, 전체 높이, 샘플 데이터]
const SHOTS = [
  ['02-loading', S, 'screen=loading', null],
  ['03-onboarding-1', S, 'screen=onboarding', '건너뛰기'],
  ['04-onboarding-2', S, 'screen=onboarding', '건너뛰기', click('다음')],
  ['05-onboarding-3', S, 'screen=onboarding', '건너뛰기', seq(click('다음'), click('다음'))],
  ['06-onboarding-4', S, 'screen=onboarding', '건너뛰기', seq(click('다음'), click('다음'), click('다음'))],
  ['07-onboarding-5', S, 'screen=onboarding', '건너뛰기', seq(click('다음'), click('다음'), click('다음'), click('다음'))],
  ['07b-onboarding-last', S, 'screen=onboarding', '건너뛰기', seq(click('다음'), click('다음'), click('다음'), click('다음'), click('다음'))],
  ['08-permissions', S, 'screen=permissions', '두 가지만 허용해 주세요'],
  ['09-login', S, 'screen=login', '매주 그 시간'],
  ['10-login-email', S, 'screen=login', '매주 그 시간', click('이메일로 로그인')],
  ['11-login-social', S, 'screen=login', '매주 그 시간', click('간편 로그인')],
  ['12-signup', S, 'screen=signup', '모두 동의합니다', null, null, true],
  ['13-terms-doc', S, 'screen=signup', '모두 동의합니다', (p) => p.locator('[aria-label$="전문 보기"]').first().click()],
  ['14-forgot-password', S, 'screen=forgot', null],
  ['15-reset-password', S, 'screen=reset', null],
  ['16-team-start', S, 'screen=teamstart', '새 팀 만들기'],
  ['17-team-start-create', S, 'screen=teamstart', '새 팀 만들기', click('새 팀 만들기')],
  ['18-team-start-join', S, 'screen=teamstart', '새 팀 만들기', click('초대 코드로 참여')],
  ['19-home-admin', M, 'phase=pre&tab=home', '홈', null, null, true, 1],
  ['20-home-member', M, 'phase=pre&tab=home&role=member', '홈', null, null, true, 1],
  ['21-home-empty', M, 'phase=pre&tab=home&state=empty', '예정된 경기가 없어요', null, null, false, 1],
  ['22-home-error', M, 'phase=pre&tab=home&state=error', '홈', null, null, false, 1],
  ['23-home-loading', M, 'phase=pre&tab=home&state=loading', '홈', null, null, false, 1],
  ['24-roster-sheet', M, 'phase=pre&tab=home', '홈', aria('참석 명단'), null, false, 1],
  ['25-vote-toast', M, 'phase=pre&tab=home&role=member', '홈', click('불참'), null, false, 1],
  ['26-schedule', M, 'phase=pre&tab=attendance', '일정', null, null, true, 1],
  ['27-match-detail', M, 'phase=pre&tab=attendance', '일정', click('26'), null, true, 1],
  ['28-match-menu', M, 'phase=pre&tab=attendance', '일정', seq(click('26'), aria('더보기')), null, false, 1],
  ['29-match-edit', M, 'phase=pre&tab=attendance', '일정', seq(click('26'), aria('더보기'), click('수정')), null, false, 1],
  ['30-booking-sheet', M, 'phase=pre&tab=attendance', '일정', seq(click('26'), click('기록 ›')), null, false, 1],
  ['31-schedule-empty', M, 'phase=pre&tab=attendance&state=empty', '일정', null, null, false, 1],
  ['32-schedule-error', M, 'phase=pre&tab=attendance&state=error', '일정', null, null, false, 1],
  ['33-create-match', M, 'phase=pre&open=create', '경기 만들기', null, null, false, 1],
  ['34-create-match-deadline', M, 'phase=pre&open=create', '경기 만들기', click('직접 설정'), null, false, 1],
  ['35-place-search', M, 'phase=pre&open=create', '경기 만들기', click('장소 검색'), null, false, 1],
  ['36-place-detail', S, 'screen=placedetail', null, null, null, false, 1],
  ['37-matchday-pre', M, 'phase=pre', '지금 할 일', null, null, true, 1],
  ['38-matchday-day-record', M, 'phase=day', '지금 할 일', null, null, true, 1],
  ['39-matchday-post', M, 'phase=post', '지금 할 일', null, null, true, 1],
  ['40-matchday-member', M, 'phase=day&role=member', '지금 할 일', null, null, true, 1],
  ['41-matchday-autopost', M, 'phase=autopost', '지금 할 일', null, null, true, 1],
  ['42-matchday-stuck', M, 'phase=day&stuck=1', '지금 할 일', null, null, true, 1],
  ['43-matchday-empty', M, 'phase=pre&state=empty', '매치데이', null, null, false, 1],
  ['44-settlement', M, 'phase=pre&tab=settlement&settle=1', '12월 구장비', null, null, true, 1],
  ['45-settlement-member', M, 'phase=pre&tab=settlement&settle=1&role=member', '12월 구장비', null, null, true, 1],
  ['46-settlement-past', M, 'phase=pre&tab=settlement&past=1', '지난 정산', null, null, true, 1],
  ['47-settlement-empty', M, 'phase=post&tab=settlement', '정산', null, null, false, 1],
  ['48-send-money-sheet', M, 'phase=pre&tab=settlement&settle=1&role=member', '12월 구장비', click('송금하기'), null, false, 1],
  ['49-create-settlement-sheet', M, 'phase=pre&tab=settlement&settle=1', '12월 구장비', click('정산 만들기'), null, false, 1],
  ['50-settlement-account-step', M, 'phase=pre&tab=settlement&settle=pending', '정산 만들기', click('정산 만들기'), null, false, 1],
  ['50b-bank-picker', M, 'phase=pre&tab=settlement&settle=pending', '정산 만들기', seq(click('정산 만들기'), click('은행 선택')), null, false, 1],
  ['51-team', M, 'phase=pre&tab=team', '초대 코드', null, null, true, 1],
  ['52-team-member', M, 'phase=pre&tab=team&role=member', '공지사항', null, null, true, 1],
  ['53-member-list', M, 'phase=pre&tab=team', '초대 코드', (p) => p.getByText('전체보기 ›', { exact: true }).nth(1).click(), null, false, 1],
  ['54-member-search', S, 'screen=team', '초대 코드', async (p) => { await p.getByText('전체보기 ›').first().click(); await p.getByPlaceholder('이름으로 찾기').fill('준'); }, '멤버 (8)', false, 1],
  ['55-member-search-empty', S, 'screen=team', '초대 코드', async (p) => { await p.getByText('전체보기 ›').first().click(); await p.getByPlaceholder('이름으로 찾기').fill('홍길동'); }, '멤버가 없어요', false, 1],
  ['56-announcement-list', M, 'phase=pre&tab=team', '초대 코드', (p) => p.getByText('전체보기 ›', { exact: true }).nth(2).click(), null, false, 1],
  ['57-announcement-detail', M, 'phase=pre&tab=team', '초대 코드', click('27일 일요일 FC 왕십리 친선전 확정'), null, false, 1],
  ['58-announcement-form', M, 'phase=pre&tab=team', '초대 코드', aria('공지 작성'), null, false, 1],
  ['59-poll-form', M, 'phase=pre&tab=team', '초대 코드', aria('투표 만들기'), null, false, 1],
  ['60-team-place-search', M, 'phase=pre&tab=team', '초대 코드', click('성동구 성수동2가'), null, false, 1],
  ['61-team-settings', S, 'screen=teamsettings', '정기모임', null, null, true, 1],
  ['61b-team-settings-error', S, 'screen=teamsettings&noapi=1', '팀 설정을 불러오지 못했어요', null, null, false, 1],
  ['62-mypage', S, 'screen=mypage', '내 팀', null, null, false, 1],
  ['63-settings', S, 'screen=settings', '앱 정보'],
  ['64-delete-account-sheet', S, 'screen=settings', '앱 정보', click('계정 삭제')],
  ['65-notifications', S, 'screen=notifications', '초대 코드', aria('알림 1개 안 읽음'), '[샘플] 정산 요청', false, 1],
  ['66-notifications-empty', S, 'screen=team', '초대 코드', (p) => p.locator('[aria-label^="알림"]').first().click(), '알림이 없어요', false, 1],
  ['67-notifications-error', S, 'screen=notifications-error', '초대 코드', (p) => p.locator('[aria-label^="알림"]').first().click(), '알림을 불러오지 못했어요', false, 1],
  ['68-error-screen', S, 'screen=error', '화면을 보여 주지 못했어요'],
  ['69-offline', S, 'screen=offline', '인터넷 연결이 끊겼어요', null, null, false, 1],
];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.EXE });
const failed = [];
if (splashPng && (!only || only.test('01-splash'))) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const b64 = fs.readFileSync(splashPng).toString('base64');
  // app.json expo-splash-screen: backgroundColor #07100D, image android-icon-foreground.png, imageWidth 200
  await page.setContent(`<body style="margin:0;background:#07100D;height:844px;display:flex;align-items:center;justify-content:center"><img src="data:image/png;base64,${b64}" style="width:200px"></body>`);
  await page.screenshot({ path: path.join(out, '01-splash.png') }); await page.close(); console.log('captured 01-splash');
}
for (const [name, srv, q, ready, act, after, full, sample] of SHOTS) {
  if (only && !only.test(name)) continue;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const port = srv.address().port;
  if (!q.includes('noapi')) await page.route(/127\.0\.0\.1:9\/rest\/v1\/(team_settings|team_members)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    body: JSON.stringify(r.request().url().includes('team_settings') ? [] : ['김민준', '이서준', '박도윤', '최예준', '정시우', '강하준'].map((n, i) => ({ id: `m${i + 1}`, user_id: `u${i + 1}`, role: i ? 'member' : 'admin', position: null, skill_level: (i % 3) + 1, profiles: { display_name: n }, team_member_stats: { attendance_rate: 0.5 + i * 0.07 } }))) }));
  await page.route((u) => !u.href.startsWith(`http://127.0.0.1:${port}`) && !/127\.0\.0\.1:9\/rest\/v1\/(team_settings|team_members)/.test(u.href), (r) => r.abort());
  try {
    await page.goto(`http://127.0.0.1:${port}/?${q}`);
    if (ready) await page.getByText(ready).first().waitFor({ timeout: 30000 }); else await page.waitForTimeout(4000);
    await page.waitForTimeout(800);
    if (act) await act(page);
    if (after) await page.getByText(after).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(1500);
    if (full) {
      const h = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollHeight)));
      await page.setViewportSize({ width: 390, height: Math.min(Math.max(h + 40, 844), 4400) });
      await page.waitForTimeout(700);
    }
    // 샘플 데이터 화면 표시 — 오른쪽 아래 작은 띠 (캡처에만, 앱 코드와 무관)
    if (sample) await page.evaluate(() => { const d = document.createElement('div'); d.textContent = '샘플 데이터'; Object.assign(d.style, { position: 'fixed', right: '8px', bottom: '8px', zIndex: 99999, padding: '2px 8px', borderRadius: '6px', background: 'rgba(255,201,77,.9)', color: '#050D0B', font: '700 11px sans-serif' }); document.body.appendChild(d); });
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    console.log('captured', name);
  } catch (e) { failed.push(name); console.log('FAIL', name, e.message.split('\n')[0]); }
  await page.close();
}
await browser.close(); S.close(); M.close();
console.log('failed:', failed.join(' ') || 'none');
