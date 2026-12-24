// 켜져 있는 미리보기를 터널 주소로 열어 WebKit(iPhone 크기·터치)에서 실제로 눌러 본다. 창도 띄우지 않고 소리도 내지 않는다.
// 실행: node scripts/phone-preview/verify.mjs [묶음 이름…]   (playwright 준비는 README.md). 하나라도 실패하면 종료 코드 1.
// 보안(키·자산·경로)도 같이 본다. 앱이 바깥으로 보낸 요청이 하나라도 있으면 실패다.
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const home = process.env.KICKDAY_PREVIEW_HOME ?? path.join(process.env.LOCALAPPDATA, 'kickday-phone-preview');
const { webkit, devices } = createRequire(path.join(home, 'tools/x.js'))('playwright');
const json = (f) => JSON.parse(fs.readFileSync(path.join(home, f), 'utf8'));
const { url: origin, port } = json('state.json');
const key = json('config.json').key;
const base = `${origin}/${key}/`;
const shots = path.join(home, 'shots');
fs.rmSync(shots, { recursive: true, force: true });
fs.mkdirSync(shots, { recursive: true });
const only = process.argv.slice(2);
const results = [];
const outside = [];
const kstDate = (offset) => new Date(Date.now() + 9 * 3600_000 + offset * 86400_000).toISOString().slice(0, 10);
const kstHour = () => new Date(Date.now() + 9 * 3600_000).getUTCHours();
const TODAY = kstHour() < 2 ? /^(오늘|이번 주)$/ : '오늘'; // 한두 시간 전 알림은 자정 직후에 '이번 주'로 묶인다

/** 한 묶음 = 새 폰 하나(저장소 비어 있음). step 하나가 실패해도 다음을 계속한다 */
async function phone(browser, group, query, body, setup) {
  if (only.length && !only.includes(group)) return;
  const ctx = await browser.newContext({ ...devices['iPhone 15'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  p.setDefaultNavigationTimeout(25000);
  const dialogs = [];
  p.on('dialog', (d) => { dialogs.push(d.message()); /계정을 삭제할까요/.test(d.message()) || h.no?.test(d.message()) ? d.dismiss() : d.accept(); }); // 탈퇴는 끝까지 누르지 않는다
  p.on('request', (r) => { h.sent.push(r.url() + (r.postData() ?? '')); if (!r.url().startsWith(origin) && !/^(data|blob|about):/.test(r.url())) outside.push(`${group}: ${new URL(r.url()).host}`); });
  p.on('pageerror', (e) => results.push([group, `화면 오류: ${e.message.slice(0, 120)}`, false]));
  p.on('response', (r) => { if (r.status() >= 400) results.push([group, `응답 ${r.status()}: ${new URL(r.url()).pathname.replace(key, '<키>')}`, false]); });
  const vis = (l) => l.filter({ visible: true });
  const t = (text, exact = true) => vis(p.getByText(text, { exact }));
  // 뒤에 깔린 다른 탭·시트의 같은 글자는 치지 않는다: 스크롤해서 그 자리를 짚었을 때 맨 위에 있는 것만
  const top = async (l, ms = 6000) => {
    for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100))
      for (const el of await vis(l).elementHandles()) {
        const hit = await el.evaluate((e) => { const y = e.getBoundingClientRect().y; e.scrollIntoView({ block: 'nearest' }); const probe = () => { const b = e.getBoundingClientRect(); const x = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!x && (e.contains(x) || x.contains(e) && x.closest('[role=tabpanel],body') !== x && x.getBoundingClientRect().height < b.height + 80); }; const ok = probe() || (e.scrollIntoView({ block: 'center' }), probe()); return ok && (Math.abs(e.getBoundingClientRect().y - y) > 1 ? 'moved' : 'still'); }).catch(() => false);
        if (hit === 'moved') await p.waitForTimeout(250); // 스크롤 직후의 누름은 앱이 '스크롤'로 보고 버린다 (사람 손과 같은 순서로)
        if (hit) return el;
      }
    throw new Error(`맨 위에 안 보임: ${l}`);
  };
  const h = {
    p, ctx, dialogs, t, sent: [], no: null, // sent: 브라우저가 실제로 보낸 요청, no: 취소로 답할 확인 창
    /** 화면을 끝까지 내린 채 단계를 바꾸고, 새 단계가 맨 위에서 열리는지 잰다 */
    fromBottom: async (go) => {
      const y = (end) => p.evaluate((end) => { const s = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.contains(document.elementFromPoint(196, 330))); if (end) s.forEach((e) => { e.scrollTop = 1e6; }); return Math.round(Math.max(0, ...s.map((e) => e.scrollTop))); }, end);
      await p.waitForTimeout(400); const before = await y(true); await p.waitForTimeout(300);
      await go(); await p.waitForTimeout(700); const after = await y(false);
      if (!before) throw new Error('내릴 만큼 긴 화면이 아니라 잴 수 없음');
      if (after) throw new Error(`맨 위가 아님: ${before}px 내린 상태 → ${after}px`);
      return `${before}px 내린 상태 → 0px`;
    },
    shot: (n) => p.screenshot({ path: path.join(shots, `${n}.png`) }),
    btn: (name, exact = true) => ({ tap: async () => (await top(p.getByRole('button', { name, exact }))).tap() }), // name 은 글자 또는 정규식
    tap: async (text, exact = true) => (await top(p.getByText(text, { exact }))).tap(),
    see: (text, exact = true) => top(p.getByText(text, { exact })),
    gone: async (text) => { for (let i = 0; i < 60; i++) { if (!(await top(p.getByText(text, { exact: true }), 1).catch(() => 0))) return; await p.waitForTimeout(100); } throw new Error(`아직 보임: ${text}`); },
    label: (name) => ({ tap: async () => (await top(p.getByLabel(name, { exact: true }))).tap(), waitFor: () => top(p.getByLabel(name, { exact: true })), count: () => vis(p.getByLabel(name, { exact: true })).count() }),
    tab: async (name) => { await p.getByRole('tab', { name }).filter({ visible: true }).last().tap(); /* 탭바가 맨 뒤 — '팀 경기' 같은 화면 안의 칸과 섞이지 않게 */ await p.waitForTimeout(450); },
    /** 팀장은 팀 탭이 '팀 관리'(82), 정산 탭이 '이번 경기 비용'(85)으로 열린다 → 한 번 더 들어가 팀 정보·정산 화면까지 */
    team: async () => { await h.tab('팀'); await h.btn('팀 정보').tap(); await h.see('초대 코드'); await p.waitForTimeout(450); },
    pay: async () => { await h.tab('정산'); await h.see('1인 부담액'); await ((await t('입금 확인하기').count()) ? h.btn('입금 확인하기').tap() : h.tap(/^확인 전 \d+명$/)); await h.see('납부 현황'); await p.waitForTimeout(450); },
    /** 홈 → 일정 화면 (탭바에는 없다) */
    cal: async () => { await h.tab('홈'); await h.btn('일정').tap(); await p.waitForTimeout(500); if (await t('한 달 보기').count()) await h.tap('한 달 보기'); await h.see(/^예정 경기/); await p.waitForTimeout(400); }, // 만든 뒤에는 그 날짜가 골라져 있다
    newMatch: async () => { await h.cal(); await h.btn('경기 만들기').tap(); await h.see('경기 만들고 알림 보내기'); await p.waitForTimeout(600); },
    /** 시트가 다 내려갈 때까지 */
    shut: async (text) => { await t(text).first().waitFor({ state: 'hidden' }); await p.waitForTimeout(200); },
    open: async (q = query) => { await p.goto(base + q); await t(q.includes('start=1') ? '시작하기' : q.includes('open=1') ? '경기 찾기' : '내 경기').first().waitFor({ timeout: 25000 }); await p.waitForTimeout(400); /* 화면이 뜨는 순간의 누름은 가끔 빠진다 → 사람이 보고 누르는 만큼 기다린다 */ },
    step: async (name, fn) => {
      try { const note = await fn(); results.push([group, name, true, typeof note === 'string' ? note : undefined]); }
      catch (e) { results.push([group, name, false, `${e.message.split('\n')[0].slice(0, 160)} · 직전 입력 ${await p.evaluate(() => window.__ev.join(' | ')).catch(() => '')}`]); await p.screenshot({ path: path.join(shots, `fail-${group}-${results.length}.png`) }).catch(() => {}); }
    },
  };
  await p.addInitScript(() => { window.__ev = []; const t0 = Date.now(); for (const n of ['touchstart', 'touchend', 'touchcancel', 'click', 'scroll']) addEventListener(n, (e) => { window.__ev.push(`${Date.now() - t0}${n}:${(e.target.innerText ?? '').slice(0, 8).replace(/\s/g, ' ')}`); if (window.__ev.length > 12) window.__ev.shift(); }, true); });
  // 이 PC 에서 소리가 나지 않게: 재생을 막는다. 그래서 소리는 여기서 확인하지 않는다
  await ctx.addInitScript(() => { HTMLMediaElement.prototype.play = function () { this.muted = true; localStorage.setItem('__played', '1'); return Promise.resolve(); }; });
  // CEO 지시: 타이머 시작·호루라기는 음소거로도 누르지 않는다. 실수로도 눌리지 않게 시작·재개 버튼의 입력을 앱에 닿기 전에 막고, 막힌 일이 있으면 실패로 적는다
  await p.exposeFunction('__banned', (n) => { results.push([group, `금지된 버튼을 누르려 함: ${n}`, false]); });
  await ctx.addInitScript(() => { for (const n of ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'mouseup', 'click', 'keydown']) addEventListener(n, (e) => { const b = e.target.closest?.('[role=button]'); if (!b || !/^(경기 시작|경기 재개|\d+쿼터 시작)/.test(b.innerText.trim())) return; e.stopImmediatePropagation(); e.preventDefault(); if (n === 'touchstart' || n === 'mousedown') window.__banned(b.innerText.trim()); }, true); });
  await setup?.(h);
  try { await h.open(); await body(h); } catch (e) { results.push([group, '열기', false, e.message.split('\n')[0]]); }
  await p.screenshot({ path: path.join(shots, `end-${group}.png`) }).catch(() => {});
  if (group.startsWith('매치데이') || group.startsWith('팀원-당일')) { const quiet = await p.evaluate(() => !localStorage.getItem('__played') && Object.entries(localStorage).every(([k, v]) => !k.startsWith('matchday:clock:') || JSON.parse(v).endAt === null)).catch(() => false); results.push([group, '타이머가 간 적 없고 소리 재생도 부르지 않음', quiet]); }
  await ctx.close();
}

const groups = {
  '팀장-홈': ['?role=admin', async ({ p, t, btn, tap, see, gone, tab, open, step, label }) => {
    await step('마감이 내일이면 참석 수 옆에 표시', async () => { await see(/내일 마감/); });
    await step('참석 투표 → 10/10 · 저장 안내 줄', async () => { await btn('참석').tap(); await see('참석으로 저장했어요. 코트를 누르면 구장 정보를 볼 수 있어요.'); await see(/^참석\s*10\s*\/ 10명$/); });
    await step('새로고침해도 투표가 남음', async () => { await open(); await see(/^참석\s*10\s*\/ 10명$/); await see('참석으로 저장했어요.', false); });
    for (const how of ['확인', '구장 정보 닫기', '닫기'])
      await step(`구장 정보 시트 열기 → '${how}'(으)로 닫기`, async () => {
        await label('구장 정보 보기').tap(); await see('주차 안내'); await see('구장에 문의'); await see('서울 송파구 잠실동'); await see('자체전 · 정원 10명'); await p.waitForTimeout(900);
        if (how === '닫기') await p.touchscreen.tap(196, 60); else await label(how).tap();
        await t('주차 안내').first().waitFor({ state: 'hidden' }); });
    await step('구장 시트 닫힘 시간 재기 (5번)', async () => {
      const runs = [];
      for (let i = 0; i < 5; i++) { await label('구장 정보 보기').tap(); await see('주차 안내'); await p.waitForTimeout(1200); runs.push(await closing(p)); }
      const mid = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[2];
      results.push(['팀장-홈', `구장 시트 닫힘 중앙값: 시트가 화면 밖으로 ${mid('off')}ms · 뒤 화면이 다시 눌림 ${mid('free')}ms · 요소가 사라짐 ${mid('gone')}ms`, true, runs.map((r) => `${r.off}/${r.free}/${r.gone}`).join(' ')]); });
    await step('보류로 바꾸기 · 코트가 공으로 돌아감', async () => { await btn('보류').tap(); await see('보류로 바꿨어요'); await p.waitForTimeout(300); if (await label('구장 정보 보기').count()) throw new Error('코트가 남음'); });
    await step('불참으로 바꾸기', async () => { await btn('불참').tap(); await see('불참으로 바꿨어요'); await see(/^참석\s*9\s*\/ 10명$/); });
    await step('알림 벨 → 알림 화면 → 하나 눌러 읽음 → 모두 읽음, 새로고침 후에도 유지', async () => { await label('알림 2개 안 읽음').tap(); await see(TODAY); await see('이전'); await p.waitForTimeout(600); await tap('공지사항'); await see('지난 공지'); await label('뒤로 가기').tap(); await see('모두 읽음'); await p.waitForTimeout(600); await label('뒤로 가기').tap(); await p.waitForTimeout(500); await label('알림 1개 안 읽음').tap(); await p.waitForTimeout(600); await tap('모두 읽음'); await gone('모두 읽음'); await label('뒤로 가기').tap(); await label('알림').waitFor(); await open(); await label('알림').waitFor(); });
    await step('참석 현황: 참석·보류·불참·미응답 전환', async () => {
      await btn('참석 명단').tap(); await see('참석 현황'); await see('김민준');
      const to = async (n, who) => { await vis1(p, 'tab', n).tap(); await see(who); };
      await to('불참 1', '김범준'); await to('보류 0', '해당하는 팀원이 없어요.'); await to('미응답 2', '한도현'); await to('참석 9', '이서준'); });
    await step('미응답자에게 알림 보내기 → 뒤로 가기', async () => { await label('미응답자 2명에게 알림 보내기').tap(); await see('2명에게 알림을 보냈어요'); await label('미응답자에게 알림을 보냈어요').waitFor(); await label('뒤로 가기').tap(); await see('내 경기'); });
    for (const [b, s] of [['내 경기', '내 참여'], ['팀 관리', '팀 운영'], ['정산', '1인 부담액'], ['일정', /^예정 경기/], ['매치데이', '오늘은 경기가 없어요']])
      await step(`'${b}' 버튼 → 화면 이동`, async () => { await tab('홈'); await btn(b).tap(); await see(s); });
    await step("'공지' → 팀 공지 목록", async () => { await tab('홈'); await btn('공지').tap(); await see('공지사항'); await see('지난 공지'); await open(); });
    await step('경기 카드 → 경기 상세 → 뒤로', async () => { await tap('20:00'); await see('경기 안내'); await label('뒤로 가기').tap(); await see('내 경기'); });
    await step("'이후 일정' 줄 → 상세, 전체 보기 → 일정", async () => { await btn('성수 하이파이브 2구장', false).tap(); await see('대외전 vs FC 왕십리'); await label('뒤로 가기').tap(); await label('이후 일정 전체 보기').tap(); await see(/^예정 경기/); });
    for (const [n, go, s] of [['회비', /입금 확인 2건/, '납부 현황'], ['공지', '토요일은 흰색 상의 챙겨 주세요', '이번 자체전은 흰색 상의를 입고 진행해요.'], ['투표', '연말 회식 언제가 좋을까요?', '일요일 저녁']])
      await step(`'팀 소식' ${n} 줄`, async () => { await open(); await tap(go); await see(s); });
    await step("'팀 소식' 전체 보기 → 알림 목록", async () => { await open(); await label('팀 소식 전체 보기').tap(); await see('알림 설정'); await see('참석 투표 독촉'); await open(); });
    await step('모집 배너 → 팀원 모집 → 뒤로', async () => { await tab('홈'); await tap('지금, 함께할 팀원을 모집해보세요!'); await see('모집 포지션'); await p.waitForTimeout(500); await label('뒤로 가기').tap(); await see('내 경기'); });
    for (const [n, s] of [['홈', '팀 관리'], ['경기', '팀 경기'], ['팀', '팀 운영'], ['정산', '1인 부담액'], ['내 정보', '기록 · 통계']])
      await step(`탭 '${n}'`, async () => { await tab(n); await see(s); });
    await step('경기 탭 → 월간 일정', async () => { await tab('경기'); await label('월간 일정').tap(); await see(/^예정 경기/); });
  }],
  '팀장-일정': ['?role=admin', async ({ cal, p, t, btn, tap, see, step, label }) => {
    await cal();
    const [y, m] = [new Date().getFullYear(), new Date().getMonth() + 1]; const title = (k) => `${m + k > 12 ? y + 1 : y}년 ${((m + k - 1) % 12) + 1}월`;
    await step('달 넘기기 · 오늘로 이동', async () => { await label('다음 달').tap(); await see(title(1)); await label('이전 달').tap(); await see(title(0)); await label('다음 달').tap(); await see(title(1)); await label('오늘로 이동').tap(); await see(title(0)); });
    await step('경기 없는 날 → 안내 → 그날로 경기 만들기', async () => { await see('이날은 경기가 없어요'); await btn('경기 만들기').tap(); await see(kstDate(0).replaceAll('-', '.')); await tap('취소'); await see('이날은 경기가 없어요'); });
    await step('경기 있는 날 → 그날 경기 → 한 달 보기', async () => { const d = new Date(`${kstDate(2)}T12:00:00+09:00`); if (d.getMonth() + 1 !== m) await label('다음 달').tap(); await p.getByRole('button', { name: new RegExp(`^${d.getMonth() + 1}월 ${d.getDate()}일 .*경기 있음`) }).filter({ visible: true }).first().tap(); await see(new RegExp(`^${d.getMonth() + 1}월 ${d.getDate()}일 .* 1$`)); await tap('한 달 보기'); await see(/^예정 경기/); });
    await step('일정 줄 → 경기 상세', async () => { await label('오늘로 이동').tap(); await tap('한 달 보기'); await btn('성수 하이파이브 2구장', false).tap(); await see('경기 안내'); await see('참석'); });
  }],
  '팀장-상세': ['?role=admin', async ({ cal, p, t, btn, tap, see, gone, tab, open, step, label, shut }) => {
    const detail = async (place = '성수 하이파이브 2구장') => { await open(); await btn(place, false).tap(); await see('경기 안내'); await p.waitForTimeout(500); };
    await detail();
    await step('구장 정보 시트 열기·닫기', async () => { await btn('구장 정보', false).tap(); await see('주차 안내'); await p.waitForTimeout(600); await btn('확인').tap(); await shut('주차 안내'); });
    await step('비 예보 → 실내로 변경 → 알림 문구', async () => { await see(/비.*6°.*80%/); await btn('실내로 변경').tap(); await see('11명에게 알림을 보냈어요'); await see('실내구장으로 바꾼다고', false); });
    await step('상세에서 불참·참석', async () => { await btn('불참').tap(); await see('불참으로 바꿨어요'); await see(/^6 \/ 12명/); await btn('참석').tap(); await see(/^7 \/ 12명/); });
    await step('참석 명단 → 뒤로', async () => { await label('경기 안내 참석 명단').tap(); await see('참석 현황'); await label('뒤로 가기').tap(); await see('경기 안내'); });
    await step('팀 공지 줄 → 공지 내용', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); });
    await step('구장 예약 기록 → 1인당 금액 → 저장 · 다시 열어도 남음', async () => {
      await detail(); await btn('구장 예약', false).tap(); await see('예약 전'); await p.getByLabel('구장비 (원)').fill('140000'); await see('지금 참석 7명이면 1인당 20,000원이에요.'); await p.getByLabel('메모', { exact: true }).fill('조끼 포함'); await p.getByLabel('예약번호').fill('A-1');
      await tap('기록 저장'); await see('저장했어요. 경기 후 정산을', false); await see('대관비 140,000원', false); await detail(); await btn('구장 예약', false).tap(); await see('예약 완료'); if ((await p.getByLabel('메모', { exact: true }).inputValue()) !== '조끼 포함') throw new Error('메모가 안 남음'); });
    await step('예약: 잘못된 링크 막기 · 자주 가는 구장에 저장', async () => { await p.getByLabel('예약 링크').fill('abc'); await see('http:// 또는', false); await tap('기록 저장'); await see('예약 링크 주소를 확인해 주세요'); await p.getByLabel('예약 링크').fill(''); await tap('이 구장을 자주 가는 구장에 저장'); await see('자주 가는 구장에 저장했어요'); await label('뒤로 가기').tap(); await see('경기 안내'); });
    const menu = async (item) => { await label('경기 관리').tap(); await see('경기 취소'); await p.waitForTimeout(600); await tap(item); };
    await step('경기 관리 → 참석자 보기 · 구장 예약 기록', async () => { await menu('참석자 보기'); await see('참석 현황'); await label('뒤로 가기').tap(); await see('경기 안내'); await p.waitForTimeout(300); await menu('구장 예약 기록'); await see('예약 상태'); await label('뒤로 가기').tap(); await see('경기 안내'); });
    await step('경기 수정 → 알림 → 다시 열어도 유지', async () => { await p.waitForTimeout(300); await menu('경기 수정'); await see('수정하고 알림 보내기'); await p.getByLabel('쿼터 시간 (분)').fill('15'); await p.getByLabel('상대 팀 이름').fill('한강 FC'); await tap('수정하고 알림 보내기'); await see('경기를 수정했어요'); await see('대외전 vs 한강 FC'); await open(); await btn('성수 하이파이브 2구장', false).tap(); await see('대외전 vs 한강 FC'); await p.waitForTimeout(400); await menu('경기 수정'); await see('수정하고 알림 보내기'); if ((await p.getByLabel('쿼터 시간 (분)').inputValue()) !== '15') throw new Error('쿼터가 안 남음'); await tap('취소'); await see('경기 안내'); });
    await step('경기 취소 → 목록에서 사라짐', async () => { await p.waitForTimeout(300); await menu('경기 취소'); await see('경기를 취소했어요'); await open(); if (await t('성수 하이파이브 2구장').count()) throw new Error('남아 있음'); });
    await step('정원 찬 경기 → 대기 신청 → 대기 1번 → 명단에도 대기 1번', async () => { await cal(); if (kstDate(7).slice(0, 7) !== kstDate(0).slice(0, 7)) await label('다음 달').tap(); await btn(/정원 마감/).tap(); await btn('대기 신청').tap(); await see('대기 1번'); await label('경기 안내 참석 명단').tap(); await see('참석 현황'); await see('대기 1번'); });
    await step('매치데이 열기', async () => { await open(); await tap('20:00'); await see('경기 안내'); await btn('매치데이 열기').tap(); await see('팀 나누기'); });
  }],
  '팀장-만들기': ['?role=admin', async ({ cal, newMatch, p, t, btn, tap, see, gone, open, step, label, shut }) => {
    const place = () => p.getByLabel('구장명 또는 주소'); const save = () => tap('경기 만들고 알림 보내기');
    await step('구장 없이 저장하면 막고 알려 줌', async () => { await newMatch(); await save(); await see("구장을 입력하거나 '장소 미정'을 골라 주세요"); });
    await step('대외전인데 상대 이름이 없으면 막음', async () => { await tap(/^최근 이용한/); await tap('대외전'); await save(); await see('대외전은 상대 팀 이름이 필요해요'); await tap('자체전'); });
    await step('날짜 시트 (달력)', async () => { const d = new Date(`${kstDate(3)}T12:00:00+09:00`); await btn(/^날짜, /).tap(); await see('오늘'); await p.waitForTimeout(600); if (d.getMonth() !== new Date(`${kstDate(2)}T12:00:00+09:00`).getMonth()) await label('다음 달').tap(); await (await p.getByRole('button', { name: new RegExp(`^${d.getMonth() + 1}월 ${d.getDate()}일 `) }).filter({ visible: true }).last()).tap(); await btn('확인').tap(); await see(kstDate(3).replaceAll('-', '.')); });
    await step('시작 시간 시트 (휠을 돌려 바꾸기)', async () => { await p.waitForTimeout(400); await btn(/^시작 시간, /).tap(); await p.waitForTimeout(700); await p.evaluate(() => { const w = [...document.querySelectorAll('div')].filter((e) => e.scrollHeight > 600 && e.clientHeight === 132 && e.getBoundingClientRect().top < innerHeight)[0]; w.scrollTop = 44 * 13; }); await p.waitForTimeout(500); await btn('확인').tap(); await see('19:00'); });
    await step('투표 마감 2일 전 · 직접 설정 · 마감 없이 받기', async () => { await p.waitForTimeout(400); await tap('2일 전'); await see(/23:59에 마감해요$/); await tap('직접 설정'); await btn(/^직접 마감 설정, /).tap(); await see('마감 없이 받기'); await p.waitForTimeout(600); await tap('마감 없이 받기'); await see('마감 없음'); await p.waitForTimeout(400); await tap('1일 전'); });
    await step('구장 찾기: 검색 → 구장 정보 → 선택', async () => { await label('구장 찾기').tap(); await see('구장 목록'); await p.waitForTimeout(500); await p.getByLabel('구장명 검색').fill('왕십리'); await tap('왕십리 풋살장'); await see('이 구장으로 선택'); await see('6 vs 6'); await p.waitForTimeout(600); await tap('이 구장으로 선택'); await p.waitForTimeout(900); if ((await place().inputValue()) !== '왕십리 풋살장') throw new Error(await place().inputValue()); });
    await step('구장 찾기: 없는 이름은 결과 없음', async () => { await label('구장 찾기').tap(); await see('구장 목록'); await p.waitForTimeout(500); await p.getByLabel('구장명 검색').fill('zzz'); await see('검색 결과가 없어요.'); });
    await step('구장 찾기: 자주 가는 구장 바로 선택', async () => { await p.getByLabel('구장명 검색').fill(''); await see('HOME GROUND'); await tap('이 구장 선택'); await p.waitForTimeout(900); if ((await place().inputValue()) !== '잠실 풋살파크 A구장') throw new Error(await place().inputValue()); });
    await step('만들기 → 그날 일정에 보임 · 새로고침 후 유지 · 저장한 대관비가 예약에 들어감', async () => { await save(); await see('경기를 만들었어요'); await btn(/19:00, 자체전, 잠실/).tap(); await see('대관비 150,000원', false); await open(); await cal(); await btn(/19:00, 자체전, 잠실/).tap(); await see('경기 안내'); });
    await step('구장 찾기에서 장소 미정으로 진행 + 대외전', async () => { await open(); await newMatch(); await tap('대외전'); await p.getByLabel('상대 팀 이름').fill('한강 FC'); await label('구장 찾기').tap(); await p.waitForTimeout(700); await tap('장소 미정으로 진행'); await p.waitForTimeout(700); await save(); await see('경기를 만들었어요'); await btn(/대외전 vs 한강 FC, 장소 미정/).tap(); await see('장소 미정 · 눌러서 구장을 정해 주세요'); });
    await step('장소 미정 경기 → 구장 정하기', async () => { await tap('장소 미정 · 눌러서 구장을 정해 주세요'); await see('수정하고 알림 보내기'); await label('장소 미정').tap(); await place().fill('손으로 쓴 구장'); await tap('수정하고 알림 보내기'); await see('경기를 수정했어요'); await see('경기 안내'); await see('손으로 쓴 구장'); });
    await step('마감이 이미 지난 경우 시작까지 받음(투표가 열려 있음)', async () => { await open(); await cal(); await label('오늘로 이동').tap(); await tap('한 달 보기'); await label('다음 달').tap(); await label('이전 달').tap(); await btn('경기 만들기').tap(); await see('경기 만들고 알림 보내기'); await p.waitForTimeout(500); await tap(/^최근 이용한/); await btn(/^날짜, /).tap(); await p.waitForTimeout(700); const d = new Date(`${kstDate(1)}T12:00:00+09:00`); if (d.getMonth() !== new Date(`${kstDate(2)}T12:00:00+09:00`).getMonth()) await label('이전 달').tap(); await p.getByRole('button', { name: new RegExp(`^${d.getMonth() + 1}월 ${d.getDate()}일 `) }).filter({ visible: true }).last().tap(); await btn('확인').tap(); await p.waitForTimeout(500); await tap('2일 전'); await see(/이미 지나서 경기 시작.*까지 받아요/); await save(); await see('경기를 만들었어요'); await btn(/투표하기, 참석 0명/).tap(); await btn('참석').tap(); await see('참석으로 바꿨어요'); });
  }],
  '위치허용': ['?role=admin', async ({ newMatch, p, see, label, step }) => {
    await step('위치를 허용하면 내 주변 구장이 가까운 순으로', async () => { await newMatch(); await label('구장 찾기').tap(); await see(/^서울 송파구 올림픽로 25 · 0\.\dkm$/); await see('강남 실내풋살장'); });
  }, async ({ ctx }) => { await ctx.grantPermissions(['geolocation']); await ctx.setGeolocation({ latitude: 37.516, longitude: 127.075 }); }],
  '위치거부': ['?role=admin', async ({ newMatch, p, see, tap, label, step }) => {
    await step('위치를 거부해도 저장·최근 구장과 검색은 됨', async () => { await newMatch(); await label('구장 찾기').tap(); await see(/위치를 허용하면|현재 위치를 가져오지/); await see('HOME GROUND'); await p.getByLabel('구장명 검색').fill('강남'); await see('강남 실내풋살장'); });
  }],
  // 폰에 남은 예전 예시 데이터(판 번호가 다름)와 예전 매치데이 기록을 넣고 연다. old.json 이 있으면 예전 화면에서 실제로 떠 온 저장소를 쓴다
  '예전데이터': ['?role=admin', async ({ p, t, btn, tap, see, tab, open, step, cal, label }) => {
    const file = path.join(home, 'old.json');
    const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : Object.fromEntries(['admin', 'member', 'admin-today', 'member-today'].flatMap((v) => [[`kickday-preview:${v}`, '{"v":1,"t":{"matches":[]}}'], [`matchday:local:u1:t1:${v}-g1`, '{"goals":[],"timer":{"broken":1}}']]));
    for (const q of ['?role=admin', '?role=member', '?role=admin&today=1', '?role=member&today=1'])
      await step(`예전 저장소로 ${q} 열기 → 새 예시 데이터로 홈·상세·일정·팀·정산·매치데이`, async () => {
        await p.evaluate((o) => { localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, old);
        await open(q); await see('성수 하이파이브 2구장'); await p.waitForTimeout(500);
        const left = await p.evaluate((v) => [JSON.parse(localStorage.getItem(`kickday-preview:${v}`)).v, Object.keys(localStorage).filter((k) => k.startsWith('matchday:') && k.includes(`:${v}-g`)).length], q.slice(6).replace('&today=1', '-today'));
        if (left[0] !== 8 || left[1]) throw new Error(`남은 것 ${left}`);
        if (!q.includes('today')) { await btn('참석').tap(); await see('참석으로 저장했어요.', false); } await tap(/^(20|09):00$/); await see('경기 안내'); await label('뒤로 가기').tap(); await cal(); await tab('팀'); await see('팀 공지'); await tab('정산'); await see(/^(1인 부담액|송금 방법 보기)$/); await tab('홈'); await btn('매치데이').tap(); await see(q.includes('today') ? /^체크인/ : '오늘은 경기가 없어요'); });
  }],
  '팀장-팀': ['?role=admin', async ({ team, p, t, btn, tap, see, tab, open, step, label, shut, dialogs }) => {
    await team();
    const search = (name) => p.getByLabel(name, { exact: true }).filter({ visible: true });
    const skill = (n) => p.getByRole('tab', { name: n, exact: true }).filter({ visible: true });
    const off = async () => { await p.touchscreen.tap(196, 40); await t('역할').first().waitFor({ state: 'hidden' }); await p.waitForTimeout(200); };
    await step('팀 홈: 이름·지역·인원·초대 코드, 멤버 5명 미리보기', async () => { await see('킥데이 FC'); await see('서울 송파구 · 멤버 12명'); await see('SAMPLE-01'); await label('김범준, 나, 팀장').waitFor(); const n = await p.getByRole('button', { name: /, (팀장|멤버)$/ }).filter({ visible: true }).count(); if (n !== 5) throw new Error(`${n}명 보임`); });
    await step('팀 홈 이름 검색 → 없는 이름 → 지우기', async () => { await search('멤버 이름 검색').fill('한도'); await label('한도현, 멤버').waitFor(); await search('멤버 이름 검색').fill('없는이름'); await see('일치하는 멤버가 없어요.'); await label('검색어 지우기').tap(); await label('김범준, 나, 팀장').waitFor(); });
    await step('팀원 초대 → 코드 복사 → 닫기', async () => { await btn('팀원 초대').tap(); await see('TEAM INVITE'); await p.waitForTimeout(500); await tap('코드 복사'); await see('초대 코드를 복사했어요'); await label('팀원 초대 닫기').tap(); await shut('TEAM INVITE'); });
    await step('멤버 관리: 전체 12명, 검색 결과, 없는 이름 화면, 닫기', async () => { await label('팀 멤버 관리').tap(); await see('멤버 관리'); await see(/^전체 멤버\s*12$/); await p.waitForTimeout(600); await search('멤버 검색').fill('한'); await see('검색 결과'); await label('한도현, 멤버').waitFor(); await label('한승우, 멤버').waitFor(); if (await label('이서준, 멤버').count()) throw new Error('다른 사람이 보임'); await search('멤버 검색').fill('없는이름'); await see('다른 이름으로 찾아보세요'); await tap('검색어 지우기'); await see(/^전체 멤버\s*12$/); await search('멤버 검색').fill('이'); await label('검색 닫기').tap(); await see('멤버 관리'); });
    await step('멤버 정보: 역할·다음 경기 응답, 나에게는 내보내기 없음', async () => { await label('김범준, 나, 팀장').tap(); await see('팀장 · 나'); await see('미응답'); await p.waitForTimeout(400); if (await t('팀에서 내보내기').count()) throw new Error('나를 내보내기가 보임'); await off(); });
    await step('실력 바꾸기 → 새로고침해도 남음', async () => { await label('한승우, 멤버').tap(); await see('실력'); await p.waitForTimeout(400); if ((await skill('상').getAttribute('aria-selected')) !== 'true') throw new Error('처음 값이 상이 아님'); await skill('하').tap(); await p.waitForTimeout(500); await open(); await team(); await label('팀 멤버 관리').tap(); await label('한승우, 멤버').tap(); await see('실력'); await p.waitForTimeout(400); if ((await skill('하').getAttribute('aria-selected')) !== 'true') throw new Error('안 남음'); });
    await step('팀장으로 지정 → 팀원으로 변경 (한 번씩 물음)', async () => { await tap('팀장으로 지정'); await see('한승우님을 팀장으로 지정했어요'); await p.waitForTimeout(600); await label('한승우, 팀장').tap(); await see('팀원으로 변경'); await p.waitForTimeout(400); await tap('팀원으로 변경'); await see('한승우님을 팀원으로 바꿨어요'); await label('한승우, 멤버').waitFor(); if (dialogs.filter((d) => /팀장으로 지정할까요|팀원으로 바꿀까요/.test(d)).length !== 2) throw new Error('묻지 않음'); });
    await step('내보내기: 끝나지 않은 정산이 있으면 막힘', async () => { await p.waitForTimeout(600); await label('한승우, 멤버').tap(); await see('팀에서 내보내기'); await p.waitForTimeout(400); const n = dialogs.length; await tap('팀에서 내보내기'); await see('진행 중인 정산 1건에 이 멤버의 납부 기록이 있어요. 지금 내보내면 그 기록이 사라져요. 정산을 먼저 완료한 뒤 내보내 주세요.'); if (dialogs.length !== n) throw new Error('확인 창이 뜸'); await off(); await see(/^전체 멤버\s*12$/); });
    await step('내보내기: 정산 기록이 없는 사람 → 11명, 새로고침해도 유지', async () => { await label('한도현, 멤버').tap(); await see('팀에서 내보내기'); await p.waitForTimeout(400); await tap('팀에서 내보내기'); await see('한도현님을 내보냈어요'); if (!dialogs.at(-1).includes('지워져요: 참석 투표') || dialogs.at(-1).includes('납부 기록')) throw new Error(dialogs.at(-1)); await see(/^전체 멤버\s*11$/); await open(); await team(); await see('서울 송파구 · 멤버 11명'); });
    await step('내보내기: 입금 확인까지 끝났어도 진행 중 정산에 기록이 있으면 막힘', async () => { await label('팀 멤버 관리').tap(); await p.waitForTimeout(600); await label('김민준, 멤버').tap(); await see('팀에서 내보내기'); await p.waitForTimeout(400); const n = dialogs.length; await tap('팀에서 내보내기'); await see(/^진행 중인 정산 1건에 이 멤버의 납부 기록이 있어요/); if (dialogs.length !== n) throw new Error('확인 창이 뜸'); });
    await step('내보내기: 정산이 모두 끝난 뒤 → 지워질 납부 기록을 알림', async () => { await p.evaluate(() => { const k = 'kickday-preview:admin', d = JSON.parse(localStorage.getItem(k)); Object.assign(d.t.settlements.find((x) => x.id === 's1'), { status: 'done', completed_at: new Date().toISOString() }); localStorage.setItem(k, JSON.stringify(d)); }); await open(); await team(); await label('팀 멤버 관리').tap(); await p.waitForTimeout(600); await label('김민준, 멤버').tap(); await see('팀에서 내보내기'); await p.waitForTimeout(400); await tap('팀에서 내보내기'); await see('김민준님을 내보냈어요'); if (!dialogs.at(-1).includes('지난 정산의 납부 기록 4건') || !dialogs.at(-1).includes('낸 사람 목록에서는 빠져요')) throw new Error(dialogs.at(-1)); });
  }],
  '팀장-공지투표': ['?role=admin', async ({ team, p, t, btn, tap, see, gone, tab, open, step, label, shut, dialogs }) => {
    const box = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true });
    await team(); await label('팀 공지 전체 보기').tap();
    await step('공지사항: 고정 공지·투표·지난 공지', async () => { await see('고정 공지'); await see('8명 참여 · 투표 중'); await see('6명 참여 · 마감'); await see('구장비 안내'); await p.waitForTimeout(600); });
    await step('빈 공지는 안내 → 공지 쓰기', async () => { await label('공지 작성').tap(); await see('상단에 고정'); await p.waitForTimeout(500); await tap('공지 등록'); await see('제목을 입력해 주세요.'); await box('제목').fill('확인용 공지'); await box('내용').fill('본문입니다'); await tap('공지 등록'); await shut('상단에 고정'); await see('확인용 공지'); });
    await step('쓰다가 닫으면 물어봄', async () => { await label('공지 작성').tap(); await see('상단에 고정'); await p.waitForTimeout(500); await box('제목').fill('쓰던 글'); await label('공지 작성 닫기').tap(); await shut('상단에 고정'); if (!dialogs.some((d) => d.includes('쓰던 내용이 사라져요'))) throw new Error('묻지 않음'); });
    await step('공지 열기 → 수정(고정 켜기) → 새로고침해도 남음', async () => { await tap('확인용 공지'); await see('본문입니다'); await p.waitForTimeout(600); await label('공지 수정').tap(); await see('상단에 고정'); await p.waitForTimeout(500); await box('제목').fill('고친 공지'); await tap('상단에 고정'); await tap('수정 내용 저장'); await see('공지를 수정했어요'); await see('고정 공지'); await see('고친 공지'); await open(); await team(); await tap('고친 공지'); await see('본문입니다'); });
    await step('다른 공지로 이동 → 공지 삭제 → 새로고침해도 없음', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); await p.waitForTimeout(500); await label('공지 수정').tap(); await see('공지 삭제'); await p.waitForTimeout(500); await tap('공지 삭제'); await see('공지를 삭제했어요'); await open(); await team(); await label('팀 공지 전체 보기').tap(); await see('고친 공지'); await gone('토요일은 흰색 상의 챙겨 주세요'); });
    await step('투표 만들기: 같은 선택지 안내, 선택지 추가·빼기, 마감 정하기', async () => { await label('팀 투표 투표 만들기').tap(); await see('선택지 추가'); await p.waitForTimeout(500); await box('질문').fill('유니폼 색?'); await box('선택지 1').fill('흰색'); await box('선택지 2').fill('흰색'); await tap('선택지 추가'); await box('선택지 3').fill('검정'); await tap('투표 만들기'); await see('같은 선택지가 있어요. 다르게 적어 주세요.'); await label('선택지 2 빼기').tap(); await tap('직접 설정'); await see('투표 마감'); await p.waitForTimeout(600); await btn('확인').tap(); await btn(/^마감 시각, /).tap(); await see('투표 마감'); await p.waitForTimeout(600); await btn('확인').tap(); await p.waitForTimeout(500); await tap('투표 만들기'); await see('투표를 만들었어요'); await see('유니폼 색?'); await see('0명 참여 · 투표 중'); });
    await step('투표하기 → 바꾸기 → 새로고침해도 남음', async () => { await p.waitForTimeout(500); await tap('유니폼 색?'); await p.waitForTimeout(600); /* 시트가 다 올라온 뒤 */ await label('흰색, 0표').tap(); await tap('투표 완료'); await see('투표했어요'); await see('1명 참여 · 투표 중'); await p.waitForTimeout(500); await tap('유니폼 색?'); await p.waitForTimeout(600); /* 시트가 다 올라온 뒤 */ await label('검정, 0표').tap(); await tap('투표 바꾸기'); await see('투표를 바꿨어요'); await open(); await team(); await label('팀 공지 전체 보기').tap(); await p.waitForTimeout(600); await tap('유니폼 색?'); await p.waitForTimeout(600); /* 시트가 다 올라온 뒤 */ await label('검정, 1표').waitFor(); await label('흰색, 0표').waitFor(); await p.waitForTimeout(400); });
    await step('투표 삭제', async () => { await tap('투표 삭제'); await see('투표를 삭제했어요'); await gone('유니폼 색?'); });
    const swipe = (text) => p.getByText(text, { exact: true }).filter({ visible: true }).last().evaluate(async (e) => { const r = e.getBoundingClientRect(); const y = r.y + r.height / 2; const fire = (type, x) => { const o = { identifier: 1, target: e, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y, force: 1 }; const on = type === 'touchend' ? [] : [o]; e.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: on, targetTouches: on, changedTouches: [o] })); }; fire('touchstart', 300); for (let x = 290; x >= 60; x -= 15) { fire('touchmove', x); await new Promise((k) => setTimeout(k, 12)); } fire('touchend', 60); });
    const dinner = '연말 회식 언제가 좋을까요?';
    await step('투표를 밀어서 삭제 → 되돌리기 → 그대로 남음', async () => { await p.waitForTimeout(500); await swipe(dinner); await see('투표를 삭제했어요'); await gone(dinner); await tap('되돌리기'); await see(dinner); await p.waitForTimeout(4500); await see(dinner); await open(); await team(); await label('팀 공지 전체 보기').tap(); await see(dinner); });
    await step('투표를 밀어서 삭제하고 화면을 떠나도 되돌리기를 누를 수 있음', async () => { await p.waitForTimeout(600); await swipe(dinner); await see('투표를 삭제했어요'); await label('뒤로 가기').tap(); await p.waitForTimeout(600); await tap('되돌리기'); await gone('투표를 삭제했어요'); await label('팀 공지 전체 보기').tap(); await see(dinner); });
    await step('밀어서 삭제하고 떠난 뒤 4초가 지나면 삭제됨', async () => { await p.waitForTimeout(600); await swipe(dinner); await see('투표를 삭제했어요'); await label('뒤로 가기').tap(); await gone('투표를 삭제했어요'); await p.waitForTimeout(500); await open(); await team(); await label('팀 공지 전체 보기').tap(); await see('6명 참여 · 마감'); await gone(dinner); });
    await step('마감된 투표는 결과만', async () => { await p.waitForTimeout(500); await tap('새 조끼는 무슨 색이 좋을까요?'); await see('6명 참여 · 마감된 투표예요'); await label('주황, 4표').waitFor(); if (await t('투표 완료').count()) throw new Error('투표 버튼이 보임'); });
  }],
  '팀장-설정': ['?role=admin', async ({ team, p, btn, tap, see, tab, open, step, label, shut, dialogs }) => {
    const box = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true });
    const enter = async () => { await team(); await label('팀 설정').tap(); await see('변경 사항 저장'); await p.waitForTimeout(600); };
    await enter();
    await step('활동 지역: 경기한 지역 목록 → 없는 지역 → 검색해 고르기', async () => { await btn('주 활동 지역, 서울 송파구').tap(); await see('우리 팀이 경기한 지역'); await see('서울 성동구'); await p.waitForTimeout(600); await box('활동 지역').fill('없는지역'); await see('일치하는 지역이 없어요.'); await box('활동 지역').fill('성남'); await tap('경기 성남시 분당구'); await see('활동 지역을 경기 성남시 분당구로 바꿨어요'); await p.waitForTimeout(500); await btn('주 활동 지역, 경기 성남시 분당구').tap(); await see('현재 활동 지역'); await see('경기 성남시 분당구'); await p.waitForTimeout(500); await label('뒤로 가기').tap(); await see('변경 사항 저장'); await p.waitForTimeout(600); });
    await step('바뀐 것 없이 저장 → 안내', async () => { await tap('변경 사항 저장'); await see('바뀐 내용이 없어요'); });
    await step('정기 경기: 요일·정원 바꾸기', async () => { await see('매주 토요일 20:00 · 10명'); await tap('정기 경기'); await see('이대로 정하기'); await p.waitForTimeout(500); await label('수요일').tap(); await box('정원 (명)').fill('1'); await tap('이대로 정하기'); await see('정원은 2명부터 99명까지 적어 주세요.'); await box('정원 (명)').fill('12'); await tap('이대로 정하기'); await shut('이대로 정하기'); await see('매주 수·토요일 20:00 · 12명'); });
    await step('팀 이름까지 바꿔 저장 → 새로고침해도 남음', async () => { await box('팀 이름').fill('킥데이 유나이티드'); await tap('변경 사항 저장'); await see('팀 설정을 저장했어요'); await see('킥데이 유나이티드'); await see('경기 성남시 분당구 · 멤버 12명'); await open(); await enter(); if ((await box('팀 이름').inputValue()) !== '킥데이 유나이티드') throw new Error('이름이 안 남음'); await see('매주 수·토요일 20:00 · 12명'); });
    await step('저장하지 않고 나가면 물어봄', async () => { await box('팀 이름').fill('안 저장할 이름'); await label('뒤로 가기').tap(); await see('킥데이 유나이티드'); if (!dialogs.some((d) => d.includes('바꾼 내용이 저장되지 않아요'))) throw new Error('묻지 않음'); });
    await step('초대 코드 · 멤버와 역할 · 입금 계좌로 이동', async () => { await p.waitForTimeout(600); await enter(); await tap('초대 코드'); await see('TEAM INVITE'); await p.waitForTimeout(500); await label('팀원 초대 닫기').tap(); await shut('TEAM INVITE'); await tap('멤버와 역할'); await see('멤버 관리'); await p.waitForTimeout(600); await label('뒤로 가기').tap(); await see('변경 사항 저장'); await p.waitForTimeout(600); await tap('입금 계좌'); await see('입금받을 계좌를 확인해 주세요'); await p.waitForTimeout(600); await label('뒤로 가기').tap(); await see('변경 사항 저장'); await p.waitForTimeout(600); });
    await step('정기 경기 → 이 시간으로 경기 만들기', async () => { await tap('정기 경기'); await see('이대로 정하기'); await p.waitForTimeout(500); await tap('이 시간으로 경기 만들기'); await see('경기 만들고 알림 보내기'); await see('20:00'); });
  }],
  '올림차액': ['?role=admin', async ({ pay, p, btn, tap, see, tab, step, label, shut }) => {
    await pay();
    await step('140,000원 ÷ 9명: 만들 때와 만든 뒤 40원 더 모임 안내', async () => { await btn('새 정산').tap(); await see('정산 대상'); await p.waitForTimeout(600); await p.getByLabel('총 금액 (원)', { exact: true }).filter({ visible: true }).fill('140000'); await tap('경기 참석자 전원'); await see('10명으로 나누기'); await p.waitForTimeout(500); await label('한승우').tap(); await tap('9명으로 나누기'); await shut('9명으로 나누기'); await see('15,560원'); await see('10원 단위로 올려서 모두 140,040원, 40원이 더 모여요.'); await tap('정산 요청하기'); await see('정산을 만들었어요. 8명에게 알림을 보냈어요'); await see('10원 단위로 올려 40원이 더 모여요'); await see('총 140,000원 중 입금 확인'); });
  }],
  // 계좌는 예시 번호(000-…)만 쓴다
  '팀장-정산': ['?role=admin', async ({ pay, p, t, btn, tap, see, gone, tab, open, step, label, shut, dialogs }) => {
    await pay();
    const seg = (n) => vis1(p, 'tab', n).tap();
    await step('진행 카드: 모인 금액·완료 인원·비율', async () => { await see('60,000원'); await see('4명 완료 · 전체 10명'); await see('40%'); });
    await step('정산 계좌 시트 → 번호 복사 → 닫기', async () => { await tap('정산 계좌'); await see('000-0000-0000'); await tap('계좌번호 복사'); await see('계좌번호를 복사했어요'); await p.waitForTimeout(500); await p.touchscreen.tap(196, 60); await shut('000-0000-0000'); });
    await step('납부 현황 전환: 미납·완료·확인 대기', async () => { await seg('미납 4'); await see('한승우'); await seg('완료 4'); await see('김민준'); await seg('확인 대기 2'); await see('조현우'); });
    await step('한 명 입금 확인 → 50%', async () => { await label('조현우 입금 확인').tap(); await see('조현우님 입금을 확인했어요'); await see('50%'); await see('5명 완료 · 전체 10명'); });
    await step('입금 확인 되돌리기(한 번 물음) → 확인 대기로, 다시 확인', async () => { await seg('완료 5'); await label('조현우 입금 확인 되돌리기').tap(); await see('조현우님 입금 확인을 되돌렸어요'); if (!dialogs.some((d) => d.includes('확인 대기로 돌아가요'))) throw new Error('묻지 않음'); await see('40%'); await open(); await pay(); await see('40%'); await seg('확인 대기 2'); await label('조현우 입금 확인').tap(); await see('50%'); });
    await step('미납자 알림', async () => { await tap('미납 4명에게만 알림 보내기'); await see('4명에게 알림을 보냈어요'); await see('미납자에게 알림을 보냈어요'); });
    await step('송금 표시가 없는 사람 납부 처리는 한 번 더 물음', async () => { await seg('미납 4'); await label('한승우 납부 처리').tap(); await see('한승우님 입금을 확인했어요'); if (!dialogs.some((d) => d.includes('한승우님은 아직'))) throw new Error('묻지 않음'); await see('60%'); });
    await step('송금 표시가 없던 사람은 되돌리면 미납으로', async () => { await seg('완료 6'); await label('한승우 입금 확인 되돌리기').tap(); await see('한승우님 입금 확인을 되돌렸어요'); if (!dialogs.some((d) => d.includes('미납으로 돌아가요'))) throw new Error('묻지 않음'); await seg('미납 4'); await label('한승우 납부 처리').tap(); await see('60%'); });
    await step('새로고침해도 입금 확인이 남음', async () => { await open(); await pay(); await see('60%'); });
    await step('모두 납부 → 정산 완료 → 정산 없음 화면', async () => { await label('박도윤 입금 확인').tap(); await see('70%'); for (const [n, v] of [['김범준', 80], ['정지우', 90], ['윤서진', 100]]) { await label(`${n} 납부 처리`).tap(); await see(`${v}%`); } await tap('정산 완료'); await see('정산을 완료했어요. 지난 내역에서 볼 수 있어요'); await see('진행 중인 정산이 없어요'); });
    await step('지난 내역 4건(방금 끝낸 것 포함) → 뒤로', async () => { await tap('지난 내역'); await see('완료된 정산 4건'); await see('590,000원'); await label('뒤로 가기').tap(); await see('진행 중인 정산이 없어요'); });
    await step('새로고침해도 완료가 남음', async () => { await open(); await tab('정산'); await see('1인 부담액'); await see('정산할 경기'); if (await t('입금 확인 중인 정산').count()) throw new Error('진행 중으로 남음'); });
  }],
  '팀장-정산만들기': ['?role=admin', async ({ pay, p, btn, tap, see, gone, tab, open, step, label, shut }) => {
    await pay();
    const total = () => p.getByLabel('총 금액 (원)', { exact: true }).filter({ visible: true });
    const save = () => tap('정산 요청하기');
    await step('입금 표시한 2명 한꺼번에 확인', async () => { await tap('2명 모두 입금 확인'); await see('2명 입금을 확인했어요'); await see('60%'); });
    await step('새 정산 → 적어 둔 구장비가 채워짐, 금액을 지우고 누르면 안내', async () => { await btn('새 정산').tap(); await see('정산 대상'); await p.waitForTimeout(600); if ((await total().inputValue()).replace(/\D/g, '') !== '150000') throw new Error(`금액 ${await total().inputValue()}`); await total().fill(''); await save(); await see('총 금액을 입력해 주세요'); });
    await step('다른 경기 고르기', async () => { const d = (n) => { const x = new Date(`${kstDate(n)}T12:00:00+09:00`); return `${x.getMonth() + 1}월 ${x.getDate()}일`; }; await label('다른 경기 고르기').tap(); await see(/^1[89]일 지났어요$/); await p.waitForTimeout(500); await tap(/^1[89]일 지났어요$/); await shut('19일 지났어요'); await see(new RegExp(`^${d(-19)}.*자체전$`)); await label('다른 경기 고르기').tap(); await p.waitForTimeout(500); await tap(/^[45]일 지났어요$/); await see(new RegExp(`^${d(-5)}.*자체전$`)); await p.waitForTimeout(500); });
    await step('1인당 금액 · 대상에서 한 명 빼기', async () => { await total().fill('90000'); await see('9,000원'); await tap('경기 참석자 전원'); await see('10명으로 나누기'); await p.waitForTimeout(500); await label('한승우').tap(); await tap('9명으로 나누기'); await shut('9명으로 나누기'); await see('참석자 10명 중 9명'); await see('10,000원'); });
    await step('계좌 등록 → 은행 고르기(목록) → 저장 → 만들던 값 유지', async () => {
      await tap('입금 계좌'); await see('입금받을 계좌를 확인해 주세요'); await p.waitForTimeout(600); await tap('킥데이은행'); await see('은행 목록'); await p.waitForTimeout(500); await btn('토스뱅크').tap(); await shut('은행 목록'); await see('토스뱅크');
      await p.getByLabel('계좌번호', { exact: true }).fill('000-1111-0000'); await p.getByLabel('예금주', { exact: true }).fill('예시 예금주'); await tap('계좌 저장하고 돌아가기'); await see('계좌를 저장했어요'); await see('토스뱅크 000-1111-0000'); await see('10,000원'); });
    await step('은행 검색 · 직접 입력 · 짧은 번호 안내', async () => {
      await p.waitForTimeout(600); await tap('입금 계좌'); await see('입금받을 계좌를 확인해 주세요'); await p.waitForTimeout(600); await tap('토스뱅크'); await see('은행 목록'); await p.waitForTimeout(500); await p.getByLabel('은행 이름', { exact: true }).fill('신'); await see('신협'); await see('신한은행'); await gone('카카오뱅크');
      await p.getByLabel('은행 이름', { exact: true }).fill('예시은행'); await tap('‘예시은행’ 직접 입력'); await shut('은행 목록'); await see('예시은행'); const no = p.getByLabel('계좌번호', { exact: true }); await no.fill('000'); await tap('계좌 저장하고 돌아가기'); await see('계좌번호를 확인해 주세요'); await no.fill('000-2222-0000'); await tap('계좌 저장하고 돌아가기'); await see('예시은행 000-2222-0000'); await p.waitForTimeout(600); });
    await step('정산 요청 → 새 정산이 열리고 앞 정산도 남음', async () => { await save(); await see('정산을 만들었어요. 8명에게 알림을 보냈어요'); await see('0명 완료 · 전체 9명'); await see('다른 진행 중 정산'); await see(/^150,000원 · 확인 전 4명$/); });
    await step('다른 진행 중 정산으로 바꾸기', async () => { await tap(/^150,000원 · 확인 전 4명$/); await see('6명 완료 · 전체 10명'); await see(/^90,000원 · 확인 전 9명$/); });
    await step('앞 정산의 계좌는 그대로', async () => { await tap('정산 계좌'); await see('000-0000-0000'); await p.waitForTimeout(500); await tap('다음 정산 계좌 바꾸기'); await see('입금받을 계좌를 확인해 주세요'); await see('예시은행'); await label('뒤로 가기').tap(); await see('납부 현황'); });
    await step('새로고침해도 두 정산이 남음', async () => { await open(); await pay(); await see('0명 완료 · 전체 9명'); await see('다른 진행 중 정산'); });
    await step('정산할 경기 → 정산 없이 끝내기', async () => { await tap(/^참석 10명 · /); await see('정산 대상'); await p.waitForTimeout(600); await tap('정산 없이 끝내기'); await see('정산 없이 끝냈어요'); await gone('정산할 경기'); await btn('새 정산').tap(); await see('정산할 경기가 없어요'); });
  }],
  '매치데이-전': ['?role=admin', async ({ p, t, btn, tap, see, gone, step, label }) => {
    await btn('매치데이').tap();
    await step('44 경기 없는 날 → 다음 경기 확인 → 매치데이 열기', async () => { await see('오늘은 경기가 없어요'); await see(/^다음 경기는 .*요일이에요\.$/); await see('예정 경기'); await tap('다음 경기 확인'); await see('경기 안내'); await p.waitForTimeout(500); await btn('매치데이 열기').tap(); await see('경기 당일이 되면 여기서 경기를 시작할 수 있어요.'); if (await t(/^경기 시작/).count()) throw new Error('시작 버튼이 보임'); });
    const side = (n) => p.getByLabel(new RegExp(`^[A-C]팀 ${n}$`)).filter({ visible: true }).first().getAttribute('aria-label').then((x) => x[0]);
    const other = (g) => (g === 'A' ? 'B' : 'A');
    await step('38 팀 나누기 → 두 선수 맞바꾸기 → 다른 팀으로 옮기기', async () => {
      await tap('팀 나누기'); await see('다시 섞기'); await see('선수 두 명을 차례로 누르면 자리가 바뀌어요.'); await p.waitForTimeout(500);
      const g = await side('이서준'); const mate = (await p.getByLabel(new RegExp(`^${other(g)}팀 `)).filter({ visible: true }).first().getAttribute('aria-label')).slice(3);
      await label(`${g}팀 이서준`).tap(); await see(/^이서준 · 실력 하 선수와 바꿀/); await p.waitForTimeout(300); await label(`${other(g)}팀 ${mate}`).tap(); await label(`${other(g)}팀 이서준`).waitFor(); await label(`${g}팀 ${mate}`).waitFor();
      await p.waitForTimeout(400); await label(`${other(g)}팀 이서준`).tap(); await tap(`${g}팀으로 옮기기`); await label(`${g}팀 이서준`).waitFor(); });
    await step('팀 추가 → 세 팀 → 없애기', async () => { await p.waitForTimeout(400); await tap('팀 추가'); await see('C팀 없애기'); await see('아직 아무도 없어요'); await p.waitForTimeout(400); await tap('C팀 없애기'); await gone('C팀 없애기'); });
  }],
  // 타이머 시작·재개·호루라기는 누르지 않는다 (CEO 지시: 음소거로도 검사하지 않음). 버튼이 보이는지만 본다
  '매치데이-당일': ['?role=admin&today=1', async ({ p, ctx, t, btn, tap, see, gone, tab, open, step, label, shut, dialogs, fromBottom, shot }) => {
    const day = async () => { await tab('홈'); await btn('매치데이').tap(); await p.waitForTimeout(600); };
    const score = async (a, b) => { for (const end = Date.now() + 5000; ; await p.waitForTimeout(100)) { const v = (await p.getByText(/^\d+$/).filter({ visible: true }).evaluateAll((l) => l.filter((e) => parseFloat(getComputedStyle(e).fontSize) >= 48).map((e) => e.innerText))).join(':'); if (v === `${a}:${b}`) return; if (Date.now() > end) throw new Error(`점수 ${v}, 기대 ${a}:${b}`); } };
    const goal = async (side, assist = true) => { await label(`${side}팀 득점 추가`).tap(); await see('누가 넣었나요?'); await p.waitForTimeout(500); const pick = (re) => p.getByRole('button', { name: re }).filter({ visible: true }).filter({ hasNotText: /추가|취소/ }); const who = (await pick(/^[가-힣]{3} 득점$/).first().innerText()).trim(); await label(`${who} 득점`).tap(); await see(`${who} 득점 · 도움을 준 선수를 고르세요.`); await p.waitForTimeout(200); let mate = null; if (assist) { mate = (await pick(/^[가-힣]{3} 도움$/).first().innerText()).trim(); await label(`${mate} 도움`).tap(); } else await label(`${who} 도움 없이 기록`).tap(); await shut('득점자 다시'); await see(`${who} 득점`); return [who, mate]; };
    await day();
    await step('38 경기 당일 편성: 경기 시작 버튼이 보임(누르지 않음), 팀 나누기', async () => { await see(/^경기 시작 · 10분$/); await see('타이머 없이 기록하기'); await tap('팀 나누기'); await see('다시 섞기'); });
    await step('체크인을 팀장이 대신 누르기 → 취소 → 다시', async () => { const box = p.getByRole('checkbox', { name: '이서준 체크인' }); const is = async (v) => { for (let i = 0; i < 40; i++) { if ((await box.getAttribute('aria-checked')) === v) return; await p.waitForTimeout(100); } throw new Error(`체크 ${v} 아님`); }; for (const v of ['true', 'false', 'true']) { await label('이서준 체크인').tap(); await is(v); await p.waitForTimeout(300); } });
    await step('타이머 없이 기록하기 → 39 기록 화면, 1쿼터 시작은 보이기만', async () => { const y = await fromBottom(() => tap('타이머 없이 기록하기')); await shot('39'); await see('1쿼터 남은 시간'); await see('10:00'); await see('시작 전'); await see('1쿼터 시작'); await see('아직 득점 기록이 없어요.'); await score(0, 0); return y; });
    let first;
    await step('득점 기록: 득점자 → 도움', async () => { first = await goal('A'); await see(`1쿼터 · 도움 ${first[1]}`); await see('1 : 0'); await score(1, 0); });
    await step('득점 기록: 같은 선수 한 번 더 = 도움 없음, 점수만 기록', async () => { await p.waitForTimeout(400); await goal('B', false); await see('1 : 1'); await p.waitForTimeout(400); await label('B팀 득점 추가').tap(); await see('누가 넣었나요?'); await p.waitForTimeout(500); await tap('점수만 기록'); await shut('누가 넣었나요?'); await see('B팀 득점'); await score(1, 2); });
    await step('득점 기록 시트에서 득점자 다시 고르기 → 닫으면 기록되지 않음', async () => { await p.waitForTimeout(400); await label('A팀 득점 추가').tap(); await see('누가 넣었나요?'); await p.waitForTimeout(500); await label(`${first[0]} 득점`).tap(); await tap('득점자 다시'); await see('누가 넣었나요?'); await p.touchscreen.tap(196, 40); await shut('누가 넣었나요?'); await score(1, 2); });
    await step('득점 취소 → 마지막 골을 묻고 지움', async () => { await p.waitForTimeout(400); await tap('득점 취소'); await gone('B팀 득점'); if (!dialogs.at(-1).includes('1쿼터 B팀 득점을 지울까요?')) throw new Error(dialogs.at(-1)); await score(1, 1); });
    await step('득점 기록에서 골라 지우기 → 새로고침해도 유지', async () => { await label(`${first[0]} 득점 지우기`).tap(); await score(0, 1); await open(); await day(); await score(0, 1); await see('득점 취소'); });
    await step('1쿼터 종료 → 2쿼터에 기록', async () => { await tap('1쿼터 종료'); await see('2쿼터 남은 시간'); if (!dialogs.at(-1).includes('1쿼터를 끝내고 2쿼터로')) throw new Error(dialogs.at(-1)); await see('2쿼터 시작'); await p.waitForTimeout(400); await goal('A'); await see(/^2쿼터 · 도움 /); await score(1, 1); });
    await step('기록 중 팀 편성 보기 → 기록으로 돌아가기', async () => { await p.waitForTimeout(400); await btn('팀 편성').tap(); await see('오늘의 팀 편성'); await see('다시 섞기'); await p.waitForTimeout(500); await tap('기록으로 돌아가기'); await shut('오늘의 팀 편성'); });
    await step('홈에서 진행 중인 경기로 돌아가기 (점수·쿼터 표시)', async () => { await tab('홈'); await see('A팀 1 : 1 B팀 · 2쿼터'); await tap('진행 중인 경기 기록하기'); await see('2쿼터 남은 시간'); });
    await step('끊긴 채 득점 → 기기에 보관 안내 → 연결되면 올라가고 새로고침해도 남음', async () => { await p.waitForTimeout(400); await ctx.setOffline(true); await goal('A', false); await see('아직 서버에 못 올린 기록 1건은 이 기기에 보관했어요. 연결되면 자동으로 올라가요.'); await score(2, 1); await ctx.setOffline(false); await tap('다시 시도').catch(() => {}); await gone('아직 서버에 못 올린 기록 1건은 이 기기에 보관했어요. 연결되면 자동으로 올라가요.'); await open(); await day(); await score(2, 1); });
    await step('43 기록 복구: 시간 조정(+1분, 멈춘 채) → 앱을 다시 열면 이어갈지 물음 → 기록 이어가기', async () => { await tap('시간 조정'); await see('쿼터 길이(분)'); await p.waitForTimeout(500); await tap('1분 추가'); await see('11:00'); await p.touchscreen.tap(196, 40); await shut('쿼터 길이(분)'); await open(); await day(); await see('기록이 중단됐어요'); await see('A팀 2 : 1 B팀'); await see('2쿼터 · 남은 시간 11:00'); await p.waitForTimeout(500); await tap('기록 이어가기'); await shut('기록이 중단됐어요'); await see('11:00'); await see('일시 정지'); await see('경기 재개'); await score(2, 1); });
    await step('경기 종료 확인 창 → 닫으면 그대로', async () => { await tap('경기 종료'); await see('경기를 종료할까요?'); await see('A팀 2 : 1 B팀'); await p.waitForTimeout(500); await p.touchscreen.tap(196, 40); await shut('경기를 종료할까요?'); await see('2쿼터 종료'); });
    await step('40 결과 확정 → 경기 결과가 맨 위부터', async () => { const y = await fromBottom(async () => { await tap('경기 종료'); await see('경기를 종료할까요?'); await p.waitForTimeout(500); await tap('결과 확정'); await see('경기를 끝냈어요'); await shut('경기를 종료할까요?'); }); await shot('40'); await see('FULL TIME'); await see('A팀 승리'); await see('2쿼터', true); await see('3골'); return y; });
    await step('점수 수정: 득점 추가 → 수정 마치기 → 무승부', async () => { const y = await fromBottom(async () => { await tap('점수 수정'); await see('수정 마치기'); }); await shot('40-수정'); if (await t(/쿼터 시작$|^경기 재개$/).count()) throw new Error('타이머 버튼이 보임'); await p.waitForTimeout(400); await goal('B', false); await score(2, 2); const z = await fromBottom(async () => { await tap('수정 마치기'); await see('무승부'); }); await see('4골'); return `수정 ${y}, 마치기 ${z}`; });
    await step('MVP 고르기 → 바꾸기', async () => { await tap('선택하기'); await see('오늘의 MVP 선택'); await p.waitForTimeout(500); await label('이서준, 0표').tap(); await see('1표 · 나는 이서준 선수를 골랐어요'); await shut('오늘의 MVP 선택'); await tap('변경'); await see('오늘의 MVP 선택'); await p.waitForTimeout(500); await label('최예준, 0표').tap(); await see('1표 · 나는 최예준 선수를 골랐어요'); await shut('오늘의 MVP 선택'); });
    await step('새로고침해도 결과·MVP 가 남음 → 이 경기 정산하기', async () => { await open(); await day(); await see('FULL TIME'); await see('무승부'); await see('1표 · 나는 최예준 선수를 골랐어요'); await tap('이 경기 정산하기'); await see(kstHour() < 20 ? '정산할 경기가 없어요' : '정산 대상'); }); // 예시 경기는 밤 8시 시작 — 앱은 시작 시각이 지난 경기만 정산한다
  }],
  '매치데이-자동종료': ['?role=admin&today=1', async ({ p, t, btn, tap, see, open, step, label, cal, shut }) => {
    const past = async () => { await cal(); const d = new Date(`${kstDate(-1)}T12:00:00+09:00`), n = new Date(`${kstDate(0)}T12:00:00+09:00`); if (d.getMonth() !== n.getMonth()) await label('이전 달').tap(); await p.getByRole('button', { name: new RegExp(`^${d.getMonth() + 1}월 ${d.getDate()}일 .*경기 있음`) }).filter({ visible: true }).first().tap(); await p.waitForTimeout(400); await btn(/^\d+월 \d+일.* 20:00, .*잠실 풋살파크/).tap(); await see('경기 안내'); await p.waitForTimeout(500); await btn('매치데이 열기').tap(); await see('경기 요약'); };
    await step('42 어제 경기 → 자동 종료 안내, 점수', async () => { await past(); await see('시작한 지 4시간이 지나 자동으로 끝났어요.'); await see('AUTO SAVE'); await see('A팀 승리'); await label('A팀 2, B팀 1').waitFor(); });
    await step('자동 종료된 경기의 점수 수정: 골 지우기', async () => { await tap('점수 수정'); await see('수정 마치기'); await p.waitForTimeout(500); await label('박도윤 득점 지우기').tap(); await p.waitForTimeout(500); await tap('수정 마치기'); await see('무승부'); await label('A팀 1, B팀 1').waitFor(); });
    await step('결과 확정하기 → 확정 뒤 새로고침해도 유지', async () => { await tap('결과 확정하기'); await see('경기를 종료할까요?'); await see('A팀 1 : 1 B팀'); await p.waitForTimeout(500); await tap('결과 확정'); await see('경기를 끝냈어요'); await see('FULL TIME'); await shut('경기를 종료할까요?'); await open(); await past(); await see('FULL TIME'); await label('A팀 1, B팀 1').waitFor(); if (await t('결과 확정하기').count()) throw new Error('확정 버튼이 남음'); });
  }],
  '팀원': ['?role=member', async ({ p, t, btn, tap, see, gone, tab, open, step, label, cal, shut }) => {
    await step('팀장 전용 버튼이 없음', async () => { if (await t('경기 만들기').count()) throw new Error('경기 만들기가 보임'); });
    await step('참석 투표 → 저장 안내 줄 → 구장 정보', async () => { await btn('참석').tap(); await see('참석으로 저장했어요.', false); await label('구장 정보 보기').tap(); await see('주차 안내'); await p.waitForTimeout(700); await btn('확인').tap(); await t('주차 안내').first().waitFor({ state: 'hidden' }); });
    await step('참석 현황에 알림 보내기 버튼이 없음', async () => { await btn('참석 명단').tap(); await see('참석 현황'); if (await p.getByText('미응답자에게 알림 보내기').count()) throw new Error('보임'); await label('뒤로 가기').tap(); await see('내 경기'); });
    await step('공지 배너 → 공지 내용', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); await open(); });
    await step('일정·상세에 팀장용 버튼이 없음', async () => { await cal(); if (await t('경기 만들기').count()) throw new Error('만들기 보임'); await btn('성수 하이파이브 2구장', false).tap(); await see('경기 안내'); if ((await label('경기 관리').count()) || (await t('구장 예약').count()) || (await t('실내로 변경').count())) throw new Error('관리 보임'); await label('뒤로 가기').tap(); });
    await step('정산 버튼 → 내 정산(팀장용 버튼 없음)', async () => { await tab('홈'); await btn('정산').tap(); await see('내 정산'); await see('입금 전'); await see('총 150,000원 · 10명 균등 분할'); for (const x of ['새 정산', '납부 현황', '정산할 경기']) if (await t(x).count()) throw new Error(`${x} 보임`); });
    await step('팀원도 지난 정산 보기 → 뒤로', async () => { await tab('홈'); await tab('정산'); await tap('지난 내역'); await see('완료된 정산 3건'); await label('뒤로 가기').tap(); await see('송금 방법 보기'); });
    await step('입금 계좌 → 번호 복사 → 닫기', async () => { await tap('킥데이은행 · 김민준'); await see('정산 계좌'); await tap('계좌번호 복사'); await see('계좌번호를 복사했어요'); await p.waitForTimeout(500); await p.touchscreen.tap(196, 60); await shut('정산 계좌'); });
    await step('송금 방법 → 송금했어요 → 확인 대기', async () => { await tap('송금 방법 보기'); await see('어떻게 송금할까요?'); await p.waitForTimeout(500); await tap('송금했어요'); await see('팀장에게 송금했다고 알렸어요'); await see('확인 대기'); await shut('어떻게 송금할까요?'); });
    await step('새로고침해도 확인 대기', async () => { await open(); await tab('정산'); await see('확인 대기'); });
    await step('송금 표시 취소 → 입금 전, 새로고침 후 유지', async () => { await tap('아직 안 보냈어요'); await see('송금 표시를 취소했어요'); await see('입금 전'); await open(); await tab('정산'); await see('입금 전'); await see('송금 방법 보기'); });
    await step('올림 차액이 있는 정산이면 팀원에게도 안내', async () => { await p.evaluate(() => { const k = 'kickday-preview:member', d = JSON.parse(localStorage.getItem(k)); Object.assign(d.t.settlements.find((x) => x.id === 's1'), { total_amount: 149950, surplus: 50 }); localStorage.setItem(k, JSON.stringify(d)); }); await open(); await tab('정산'); await see('10원 단위로 올려 50원이 더 모여요'); await see('참석자 10명'); });
    await step('팀원 마이페이지에 팀 설정 없음, 탈퇴 시트는 팀 유지', async () => { await tab('내 정보'); await see('킥데이 FC · 팀원'); await tap('프로필과 팀 설정'); await see('나의 활동'); if (await t('팀 설정').count()) throw new Error('팀 설정 보임'); await p.waitForTimeout(600); await tap('앱 설정'); await see('접근 권한'); await p.waitForTimeout(500); await tap('회원 탈퇴'); await see('팀은 그대로 남고, 멤버 목록에서 나만 빠져요.'); await p.waitForTimeout(500); await tap('계속 이용하기'); await shut('정말 탈퇴하시겠어요?'); await open(); });
    await step('우리 팀: 관리 버튼 없음, 멤버 정보만', async () => { await tab('팀'); await see('우리 팀'); await see('내 역할'); for (const x of ['팀원 초대', '초대 코드']) if (await t(x).count()) throw new Error(`${x} 보임`); if (await label('팀 설정').count()) throw new Error('설정 보임'); await label('함께 뛰는 멤버 전체 보기').tap(); await see(/^전체 멤버\s*12$/); await p.waitForTimeout(600); if (await label('팀원 초대').count()) throw new Error('초대 보임'); await label('김민준, 팀장').tap(); await see('역할'); await p.waitForTimeout(400); for (const x of ['실력', '팀에서 내보내기', '팀원으로 변경']) if (await t(x).count()) throw new Error(`${x} 보임`); await p.touchscreen.tap(196, 40); await shut('역할'); await label('뒤로 가기').tap(); await see('우리 팀'); await p.waitForTimeout(500); });
    await step('팀 투표 참여 → 새로고침해도 남음', async () => { await tap('연말 회식 언제가 좋을까요?'); await label('수요일 경기 후, 5표').tap(); if (await t('투표 삭제').count()) throw new Error('삭제 보임'); await tap('투표 완료'); await see('투표했어요'); await see('9명 참여 · 투표 중'); await open(); await tab('팀'); await see('9명 참여 · 투표 중'); });
    await step('공지 목록·상세에 쓰기·수정 버튼 없음', async () => { await label('팀 공지 전체 보기').tap(); await see('지난 공지'); if (await label('공지 작성').count() || await label('팀 투표 투표 만들기').count()) throw new Error('쓰기 보임'); await p.waitForTimeout(500); await btn('토요일은 흰색 상의 챙겨 주세요 공지 보기').tap(); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); if (await label('공지 수정').count()) throw new Error('수정 보임'); });
  }],
  '팀장-반복': ['?role=admin', async ({ cal, newMatch, p, tap, see, step, label }) => {
    await step('매주 반복 12경기 한 번에', async () => { await newMatch(); await tap(/^최근 이용한/); await tap('매주 같은 요일에 반복'); await tap('경기 만들고 알림 보내기'); await see('12경기를 만들었어요'); await see('한 달 보기'); await p.waitForTimeout(600); await cal(); await label('다음 달').tap(); await see(/^예정 경기 [4-6]$/); });
  }],
  '팀원-당일': ['?role=member&today=1', async ({ p, t, btn, tap, see, tab, open, step, label, cal }) => {
    const none = async (l) => { for (const x of l) if ((await t(x).count()) || (await p.getByLabel(x, { exact: true }).filter({ visible: true }).count())) throw new Error(`${x} 보임`); };
    await btn('매치데이').tap();
    await step('41 팀원 화면에 점수·쿼터·내 팀·득점 기록이 보임', async () => { await see('LIVE'); await label('A팀 2, B팀 1').waitFor(); await see(/^2쿼터 진행 중$/); await see('내 팀 · A팀'); await see('강하준 득점'); await see('1쿼터 · 도움 최예준'); await see('2 : 1'); });
    await step('팀원에게는 기록·시작·종료 버튼이 없음', async () => { for (const re of [/^경기 시작/, /쿼터 시작$/]) if (await t(re).count()) throw new Error(`${re} 보임`); await none(['경기 재개', '타이머 없이 기록하기', 'A팀 득점 추가', '득점 취소', '경기 종료', '시간 조정', '강하준 득점 지우기', '팀 나누기', '다시 섞기']); });
    await step('도착했어요 → 내 체크인만 바꿀 수 있음', async () => { await tap('도착했어요'); await p.waitForFunction(() => document.querySelector('[role=checkbox][aria-label="김범준 체크인"]')?.getAttribute('aria-checked') === 'true'); if (await p.getByRole('checkbox', { name: '김민준 체크인' }).isEnabled()) throw new Error('다른 사람도 눌림'); });
    await step('홈에서 진행 중인 경기 보기 (점수·쿼터 표시)', async () => { await tab('홈'); await see('A팀 2 : 1 B팀 · 2쿼터'); await tap('진행 중인 경기 보기'); await see(/^2쿼터 진행 중$/); });
    await step('서버 기록이 바뀌면(팀장이 득점) 새로고침 뒤 점수가 바뀜', async () => { await p.evaluate(() => { const k = 'kickday-preview:member-today', d = JSON.parse(localStorage.getItem(k)); const g = 'member-today-g1-q2'; d.t.match_goals.push({ ...d.t.match_goals.find((x) => x.game_id === g), id: 'added', group_label: 'B', scorer_member_id: 'm6', created_at: new Date().toISOString() }); d.t.match_game_scores.find((x) => x.game_id === g && x.group_label === 'B').score++; localStorage.setItem(k, JSON.stringify(d)); }); await open(); await btn('매치데이').tap(); await label('A팀 2, B팀 2').waitFor(); await see('조현우 득점'); });
    await step('어제 끝난 경기 결과: 팀원은 MVP 만, 수정·확정 없음', async () => { await cal(); const d = new Date(`${kstDate(-1)}T12:00:00+09:00`); if (d.getMonth() !== new Date(`${kstDate(0)}T12:00:00+09:00`).getMonth()) await label('이전 달').tap(); await p.getByRole('button', { name: new RegExp(`^${d.getMonth() + 1}월 ${d.getDate()}일 .*경기 있음`) }).filter({ visible: true }).first().tap(); await p.waitForTimeout(400); await btn(/^\d+월 \d+일.* 20:00, .*잠실 풋살파크/).tap(); await see('경기 안내'); await p.waitForTimeout(500); await btn('매치데이 열기').tap(); await see('AUTO SAVE'); await label('A팀 2, B팀 1').waitFor(); await none(['점수 수정', '결과 확정하기', '이 경기 정산하기']); await tap('선택하기'); await see('오늘의 MVP 선택'); await p.waitForTimeout(500); await label('강하준, 0표').tap(); await see('1표 · 나는 강하준 선수를 골랐어요'); });
  }],
  '처음-소개': ['?start=1', async ({ p, t, tap, see, open, step, shot }) => {
    await step('1 소개 첫 화면', async () => { await see('시작하기'); await p.waitForTimeout(2500); await shot('01'); await tap('시작하기'); });
    for (let i = 1; i <= 6; i++) await step(`${i + 1} 소개 ${i}/6`, async () => { await see(`0${i} / 06`); await p.waitForTimeout(900); await shot(`0${i + 1}`); await tap(i < 6 ? '다음' : '시작하기'); });
    await step('소개 끝 → 10 로그인', async () => { await see('이메일로 로그인'); await p.waitForTimeout(500); await shot('10'); });
    await step('새로고침하면 소개부터 다시', async () => { await open(); if (await t('이메일로 로그인').count()) throw new Error('로그인 화면이 보임'); });
    await step('건너뛰기 → 로그인', async () => { await tap('시작하기'); await see('01 / 06'); await p.waitForTimeout(400); await tap('건너뛰기'); await see('이메일로 로그인'); });
  }],
  '처음-로그인': ['?start=1', async (h) => {
    const { p, tap, see, btn, label, step, shot } = h;
    await toLogin(h);
    const field = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true });
    await step('11 이메일 로그인: 빈칸이면 안내', async () => { await tap('이메일로 로그인'); await see('다시 만나 반가워요'); await p.waitForTimeout(500); await shot('11'); await btn('로그인').tap(); await see('비밀번호를 적어 주세요'); });
    await step('맞지 않는 비밀번호 안내 (wrong@…)', async () => { await field('이메일').fill('wrong@example.com'); await field('비밀번호').fill('x'); await p.waitForTimeout(300); await btn('로그인').tap(); await see(/이메일 또는 비밀번호가 맞지 않아요/); await shot('11-틀림'); });
    await step('가입 확인이 안 끝난 이메일 안내 (unconfirmed@…)', async () => { await field('이메일').fill('unconfirmed@example.com'); await p.waitForTimeout(300); await btn('로그인').tap(); await see(/가입 확인이 끝나지 않았어요/); });
    await step("'예시로 채우기' → 로그인 → 9 권한", async () => { await tap('예시로 채우기'); await p.waitForTimeout(300); if ((await field('이메일').inputValue()) !== 'kickday@example.com') throw new Error('안 채워짐'); await btn('로그인').tap(); await see('필요한 권한을 선택해 주세요'); await p.waitForTimeout(500); await shot('09'); });
    await step('권한 켜고 킥데이 시작하기 → 17 팀 시작', async () => { for (const n of ['알림', '위치']) { const sw = p.getByRole('switch', { name: n }).filter({ visible: true }).first(); if ((await sw.getAttribute('aria-checked')) !== 'true') await sw.tap(); await p.waitForTimeout(300); } await tap('킥데이 시작하기'); await see('어떻게 시작할까요?'); });
  }],
  '처음-간편': ['?start=1', async (h) => {
    const { p, dialogs, tap, see, label, open, step, shot } = h;
    await toLogin(h);
    await step('12 간편 로그인 화면 → 취소하면 그대로', async () => { await tap('간편 로그인'); await see('어떤 계정으로 시작할까요?'); await p.waitForTimeout(500); await shot('12'); h.no = /실제 카카오/; await label('카카오로 로그인').tap(); await see(/카카오 로그인을 취소했어요/); h.no = null; });
    for (const [i, n] of ['카카오', '네이버', 'Google'].entries()) await step(`${n}: 실제 서비스로 가지 않는다고 묻고 로그인됨`, async () => { if (i) { await open(); await toLogin(h); await tap('간편 로그인'); await see('어떤 계정으로 시작할까요?'); } await p.waitForTimeout(500); await label(`${n}로 로그인`).tap(); await see('필요한 권한을 선택해 주세요'); if (!dialogs.at(-1).includes(`실제 ${n}`)) throw new Error(dialogs.at(-1)); if (h.ctx.pages().length > 1) throw new Error('새 창이 열림'); });
  }],
  '처음-가입': ['?start=1', async (h) => {
    const { p, tap, see, btn, label, step, shot } = h;
    await toLogin(h);
    await step('13 가입: 빈칸 안내, 약관 보기', async () => { await tap('이메일 회원가입'); await see('킥데이에서 만나요'); await p.waitForTimeout(500); await shot('13'); await btn('가입하고 시작하기').tap(); await see('이름을 적어 주세요'); await shot('13-빈칸'); });
    await step('14 약관 보기 → 닫기', async () => { await p.waitForTimeout(400); await tap('약관 보기'); await p.waitForTimeout(700); await shot('14'); await p.touchscreen.tap(196, 30); await p.waitForTimeout(700); });
    await step('예시로 채우고 모두 동의 → 가입 → 메일 안내', async () => { await tap('예시로 채우기'); await p.waitForTimeout(400); await p.getByRole('switch', { name: '모두 동의' }).filter({ visible: true }).first().tap(); await p.waitForTimeout(400); const mail = p.getByLabel('이메일', { exact: true }).filter({ visible: true }); await mail.fill('exists@example.com'); await btn('가입하고 시작하기').tap(); await see(/^이미 가입된 이메일이에요/); await mail.fill('kickday@example.com'); await p.waitForTimeout(300); await btn('가입하고 시작하기').tap(); await see('메일함을 확인해 주세요'); await p.waitForTimeout(400); await shot('14-메일'); });
    await step('로그인하러 가기 → 로그인', async () => { await tap('로그인하러 가기'); await see('이메일로 로그인'); });
  }],
  '처음-재설정': ['?start=1', async (h) => {
    const { p, t, tap, see, btn, step, shot } = h;
    await toLogin(h);
    await step('15 비밀번호 찾기 → 재설정 링크 받기', async () => { await tap('비밀번호 찾기'); await see('재설정 링크를 보내드려요'); await p.waitForTimeout(500); await shot('15'); await tap('예시로 채우기'); await p.waitForTimeout(300); await btn('재설정 링크 받기').tap(); await see(/^킥데이에 가입한 이메일이라면/); await p.waitForTimeout(400); await shot('15-메일'); });
    await step("16 '메일 링크 누르기' → 새 비밀번호 → 변경", async () => { await tap('메일 링크 누르기 (예시)'); await see('새 비밀번호를 정해 주세요'); await p.waitForTimeout(500); await tap('예시로 채우기'); await see('비밀번호가 일치해요'); await shot('16'); await btn('변경하고 로그인하기').tap(); await p.waitForTimeout(1500); if (await t('새 비밀번호를 정해 주세요').count()) throw new Error('안 넘어감'); await shot('16-뒤'); });
  }],
  '처음-팀만들기': ['?start=1', async (h) => {
    const { p, tap, see, tab, btn, label, step, shot } = h;
    await toTeam(h);
    await step('17 시작 방법 → 18 팀 만들기, 지역 고르기', async () => { await p.waitForTimeout(400); await shot('17'); await p.getByRole('radio', { name: /^팀 만들기/ }).filter({ visible: true }).tap(); await p.waitForTimeout(300); if (!(await p.getByLabel('팀 이름', { exact: true }).filter({ visible: true }).count())) await btn('다음').tap(); await tap('예시로 채우기'); await p.waitForTimeout(400); await shot('18'); await btn(/^활동 지역, /).tap(); await p.waitForTimeout(700); await p.getByPlaceholder('시·군·구로 검색').fill('송파'); await tap(/송파구/); await p.waitForTimeout(700); });
    await step('팀 만들기 → 빈 팀의 홈', async () => { await btn('팀 만들기').tap(); await see('첫 경기를 잡아 볼까요?'); await p.waitForTimeout(600); await shot('18-홈'); });
    await step('새 팀은 멤버 1명, 정산·내 정보도 열림', async () => { await tab('팀'); await see('새벽 FC'); await p.waitForTimeout(500); await shot('18-팀'); if (await p.getByText('강하준').filter({ visible: true }).count()) throw new Error('다른 팀 멤버가 보임'); await tab('정산'); await p.waitForTimeout(500); await shot('18-정산'); await tab('내 정보'); await see('이하늘'); });
    await step('새 팀장이 구장 없이 첫 경기 만들기 → 홈에 보임', async () => { await tab('홈'); await btn('경기 만들기').tap(); await see('경기 만들고 알림 보내기'); await p.waitForTimeout(600); await tap('장소 미정'); await p.waitForTimeout(300); await tap('경기 만들고 알림 보내기'); await see('한 달 보기'); await p.waitForTimeout(600); await tab('홈'); await see('내 경기'); await see('참석'); await p.waitForTimeout(400); await shot('18-홈2'); });
  }],
  '팀관리': ['?role=admin', async ({ p, t, btn, tap, see, tab, team, step, label, shut, shot }) => {
    const back = async (to) => { await p.waitForTimeout(500); await label('뒤로 가기').tap(); await see(to); await p.waitForTimeout(500); };
    await tab('팀');
    await step('82 팀 관리: 팀·일정·운영', async () => { await see('팀 운영'); await see('킥데이 FC'); await see('멤버 12명'); await see('팀 일정'); await p.waitForTimeout(500); await shot('82'); });
    await step('가입 신청(84) 입구는 없음', async () => { if (await t(/가입 신청/).count()) throw new Error('보임'); });
    await step('팀원 관리 · 팀 정보 · 팀 설정 → 뒤로', async () => { await btn('팀원 관리').tap(); await see('멤버 관리'); await back('팀 운영'); await btn('팀 정보').tap(); await see('SAMPLE-01'); await back('팀 운영'); await label('팀 설정').tap(); await see('변경 사항 저장'); await back('팀 운영'); });
    await step('초대하기 → 초대 시트 → 닫기', async () => { await btn('초대하기').tap(); await see('TEAM INVITE'); await see('SAMPLE-01'); await p.waitForTimeout(500); await label('팀원 초대 닫기').tap(); await shut('TEAM INVITE'); });
    await step('다음 경기 줄 → 상세, 더보기 → 일정', async () => { await btn(/20:00, .*잠실 풋살파크/).tap(); await see('경기 안내'); await back('팀 운영'); await label('팀 일정 더보기').tap(); await see(/^예정 경기/); await tab('팀'); });
    await step('팀 공지 · 팀원 모집 줄', async () => { await tap('팀 공지'); await see('지난 공지'); await back('팀 운영'); await tap('팀원 모집'); await see('모집 포지션'); await back('팀 운영'); });
    await step('매치데이 열기', async () => { await btn('매치데이 열기').tap(); await see('오늘은 경기가 없어요'); });
  }],
  // 공유 창은 가짜로 바꿔 넘긴 글만 본다 — 실제로 보내지 않는다
  '모집': ['?role=admin', async ({ p, sent, btn, tap, see, tab, step, label, shot }) => {
    const box = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true });
    const shared = () => p.evaluate(() => window.__shared);
    await tab('팀'); await tap('팀원 모집');
    await step('83 팀원 모집: 지역이 채워져 있고 제목이 비면 안내', async () => { await see('모집 포지션'); await p.waitForTimeout(500); if ((await box('활동 지역').inputValue()) !== '서울 송파구') throw new Error('지역 없음'); await shot('83'); await btn('모집 글 보내기').tap(); await see('활동 지역과 모집 제목을 적어 주세요'); if ((await shared()).length) throw new Error('공유 창이 열림'); });
    const link = p.getByRole('switch', { name: '초대 링크 함께 보내기' }).filter({ visible: true });
    await step('초대 링크는 기본 꺼짐 → 그대로 보내면 링크 없음', async () => { if ((await link.getAttribute('aria-checked')) === 'true' || (await link.isChecked())) throw new Error('켜져 있음'); await see(/^링크와 연락처는 저절로 들어가지 않아요/); await box('모집 제목').fill('토요일 함께 뛰어요'); await box('소개').fill('즐겁게 뛰어요'); await p.getByRole('radio', { name: 'GK' }).filter({ visible: true }).tap(); await p.waitForTimeout(300); await shot('83-채움'); await btn('모집 글 보내기').tap(); await p.waitForTimeout(500); const l = await shared(); for (const w of ['[팀원 모집] 토요일 함께 뛰어요', '킥데이 FC · 서울 송파구', '모집 포지션: GK', '즐겁게 뛰어요']) if (!l[0]?.includes(w)) throw new Error(`${w} 없음: ${l}`); if (/code=|참여하기|http/.test(l[0])) throw new Error(l[0]); });
    await step('직접 켰을 때만 링크가 들어감 → 나갔다 오면 다시 꺼짐', async () => { await p.waitForTimeout(400); await link.tap(); await see(/승인 없이 바로 팀원이 될 수 있어요/); await btn('모집 글 보내기').tap(); await p.waitForTimeout(500); const l = await shared(); if (l.length !== 2 || !l[1].includes('code=SAMPLE-01')) throw new Error(JSON.stringify(l)); await label('뒤로 가기').tap(); await see('팀 운영'); await p.waitForTimeout(500); await tap('팀원 모집'); await see('모집 포지션'); await p.waitForTimeout(500); if (await link.isChecked()) throw new Error('켜진 채 남음'); await box('모집 제목').fill('토요일 함께 뛰어요'); });
    await step('보낸 뒤에도 적은 글이 남고, 글이 요청으로 나가지 않음', async () => { if ((await box('모집 제목').inputValue()) !== '토요일 함께 뛰어요') throw new Error('지워짐'); if (sent.some((x) => decodeURIComponent(x).includes('함께 뛰어요'))) throw new Error('요청에 있음'); });
  }, async ({ ctx }) => { await ctx.addInitScript(() => { window.__shared = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async (x) => { window.__shared.push([x.title, x.text, x.url].filter(Boolean).join(' ')); } }); }); }],
  '비용': ['?role=admin', async ({ p, t, btn, tap, see, tab, open, step, label, shot }) => {
    const back = async (to) => { await p.waitForTimeout(500); await label('뒤로 가기').tap(); await see(to); await p.waitForTimeout(500); };
    const past = () => vis1(p, 'tab', '내역').tap();
    await tab('정산');
    await step('85 이번 경기 비용: 구장비 ÷ 참석 인원 = 예상', async () => { await see('총 비용'); await see('150,000원'); await see('10명 참석 기준 · 예상'); await see('15,000원'); await see('정산할 경기'); await see('입금 확인 중인 정산'); await p.waitForTimeout(500); await shot('85'); });
    await step('정산 계좌 설정 → 뒤로', async () => { await label('정산 계좌 설정').tap(); await see('입금받을 계좌를 확인해 주세요'); await back('1인 부담액'); });
    await step('입금 확인 중인 정산 → 납부 현황 → 뒤로 비용', async () => { await tap(/^확인 전 \d+명$/); await see('납부 현황'); await back('1인 부담액'); });
    await step('86 내역: 예상·정산 전·입금 확인 중·완료', async () => { await past(); for (const s of ['비용 예상', '정산 전', '입금 확인 중']) await see(s); if ((await t('완료').count()) !== 3) throw new Error(`완료 ${await t('완료').count()}건`); await p.waitForTimeout(500); await shot('86'); });
    const dates = () => p.evaluate(() => [...document.querySelectorAll('[role=button]')].filter((e) => e.checkVisibility() && /원$/.test(e.innerText.trim()) && /비용 예상|정산 전|입금 확인 중|완료/.test(e.innerText)).map((e) => e.innerText.replace(/\s+/g, ' ')));
    await step('내역 줄마다 날짜가 한 번만', async () => { const l = await dates(); if (l.length < 7) throw new Error(`줄 ${l.length}개`); const bad = l.filter((x) => (x.match(/\d+월 \d+일/g) ?? []).length !== 1); if (bad.length) throw new Error(bad.join(' / ')); return `${l.length}줄`; });
    await step('지워진 경기: 정산 이름에 같은 날짜가 있어도 한 번만, 다르면 둘 다', async () => {
      for (const [memo, want] of [[(d) => `${d} 구장비`, 1], [() => '1월 2일 구장비', 2]]) {
        const d = await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('kickday-preview:admin')).t.settlements.find((s) => s.id === 's1'); const c = new Date(x.created_at); return `${c.getMonth() + 1}월 ${c.getDate()}일`; });
        await p.evaluate((memo) => { const k = 'kickday-preview:admin', x = JSON.parse(localStorage.getItem(k)); const s = x.t.settlements.find((s) => s.id === 's1'); x.t.matches = x.t.matches.filter((m) => m.id !== s.match_id); s.memo = memo; localStorage.setItem(k, JSON.stringify(x)); }, memo(d));
        await open(); await tab('정산'); await see('1인 부담액'); await past(); await see('입금 확인 중'); const row = (await dates()).find((x) => x.includes('입금 확인 중')); const n = (row.match(/\d+월 \d+일/g) ?? []).length; if (n !== want) throw new Error(`${n}번: ${row}`);
      }
      await p.goto(`${base}?role=admin&reset=1`); await see('내 경기'); await tab('정산'); await see('1인 부담액'); await past(); await see('비용 예상'); await p.waitForTimeout(400);
    });
    await step('내역 줄 → 예상=예약, 확인 중=납부 현황, 완료=지난 정산', async () => { await tap('비용 예상'); await see('예약 상태'); await back('비용 예상'); await tap('입금 확인 중'); await see('납부 현황'); await back(/^(1인 부담액|비용 예상)$/); await past(); await p.waitForTimeout(400); await t('완료').first().tap(); await see('완료된 정산 3건'); await back(/^(1인 부담액|비용 예상)$/); });
    await step('정산 만들기(170,000원) → 구장비 150,000 + 그 밖의 비용 20,000, 1인 17,000', async () => { await vis1(p, 'tab', '이번 경기').tap(); await p.waitForTimeout(400); await btn('정산 만들기').tap(); await see('정산 대상'); await p.waitForTimeout(600); await p.getByLabel('총 금액 (원)', { exact: true }).filter({ visible: true }).fill('170000'); await p.waitForTimeout(300); await tap('정산 요청하기'); await see(/^정산을 만들었어요/); await see('1인 부담액'); await see('170,000원'); await see('150,000원'); await see('그 밖의 비용'); await see('20,000원'); await see('10명이 나눠 내요'); await see('17,000원'); await btn('입금 확인하기').tap(); await see('납부 현황'); });
  }],
  // 지금 출시 빌드의 모습: 공개 경기·가입 신청으로 들어가는 길이 어디에도 없다
  ...Object.fromEntries(['admin', 'member'].map((r) => [`출시모습-${r}`, [`?role=${r}`, async ({ p, t, tap, btn, see, tab, step, shot }) => {
    const hidden = async (where) => { const all = await p.evaluate(() => [...document.querySelectorAll('[role=button],[role=tab],[dir=auto]')].filter((e) => e.checkVisibility()).map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.innerText}`).join(' | ')); const m = all.match(/관심|참석하기|참석 신청|가입 신청|경기 등록|경기 검색|경기 찾기|채팅|모집중|신고|공개 경기/); if (m) throw new Error(`${where}: ${m[0]}`); };
    await step("홈의 '내 경기' → 내 참여", async () => { await hidden('홈'); await btn('내 경기').tap(); await see('내 참여'); await p.waitForTimeout(400); if ((await vis1(p, 'tab', '내 참여').getAttribute('aria-selected')) !== 'true') throw new Error('다른 칸'); await hidden('내 참여'); await shot(`80-${r}`); });
    await step('경기 탭에는 팀 경기·내 참여 두 칸만', async () => { const l = await p.evaluate(() => [...document.querySelectorAll('[role=tablist]')].find((e) => e.checkVisibility() && e.getAttribute('aria-label') === '경기 목록')?.innerText.split(/\n+/).join()); if (l !== '팀 경기,내 참여') throw new Error(l); await vis1(p, 'tab', '팀 경기').tap(); await p.waitForTimeout(400); await hidden('팀 경기'); await shot(`경기탭-${r}`); if (!!(await t('경기 만들기').count()) !== (r === 'admin')) throw new Error('경기 만들기 버튼'); });
    await step('팀·정산·내 정보에도 없음', async () => { for (const n of ['팀', '정산', '내 정보']) { await tab(n); await p.waitForTimeout(500); await hidden(n); } });
  }]])),
  '공개경기-찾기': ['?role=admin&open=1', async ({ p, t, tap, btn, see, gone, tab, open, step, label, shut, shot }) => {
    const seg = (n) => vis1(p, 'tab', n).tap();
    const tile = (n) => p.getByRole('button', { name: new RegExp(`^${n}, `) }).filter({ visible: true });
    const has = async (yes, no = []) => { await p.waitForTimeout(400); for (const n of yes) if (!(await tile(n).count())) throw new Error(`${n} 없음`); for (const n of no) if (await tile(n).count()) throw new Error(`${n} 보임`); };
    await step("73 홈 '경기 찾기' → 모집중", async () => { await btn('경기 찾기').tap(); await see('모집중'); await tile('퇴근 뒤 저녁 풋살').waitFor(); await has(['야간 6대6 매치'], ['무료 친선전', '뚝섬 풋살', '아침 풋살']); await shot('73'); });
    await step('전체 · 내 참여(팀 경기도 함께) · 관심', async () => { await seg('전체'); await has(['무료 친선전', '뚝섬 풋살', '킥데이 공개 경기'], ['지난 친선전']); await seg('내 참여'); await has(['주말 저녁 풋살', '성수 풋살', '지난 친선전'], ['퇴근 뒤 저녁 풋살']); await shot('80-열림'); await seg('관심'); await has(['주말 저녁 풋살', '야간 6대6 매치', '아침 풋살'], ['퇴근 뒤 저녁 풋살']); await shot('75'); });
    await step('75 하트 켜기 → 새로고침해도 관심에 남음 → 끄기', async () => { await seg('전체'); await label('관심 등록, 퇴근 뒤 저녁 풋살').tap(); await label('관심 해제, 퇴근 뒤 저녁 풋살').waitFor(); await p.waitForTimeout(500); await open(); await btn('경기 찾기').tap(); await see('모집중'); await seg('관심'); await has(['퇴근 뒤 저녁 풋살']); await label('관심 해제, 퇴근 뒤 저녁 풋살').tap(); await p.waitForTimeout(500); await has([], ['퇴근 뒤 저녁 풋살']); });
    await step('74 필터: 지역·형식 → 적용 → 지우기', async () => { await seg('전체'); await btn(/^활동 지역 고르기/).tap(); await see('경기 필터'); await p.waitForTimeout(600); await shot('74'); const radio = (n) => p.getByRole('radio', { name: n, exact: true }).filter({ visible: true }).tap(); await radio('경기'); await radio('6v6'); await tap('필터 적용'); await shut('경기 필터'); await has(['야간 6대6 매치'], ['퇴근 뒤 저녁 풋살']); await label('조건 지우기').tap(); await has(['퇴근 뒤 저녁 풋살']); });
    await step('88 검색 결과 없음 → 전체 경기 보기', async () => { await label('경기 검색').tap(); await p.getByLabel('경기 검색', { exact: true }).filter({ visible: true }).last().fill('없는경기'); await see('조건에 맞는 경기가 없어요'); await p.waitForTimeout(400); await shot('88'); await tap('전체 경기 보기'); await has(['퇴근 뒤 저녁 풋살']); });
  }],
  '공개경기-참석': ['?role=admin&open=1', async ({ p, t, dialogs, tap, btn, see, gone, tab, open, step, label, shut, shot }) => {
    const seg = (n) => vis1(p, 'tab', n).tap();
    const go = async (n) => { await tab('경기'); await see('모집중'); await seg('전체'); await btn(new RegExp(`^${n}, `)).tap(); await see('경기 상세'); await p.waitForTimeout(600); };
    const back = async () => { await p.waitForTimeout(400); await label('뒤로 가기').tap(); await p.waitForTimeout(500); };
    await step('76 참여자: 확정 전에는 이름이 가려짐', async () => { await go('퇴근 뒤 저녁 풋살'); await see('참여자 9명'); await see('김○○'); if (await t('김도현').count()) throw new Error('이름이 보임'); await shot('76'); });
    await step('77 정보 · 신고 시트(이유 없으면 막음)', async () => { await seg('정보'); await see('10,000원'); await see('경기 시작 10분 전'); await shot('77'); await tap('이 경기 신고하기'); await see('경기 신고'); await p.waitForTimeout(500); await tap('신고하기'); await see('신고하는 이유를 골라 주세요'); await p.getByRole('radio', { name: '광고·사기' }).filter({ visible: true }).tap(); await tap('신고하기'); await see(/^신고를 보냈어요/); await shut('경기 신고'); });
    await step('78 확정 전 채팅은 잠김', async () => { await seg('채팅'); await see('참석이 확정되면 채팅에 참여할 수 있어요.'); });
    await step('79 참석하기 → 포지션 → 참석 확정 → 이름이 보임', async () => { await seg('참여자'); await btn('참석하기').tap(); await see('이번 경기에 참석할까요?'); await p.waitForTimeout(500); await p.getByRole('radio', { name: 'MF', exact: true }).filter({ visible: true }).tap(); await shot('79'); await btn('참석 확정').tap(); await see('참석이 확정됐어요'); await shut('이번 경기에 참석할까요?'); await see('김도현'); await see('참여자 10명'); await see('김범준 (나)'); });
    await step('채팅 쓰기 → 새로고침해도 참석·글이 남음', async () => { await seg('채팅'); await see('아직 메시지가 없어요. 먼저 인사해 보세요.'); await p.getByLabel('메시지', { exact: true }).filter({ visible: true }).fill('안녕하세요'); await btn('보내기').tap(); await see('안녕하세요'); await open(); await go('퇴근 뒤 저녁 풋살'); await seg('채팅'); await see('안녕하세요'); });
    await step('참석 취소 → 다시 참석하기', async () => { await seg('참여자'); await btn('참석 취소').tap(); await see('취소했어요'); if (!dialogs.at(-1).includes('맨 뒤 순서')) throw new Error(dialogs.at(-1)); await btn('참석하기').waitFor?.(); await see('참여자 9명'); await back(); });
    await step('정원이 찬 경기 → 대기 2번 → 대기 취소', async () => { await go('무료 친선전'); await btn('대기 신청하기').tap(); await see('대기로 신청할까요?'); await p.waitForTimeout(500); await btn('대기 신청').tap(); await see(/^대기로 신청했어요/); await shut('대기로 신청할까요?'); await see('대기 2번'); await btn('대기 취소').tap(); await see('취소했어요'); await back(); });
    await step('팀장 확인 경기 → 신청 → 확인 기다리는 중', async () => { await go('야간 6대6 매치'); await btn('참석 신청하기').tap(); await see('참석을 신청할까요?'); await p.waitForTimeout(500); await btn('참석 신청').tap(); await see(/^신청을 보냈어요/); await shut('참석을 신청할까요?'); await see('확인 기다리는 중'); await back(); });
    await step('마감된 경기는 누를 것이 없음', async () => { await go('뚝섬 풋살'); await see('모집이 마감되었어요.'); });
  }],
  '공개경기-채팅': ['?role=admin&open=1', async ({ p, t, dialogs, tap, btn, see, gone, tab, step, label, shut, shot }) => {
    await tab('경기'); await see('모집중'); await vis1(p, 'tab', '내 참여').tap(); await btn(/^주말 저녁 풋살, /).tap(); await see('경기 상세'); await p.waitForTimeout(500);
    await step('78 채팅: 지난 글, 끊기면 적은 글이 남음', async () => { await vis1(p, 'tab', '채팅').tap(); await see('흰색 상의 챙겨 갈게요.'); await p.waitForTimeout(400); await shot('78'); const box = p.getByLabel('메시지', { exact: true }).filter({ visible: true }); await box.fill('곧 가요'); await p.context().setOffline(true); await btn('보내기').tap(); await see(/메시지를 보내지 못했어요|인터넷/); await p.context().setOffline(false); if ((await box.inputValue()) !== '곧 가요') throw new Error('지워짐'); await p.waitForTimeout(500); await btn('보내기').tap(); await p.waitForTimeout(900); await see('곧 가요'); if (await box.inputValue()) throw new Error('칸이 안 비워짐'); });
    await step('메시지 누르기 → 신고와 차단 → 차단하면 그 글이 사라짐', async () => { await btn(/^박서진, 흰색/).tap(); await see('신고와 차단'); await p.waitForTimeout(500); await shot('신고'); await btn('박서진 차단하기').tap(); await see('차단했어요'); if (!dialogs.at(-1).includes('박서진님을 차단할까요')) throw new Error(dialogs.at(-1)); await shut('신고와 차단'); await gone('흰색 상의 챙겨 갈게요.'); await see('주차 자리 있나요?'); });
  }],
  '공개경기-관리': ['?role=admin&open=1', async ({ p, t, dialogs, tap, btn, see, gone, tab, open, step, label, shut, shot }) => {
    const box = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true });
    await tab('경기'); await see('모집중'); await vis1(p, 'tab', '전체').tap(); await btn(/^킥데이 공개 경기, /).tap(); await see(/^확인할 신청/); await p.waitForTimeout(500);
    await step('우리 팀 경기: 신청 승인 2명 → 자리가 차서 셋째는 대기', async () => { await shot('76-관리'); await label('오지훈 승인').tap(); await see('오지훈님의 참석을 확정했어요'); await label('서하람 승인').tap(); await see('서하람님의 참석을 확정했어요'); await see('참여자 10명'); await label('문태오 승인').tap(); await see('자리가 차서 대기로 넣었어요'); await see(/^대기\s*1$/); await p.waitForTimeout(500); if (await t(/^확인할 신청/).count()) throw new Error('신청이 남음'); });
    await step('모집 마감 ↔ 다시 모집', async () => { await btn('모집 마감').tap(); await see('모집을 마감했어요'); await btn('다시 모집').tap(); await see('다시 모집해요'); });
    await step('경기 취소는 한 번 묻고 취소됨', async () => { await p.waitForTimeout(400); await btn('경기 취소').tap(); await see('경기를 취소했어요'); if (!dialogs.at(-1).includes('되돌릴 수 없어요')) throw new Error(dialogs.at(-1)); await see('취소됨'); await p.waitForTimeout(300); await label('뒤로 가기').tap(); await p.waitForTimeout(500); });
    await step('81 경기 등록: 빈칸 안내', async () => { await btn('경기 등록').tap(); await see('모집 시작하기'); await p.waitForTimeout(500); await shot('81'); await tap('모집 시작하기'); await see('경기 이름을 적어 주세요'); });
    await step('적고 모집 시작 → 내 경기 상세 → 새로고침해도 목록에 있음', async () => { await box('경기 이름').fill('시험 공개 경기'); await box('구장 이름').fill('잠실 풋살파크'); await box('우리 팀 인원').fill('7'); await box('1인 참가비 (원)').fill('0'); await tap('모집 시작하기'); await see('공개 경기를 등록했어요'); await see('우리 팀이 연 경기'); await see('참여자 7명'); await open(); await tab('경기'); await see('모집중'); await vis1(p, 'tab', '전체').tap(); await btn(/^시험 공개 경기, /).tap(); await see('모집 마감'); });
  }],
  '공개경기-팀원': ['?role=member&open=1', async ({ p, t, tap, btn, see, tab, step, label }) => {
    await tab('경기'); await see('모집중'); await vis1(p, 'tab', '전체').tap(); await p.waitForTimeout(600);
    await step('팀원에게는 경기 등록이 없고, 우리 팀 경기는 신청이 막힘', async () => { if (await t('경기 등록').count()) throw new Error('등록 보임'); await btn(/^킥데이 공개 경기, /).tap(); await see('경기 상세'); await p.waitForTimeout(500); if (await t(/^확인할 신청/).count()) throw new Error('신청자가 보임'); await btn('참석 신청하기').tap(); await see('참석을 신청할까요?'); await p.waitForTimeout(500); await btn('참석 신청').tap(); await see(/^우리 팀이 연 경기예요/); });
  }],
  '가입신청': ['?role=admin&open=1', async ({ p, t, dialogs, sent, tap, btn, see, tab, open, step, label, shot }) => {
    await tab('팀');
    await step('팀 관리에 가입 신청 3건 → 84', async () => { await see('3건'); await tap('가입 신청'); await see('검토 대기 3명'); await p.waitForTimeout(500); await shot('84'); });
    await step('승인 → 멤버 13명, 거절은 한 번 묻고 처리', async () => { await label('윤도현 승인').tap(); await see('윤도현님이 팀원이 됐어요'); await see('검토 대기 2명'); await label('이준호 거절').tap(); await see('이준호님의 신청을 거절했어요'); if (!dialogs.at(-1).includes('이준호님의 신청을 거절할까요')) throw new Error(dialogs.at(-1)); await p.waitForTimeout(400); await label('뒤로 가기').tap(); await see('1건'); await see('멤버 13명'); await open(); await tab('팀'); await see('멤버 13명'); await see('1건'); });
    await step('83 모집 글 등록 → 다시 열면 적은 글이 있음', async () => { const box = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true }); await tap('팀원 모집'); await see('모집 글 등록'); await p.waitForTimeout(500); await box('모집 제목').fill('같이 뛰어요'); await tap('모집 글 등록'); await see('모집 글을 올렸어요'); await see('팀 운영'); await p.waitForTimeout(500); await tap('팀원 모집'); await see('모집 글 등록'); await p.waitForTimeout(700); if ((await box('모집 제목').inputValue()) !== '같이 뛰어요') throw new Error('안 남음'); });
    await step('기본 주소에는 섞이지 않음 (멤버 12명, 입구 없음)', async () => { await open('?role=admin'); await tab('팀'); await see('멤버 12명'); if (await t('가입 신청').count()) throw new Error('입구 보임'); });
  }],
  '골거절': ['?role=admin&today=1&fail=goal', async ({ p, t, btn, tap, see, gone, tab, step, label, shut, shot }) => {
    const goal = async (side) => { await label(`${side}팀 득점 추가`).tap(); await see('누가 넣었나요?'); await p.waitForTimeout(500); await tap('점수만 기록'); await shut('누가 넣었나요?'); await p.waitForTimeout(500); };
    const noConfirm = async () => { if (await btn('결과 확정').count?.() || await p.getByRole('button', { name: '결과 확정', exact: true }).filter({ visible: true }).count()) throw new Error('결과 확정이 보임'); };
    await tab('홈'); await btn('매치데이').tap(); await tap('타이머 없이 기록하기'); await see('1쿼터 남은 시간'); await p.waitForTimeout(500);
    await step('거절된 골이 있으면 결과 확정 대신 다시 올리기', async () => { await goal('A'); await goal('B'); await tap('경기 종료'); await see('경기를 종료할까요?'); await p.waitForTimeout(500); await noConfirm(); await tap('다시 올리기').catch(() => {}); await see(/^서버가 받지 않은 골이 있어/); await see(/거절된 이유: 미리보기에서 일부러 거절한 골이에요/); await noConfirm(); await p.waitForTimeout(400); await shot('40-거절'); });
    await step('다시 올려도 계속 막힘', async () => { await tap('다시 올리기'); await p.waitForTimeout(1200); await see(/거절된 이유/); await noConfirm(); });
    await step('거절된 골을 지우면 0:1 로 확정됨', async () => { await label('거절된 A팀 득점 지우기').tap(); await see('A팀 0 : 1 B팀'); await p.waitForTimeout(400); await btn('결과 확정').tap(); await see('FULL TIME'); await see('B팀 승리'); });
  }],
  '골미전송': ['?role=admin&today=1', async ({ p, ctx, btn, tap, see, tab, step, label, shut, shot }) => {
    const confirm = () => p.getByRole('button', { name: '결과 확정', exact: true }).filter({ visible: true }).count();
    await tab('홈'); await btn('매치데이').tap(); await tap('타이머 없이 기록하기'); await see('1쿼터 남은 시간'); await p.waitForTimeout(500);
    await step('끊긴 채 넣은 골이 있으면 결과 확정이 막힘', async () => { await ctx.setOffline(true); await label('A팀 득점 추가').tap(); await see('누가 넣었나요?'); await p.waitForTimeout(500); await tap('점수만 기록'); await shut('누가 넣었나요?'); await p.waitForTimeout(400); await tap('경기 종료'); await see(/^아직 서버에 올리지 못한 골이 있어요/); await see('연결되면 저절로 올라가요'); if (await confirm()) throw new Error('결과 확정이 보임'); await p.waitForTimeout(400); await shot('40-미전송'); await tap('다시 올리기'); await p.waitForTimeout(1200); if (await confirm()) throw new Error('끊긴 채 확정이 열림'); });
    await step('연결 뒤 올라가면 확정됨', async () => { await ctx.setOffline(false); await tap('다시 올리기').catch(() => {}); /* 저절로 올라갔으면 버튼이 이미 바뀌었다 */ await btn('결과 확정').tap(); await see('FULL TIME'); await see('A팀 승리'); });
  }],
  '팀답없음': ['?role=admin&fail=team', async ({ p, t, btn, tap, see, tab, open, step, shut, shot }) => {
    const make = async (name) => { await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); await tap('내 팀'); await see('다른 팀 만들기 · 참여하기'); await p.waitForTimeout(500); await tap('다른 팀 만들기 · 참여하기'); await see('어떻게 시작할까요?'); await p.waitForTimeout(500); await p.getByRole('radio', { name: /^팀 만들기/ }).filter({ visible: true }).tap(); await p.getByLabel('팀 이름', { exact: true }).filter({ visible: true }).fill(name); await p.waitForTimeout(300); await btn('팀 만들기').tap(); await see('방금 만든 팀인가요?'); await p.waitForTimeout(500); };
    const made = () => p.evaluate(() => JSON.parse(localStorage.getItem('kickday-preview:admin')).t.teams.map((x) => x.name).join());
    await step('답을 못 받으면 고르는 창 → 그 팀 고르기 = 하나만 생김', async () => { await make('답없는 FC'); await shot('18-고르기'); await see(/에 만듦$/); if (await t('킥데이 FC').count()) throw new Error('원래 있던 팀이 후보에 나옴'); await btn(/^답없는 FC/).tap(); await see(/^팀을 열었어요/); await shut('방금 만든 팀인가요?'); const n = await made(); if (n !== '킥데이 FC,답없는 FC') throw new Error(n); await tab('팀'); await see('답없는 FC'); });
    await step('아니요, 새 팀 만들기 → 새로 하나 더 생김', async () => { await p.reload(); await see('첫 경기를 잡아 볼까요?'); await p.waitForTimeout(500); await make('또다른 FC'); await tap('아니요, 새 팀 만들기'); await see(/^팀을 만들었어요/); const n = await made(); if (n !== '킥데이 FC,답없는 FC,또다른 FC,또다른 FC') throw new Error(n); });
  }],
  '로그인밀림': ['?role=admin', async ({ p, tap, see, tab, step, label, shot }) => {
    // 설정 답을 1.2초 늦춘다 (실제 인터넷처럼)
    await p.evaluate(() => { const f = window.fetch; window.fetch = async (u, o) => { if (String(u?.url ?? u).includes('/auth/v1/settings')) { window.__asked = 1; await new Promise((r) => setTimeout(r, 1200)); window.__answered = 1; } return f(u, o); }; });
    const track = (names) => p.evaluate(async (names) => { const seen = names.map(() => new Set()); for (const end = performance.now() + 2500; performance.now() < end; await new Promise(requestAnimationFrame)) names.forEach((n, i) => { const e = [...document.querySelectorAll('[role=button]')].find((x) => (x.getAttribute('aria-label') ?? x.innerText).trim() === n && x.checkVisibility()); if (e) { const b = e.getBoundingClientRect(); seen[i].add(`${Math.round(b.x)},${Math.round(b.y)}`); } }); return { seen: seen.map((x) => [...x]), asked: window.__asked, answered: window.__answered }; }, names);
    await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); await tap('로그아웃');
    await step('로그인 화면이 뜬 뒤 버튼이 1px도 움직이지 않음', async () => { await see('비밀번호 찾기'); const r = await track(['비밀번호 찾기', '이메일 회원가입']); if (!r.asked || !r.answered) throw new Error('답이 늦게 온 상황이 아님'); for (const x of r.seen) if (x.length !== 1) throw new Error(`자리 ${x.join(' → ')}`); return `자리 ${r.seen.map((x) => x[0]).join(' / ')}`; });
    await p.reload(); await see('내 경기'); await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); await tap('로그아웃');
    await step("로그아웃하자마자 '비밀번호 찾기' → 맞는 화면", async () => { await tap('비밀번호 찾기'); await see('재설정 링크를 보내드려요'); });
  }],
  '두번째팀': ['?role=admin', async ({ p, tap, see, tab, btn, step, shot }) => {
    await step('팀장이 다른 팀 만들기 → 새 팀으로 바뀌고 예전 팀으로 돌아옴', async () => { const teams = async () => { await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); await tap('내 팀'); await see('다른 팀 만들기 · 참여하기'); await p.waitForTimeout(500); }; await teams(); await tap('다른 팀 만들기 · 참여하기'); await see('어떻게 시작할까요?'); await p.waitForTimeout(500); await p.getByRole('radio', { name: /^팀 만들기/ }).filter({ visible: true }).tap(); await p.getByLabel('팀 이름', { exact: true }).filter({ visible: true }).fill('두번째 FC'); await p.waitForTimeout(300); await btn('팀 만들기').tap(); await see(/^팀을 만들었어요/); await p.waitForTimeout(800); await shot('두번째'); await tab('팀'); await see('두번째 FC'); await teams(); await tap(/^킥데이 FC/); await p.waitForTimeout(800); await tab('팀'); await btn('팀 정보').tap(); await see('강하준'); });
  }],
  '처음-초대코드': ['?start=1', async (h) => {
    const { p, tap, see, tab, btn, step, shot } = h;
    await toTeam(h);
    const code = p.getByLabel('초대 코드', { exact: true }).filter({ visible: true });
    await step('19 틀린 코드 → 안내', async () => { await p.getByRole('radio', { name: /^팀 참여하기/ }).filter({ visible: true }).tap(); await p.waitForTimeout(300); if (!(await code.count())) await btn('다음').tap(); await code.fill('abcd1234'); await p.waitForTimeout(300); await btn('이 팀에 참여하기').tap(); await see(/이 코드의 팀을 찾지 못했어요/); await shot('19-틀림'); });
    await step('예시 코드 → 킥데이 FC 팀원으로 홈', async () => { await tap('예시로 채우기'); await p.waitForTimeout(300); await shot('19'); await btn('이 팀에 참여하기').tap(); await see('내 경기'); await p.waitForTimeout(600); await shot('19-홈'); await tab('팀'); await see('킥데이 FC'); });
  }],
  '처음-초대링크': ['?start=1&invite=1', async (h) => {
    const { p, step } = h;
    await toTeam(h);
    await step('초대 링크로 열면 코드가 채워져 있음', async () => { const v = await p.getByLabel('초대 코드', { exact: true }).filter({ visible: true }).inputValue(); if (v !== 'sample01') throw new Error(v); });
  }],
  '처음-비밀값': ['?start=1', async (h) => {
    const { p, ctx, sent, tap, see, btn, step } = h;
    const mark = 'zqcanary'; // 이 글자가 밖으로 나가거나 폰에 남으면 실패
    const field = (n) => p.getByLabel(n, { exact: true }).filter({ visible: true });
    await toLogin(h);
    await tap('이메일 회원가입'); await see('킥데이에서 만나요'); await p.waitForTimeout(500);
    await field('이름').fill(mark); await field('이메일').fill(`${mark}@example.com`); await field('비밀번호').fill(`${mark}12!`);
    await p.getByRole('switch', { name: '모두 동의' }).filter({ visible: true }).first().tap(); await p.waitForTimeout(300); await btn('가입하고 시작하기').tap(); await see('메일함을 확인해 주세요'); await p.waitForTimeout(400);
    await tap('로그인하러 가기'); await see('이메일로 로그인'); await p.waitForTimeout(600); await tap('이메일로 로그인'); await see('다시 만나 반가워요'); await p.waitForTimeout(500);
    await field('이메일').fill(`${mark}@example.com`); await field('비밀번호').fill(`${mark}12!`); await p.waitForTimeout(300); await btn('로그인').tap(); await see('필요한 권한을 선택해 주세요'); await p.waitForTimeout(1500);
    await step('넣은 이름·이메일·비밀번호가 어떤 요청에도 없음', async () => { if (!sent.length) throw new Error('요청 기록이 없음'); if (sent.some((x) => decodeURIComponent(x).includes(mark))) throw new Error('요청에 있음'); });
    await step('폰 저장소·쿠키·주소·데이터베이스에도 남지 않음', async () => {
      const left = JSON.stringify(await ctx.storageState({ indexedDB: true })) + p.url() + await p.evaluate(async () => JSON.stringify([{ ...sessionStorage }, document.cookie, history.state, await caches.keys().catch(() => []), await indexedDB.databases()]));
      if (left.includes(mark)) throw new Error('남아 있음');
      if ((await ctx.storageState()).origins.some((o) => o.localStorage.length)) throw new Error('저장소에 무언가 씀: ' + (await ctx.storageState()).origins.flatMap((o) => o.localStorage.map((x) => x.name)));
    });
    await step('같은 폰에서 팀장·팀원 주소는 바로 홈', async () => { for (const [r, n] of [['admin', '팀장'], ['member', '팀원']]) { await p.goto(`${base}?role=${r}`); await p.getByText('내 경기', { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 25000 }); if (await p.getByText('예시로 채우기').filter({ visible: true }).count()) throw new Error('도움 버튼이 보임'); } });
  }],
  '로그인전': ['?role=member', async ({ p, tap, see, tab, step }) => {
    await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); await tap('로그아웃'); await see('이메일 회원가입');
    await step('회원가입 화면 열기', async () => { await tap('이메일 회원가입'); await p.waitForTimeout(700); if ((await p.getByRole('textbox').count()) < 2) throw new Error('입력칸 없음'); });
    await p.reload(); await see('내 경기'); await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); await tap('로그아웃'); await see('비밀번호 찾기');
    await step('비밀번호 찾기 화면 열기', async () => { await tap('비밀번호 찾기'); await p.waitForTimeout(700); if (!(await p.getByRole('textbox').count())) throw new Error('입력칸 없음'); });
  }],
  '알림': ['?role=admin', async ({ p, tap, see, open, step, label }) => {
    for (const [n, to] of [['정산 요청', '납부 현황'], ['참석 투표 독촉', /^예정 경기/], ['새 경기 3건', /^예정 경기/], ['경기 일정 변경', /^예정 경기/], ['공지사항', '지난 공지'], ['알림 설정', '접근 권한']])
      await step(`알림 '${n}' → 화면 이동`, async () => { await open(); await label('팀 소식 전체 보기').tap(); await see(TODAY); await p.waitForTimeout(600); await tap(n); await see(to); });
    await step('알림이 없을 때 벨 → 안내 → 알림 설정', async () => { await p.evaluate(() => { const k = 'kickday-preview:admin', d = JSON.parse(localStorage.getItem(k)); d.t.notifications = []; localStorage.setItem(k, JSON.stringify(d)); }); await open(); await label('알림').tap(); await see('새로운 알림이 없어요'); await p.waitForTimeout(500); await tap('알림 설정'); await see('접근 권한'); });
  }],
  '연결끊김': ['?role=admin', async ({ pay, p, ctx, btn, tap, see, tab, open, step, label }) => {
    await step('보다가 끊김: 투표가 저장되지 않고 저장된 일정 화면으로', async () => { await ctx.setOffline(true); await btn('참석').tap(); await see('인터넷 연결이 끊겼어요'); await see('오프라인'); await see('저장된 경기'); await see('잠실 풋살파크 A구장'); });
    await step('끊긴 채 다시 연결 → 그대로', async () => { await tap('다시 연결'); await p.waitForTimeout(800); await see('인터넷 연결이 끊겼어요'); });
    await step('끊긴 채 입금 확인 → 보내지 않고 알림', async () => { await pay(); await label('조현우 입금 확인').tap(); await see('인터넷에 연결되지 않아 보내지 못했어요. 연결되면 다시 눌러 주세요.'); await see('40%'); });
    await step('연결 뒤 다시 연결 → 홈, 못 보낸 투표는 저장되지 않음', async () => { await tab('홈'); await see('다시 연결'); await ctx.setOffline(false); /* 15초마다 도는 확인이 먼저 돌려놓으면 버튼이 이미 없다 */ await tap('다시 연결').catch(() => {}); await see('내 경기'); await see(/^참석\s*9\s*\/ 10명/); await btn('참석').tap(); await see(/^참석\s*10\s*\/ 10명/); });
    await step('다시 끊겼다가 누르지 않아도 스스로 돌아옴(15초마다 확인)', async () => { await ctx.setOffline(true); await btn('보류').tap(); await see('인터넷 연결이 끊겼어요'); await ctx.setOffline(false); await p.getByText('내 경기').first().waitFor({ timeout: 20000 }); });
    const cut = async () => { await p.goto(`${base}?role=admin&offline=1`); /* 앱이 조회를 1+2+4초 간격으로 다시 해 본 뒤에 안내한다 */ await p.getByText('일정을 불러오지 못했어요').waitFor({ timeout: 15000 }); await p.waitForTimeout(500); };
    await step('처음부터 끊김: 연결 오류 → 다시 시도 → 저장된 일정 보기', async () => { await cut(); await tap('다시 시도'); await p.waitForTimeout(800); await see('일정을 불러오지 못했어요'); await tap('저장된 일정 보기'); await see('저장된 경기'); });
    await step('연결되면 홈으로', async () => { await p.evaluate(() => history.replaceState(null, '', location.pathname + '?role=admin')); await tap('다시 연결'); await see('내 경기'); });
    await step('저장된 일정이 없으면 보기 버튼도 없음', async () => { await p.evaluate(() => localStorage.removeItem('kickday.schedule')); await cut(); if (await p.getByText('저장된 일정 보기').count()) throw new Error('보임'); });
  }],
  '탭길게': ['?role=admin', async ({ p, tab, see, step }) => {
    for (const [n, to] of [['경기', '팀 경기'], ['팀', '팀 운영'], ['정산', '1인 부담액'], ['내 정보', '기록 · 통계'], ['홈', '팀 관리']])
      await step(`'${n}' 탭을 0.9초 누르고 떼도 이동`, async () => { const r = await p.getByRole('tab', { name: n }).filter({ visible: true }).last().boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await see(to); });
  }],
  '내정보': ['?role=admin', async ({ team, p, t, btn, tap, see, tab, step, label, shut, dialogs }) => {
    const back = async () => { await p.waitForTimeout(500); await label('뒤로 가기').tap(); await p.waitForTimeout(500); };
    const my = async () => { await tab('내 정보'); await tap('프로필과 팀 설정'); await see('나의 활동'); await p.waitForTimeout(600); };
    await tab('내 정보');
    await step('내 정보: 이름·참여 6회·득점 1골·도움 1개·이번 달 참석', async () => { await see('김범준'); await see('킥데이 FC · 팀장'); await label('참여 경기 6회, 기록 보기').waitFor(); await label('득점 1골, 기록 보기').waitFor(); await label('도움 1개, 기록 보기').waitFor(); await see(/^이번 달 참석 \d \/ \d경기$/); });
    await step('숫자 → 기록 · 통계 → 최근 경기 상세', async () => { await label('득점 1골, 기록 보기').tap(); await see('누적 경기'); await see('득점 1골 · 도움 1개'); await see('최근 6개월'); await p.waitForTimeout(500); await see('2 : 2'); await tap('2 : 2'); await see('경기 안내'); await back(); await see('누적 경기'); await back(); });
    await step('기록 · 통계 줄, 참여 경기 줄', async () => { await tap('기록 · 통계'); await see('누적 경기'); await back(); await btn('참여 경기').tap(); await see('내 참여'); if ((await vis1(p, 'tab', '내 참여').getAttribute('aria-selected')) !== 'true') throw new Error('내 참여가 아님'); });
    await step('마이페이지: 내 팀 · 참석 일정 · 정산 내역 · 팀 설정 · 앱 설정', async () => { await my(); await see('preview@example.invalid'); await tap('내 팀'); await see('다른 팀 만들기 · 참여하기'); await p.waitForTimeout(500); await p.touchscreen.tap(196, 40); await shut('다른 팀 만들기 · 참여하기'); await tap('참석 일정'); await see(/^예정 경기/); await my(); await tap('정산 내역'); await see('완료된 정산 3건'); await back(); await tap('팀 설정'); await see('변경 사항 저장'); await back(); await tap('앱 설정'); await see('접근 권한'); await back(); await see('나의 활동'); await back(); });
    await step('팀 탭의 내 정보 버튼 → 마이페이지, 내 정보의 톱니 → 설정', async () => { await team(); await btn('내 정보').tap(); await see('나의 활동'); await back(); await tab('내 정보'); await label('설정').tap(); await see('접근 권한'); await p.waitForTimeout(500); });
    await step('설정: 알림은 앱에서만, 위치 상태, 약관 두 개, 버전', async () => { await see('휴대폰 앱에서만'); await see(/^(허용됨|꺼짐|확인 못 함)$/); await see(/^\d+\.\d+\.\d+$/); for (const n of ['이용약관', '개인정보처리방침']) { await tap(n); await see('닫기'); await p.waitForTimeout(500); await tap('닫기'); await shut('닫기'); } });
    const quit = async () => { await tap('회원 탈퇴'); await see('정말 탈퇴하시겠어요?'); await p.waitForTimeout(500); };
    await step('탈퇴 시트: 팀이 삭제된다는 안내 → 계속 이용하기', async () => { await quit(); await see('팀 삭제'); await see(/다른 멤버 11명도 더 이상 볼 수 없어요/); await tap('계속 이용하기'); await shut('정말 탈퇴하시겠어요?'); });
    await step('탈퇴 확인 창 열기 → 취소 → 계정 그대로', async () => { await quit(); await p.getByRole('button', { name: '회원 탈퇴', exact: true }).filter({ visible: true }).last().tap(); await p.waitForTimeout(600); if (!dialogs.some((d) => d.includes('계정을 삭제할까요') && d.includes('킥데이 FC'))) throw new Error('확인 창 없음'); await see('계속 이용하기'); });
    await step('탈퇴 시트 → 진행 중인 정산 확인', async () => { await tap('진행 중인 정산 확인'); await see('납부 현황'); });
    await step('탈퇴 시트 → 팀장 권한 넘기기 → 지정하면 팀 유지로 바뀜', async () => { await my(); await tap('앱 설정'); await see('접근 권한'); await p.waitForTimeout(500); await quit(); await tap('팀장 권한 넘기기'); await see('멤버 관리'); await p.waitForTimeout(600); await label('한승우, 멤버').tap(); await see('팀장으로 지정'); await p.waitForTimeout(400); await tap('팀장으로 지정'); await see('한승우님을 팀장으로 지정했어요'); await back(); await see('접근 권한'); await quit(); await see('팀 유지'); await see(/팀장 한승우님에게 넘어가요/); await tap('계속 이용하기'); await shut('정말 탈퇴하시겠어요?'); await back(); });
    await step('로그아웃 → 로그인 화면', async () => { await p.waitForTimeout(400); await tap('로그아웃'); await see('비밀번호 찾기'); });
    await step('로그아웃 뒤 이메일 로그인 → 홈', async () => { await tap('이메일로 로그인'); await see('다시 만나 반가워요'); await p.waitForTimeout(500); await p.getByLabel('이메일', { exact: true }).filter({ visible: true }).fill('a@example.com'); await p.getByLabel('비밀번호', { exact: true }).filter({ visible: true }).fill('preview123!'); await p.waitForTimeout(300); await btn('로그인').tap(); await see('내 경기'); });
  }],
  // WebKit 데스크톱판은 env(safe-area-inset-*) 가 0 이라, 노치·홈 막대 값을 넣은 것처럼 스크립트를 바꿔 본다
  '화면맞춤': ['?role=admin', async ({ p, t, btn, tab, tap, see, step }) => {
    await step('노치 59·홈 막대 34: 머리글이 노치 아래, 탭바가 홈 막대 위', async () => {
      const bell = await p.getByLabel(/^알림/).first().boundingBox(); if (bell.y < 59) throw new Error(`머리글 y=${bell.y}`);
      const b = await p.getByRole('tab', { name: '홈' }).boundingBox(); const H = p.viewportSize().height; if (b.y + b.height > H - 34) throw new Error(`탭 아래 ${b.y + b.height} / ${H}`); });
    for (const [name, h] of [['주소창 펼침', 600], ['주소창 접힘', 760]])
      await step(`${name}(${h}px): 탭바가 바닥에 붙고 마지막 내용이 가리지 않음`, async () => {
        await p.setViewportSize({ width: 393, height: h }); await p.waitForTimeout(300);
        const b = await p.getByRole('tablist').boundingBox(); if (Math.abs(b.y + b.height - h) > 1) throw new Error(`탭바 바닥 ${b.y + b.height}`);
        await tab('홈'); await p.getByRole('button', { name: '공지', exact: true }).first().scrollIntoViewIfNeeded(); const l = await p.getByRole('button', { name: '공지', exact: true }).first().boundingBox(); if (l.y + l.height > b.y) throw new Error('탭바에 가림'); });
    await step('옆으로 넘치지 않음 (다섯 탭)', async () => { for (const n of ['홈', '경기', '팀', '정산', '내 정보']) { await tab(n); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) throw new Error(`${n} ${w}px`); } });
    await step('입력칸 확대 방지 설정(maximum-scale=1)이 있음', async () => { const v = await p.evaluate(() => document.querySelector('meta[name=viewport]').content); if (!/maximum-scale=1/.test(v) || !/viewport-fit=cover/.test(v)) throw new Error(v); });
  }, async ({ ctx }) => {
    await ctx.route(/\/index-.*\.js$/, async (r) => {
      const res = await r.fetch(); let n = 0;
      const body = (await res.text()).replace(/`\$\{[^`{}]*\}\(safe-area-inset-\$\{(\w+)\}\)`/g, (_, v) => { n++; return `({top:'59px',bottom:'34px',left:'0px',right:'0px'})[${v}]`; });
      if (n !== 1) results.push(['화면맞춤', '안전 영역 흉내 넣기', false, `바꾼 곳 ${n}`]);
      const { 'content-encoding': _, 'content-length': __, ...headers } = res.headers();
      await r.fulfill({ status: 200, headers, body });
    });
  }],
};
/** '확인'을 누른 순간부터: 시트가 화면 아래로 다 내려간 때 / 뒤 화면이 손가락을 받는 때 / 요소가 없어진 때 (ms) */
const closing = async (p) => {
  const run = p.evaluate(() => new Promise((done) => {
    const word = [...document.querySelectorAll('[dir=auto]')].filter((e) => e.innerText === '구장 정보' && e.closest('[aria-modal=true]')).at(-1);
    const tab = [...document.querySelectorAll('[role=tab]')].find((e) => e.innerText.trim() === '홈').getBoundingClientRect();
    const bar = document.querySelector('[role=tablist]'); const r = {}; let t0;
    addEventListener('touchend', () => { t0 = performance.now(); }, { once: true, capture: true });
    const step = () => {
      if (t0) {
        const ms = Math.round(performance.now() - t0);
        if (r.off == null && (!word.isConnected || word.getBoundingClientRect().top >= innerHeight)) r.off = ms;
        if (r.free == null && bar.contains(document.elementFromPoint(tab.x + tab.width / 2, tab.y + tab.height / 2))) r.free = ms;
        if (!word.isConnected) { r.gone = ms; return done(r); }
      }
      requestAnimationFrame(step);
    };
    step();
  }));
  await p.waitForTimeout(50);
  const b = await p.getByRole('button', { name: '확인', exact: true }).last().boundingBox();
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  return run;
};
/** ?start=1 첫 화면 → 로그인 화면 */
async function toLogin({ p, tap, see }) { await tap('시작하기'); await see('01 / 06'); await p.waitForTimeout(400); await tap('건너뛰기'); await see('이메일로 로그인'); await p.waitForTimeout(600); }
/** ?start=1 첫 화면 → 로그인 → 권한 건너뛰기 → 팀 시작 화면 */
async function toTeam(h) {
  const { p, tap, see, btn } = h;
  await toLogin(h);
  await tap('이메일로 로그인'); await see('다시 만나 반가워요'); await p.waitForTimeout(500); await tap('예시로 채우기'); await p.waitForTimeout(300); await btn('로그인').tap();
  await see('필요한 권한을 선택해 주세요'); await p.waitForTimeout(500); await tap('건너뛰기'); await see('내 팀 시작하기'); await p.waitForTimeout(500);
}
const vis1 = (p, role, name) => p.getByRole(role, { name }).filter({ visible: true }).first();

async function security() {
  if (only.length && !only.includes('보안')) return;
  const ok = (name, pass, note) => results.push(['보안', name, pass, note]);
  const get = (u, headers = {}) => fetch(u, { headers, redirect: 'manual' });
  const page = await get(base);
  const html = await page.text();
  const js = html.match(/src="(\/_expo[^"]+)"/)[1];
  const cookie = page.headers.get('set-cookie')?.split(';')[0];
  ok('키가 있으면 열림', page.status === 200);
  ok('쿠키: HttpOnly·Secure·SameSite, 키 원문 아님', /HttpOnly/.test(page.headers.get('set-cookie')) && /Secure/.test(page.headers.get('set-cookie')) && !cookie.includes(key));
  ok('noindex · no-referrer', /noindex/.test(page.headers.get('x-robots-tag')) && page.headers.get('referrer-policy') === 'no-referrer');
  const withCookie = await get(origin + js, { cookie });
  ok('쿠키가 있으면 자산 열림', withCookie.status === 200);
  const files = fs.readdirSync(path.join(home, 'builds', json('current.json').id), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => '/' + path.relative(path.join(home, 'builds', json('current.json').id), path.join(e.parentPath, e.name)).replaceAll('\\', '/'));
  // 방금 키로 받은 뒤에 물어본다 → Cloudflare 가 저장해 둔 사본을 내주는지도 같이 확인된다
  const open = (await Promise.all(files.map(async (f) => [f, (await get(origin + encodeURI(f))).status]))).filter(([, s]) => s !== 404);
  ok(`키 없이 파일 ${files.length}개 전부 404`, open.length === 0, open.slice(0, 3).join(' '));
  const again = await get(origin + js);
  ok('Cloudflare 가 자산을 저장하지 않음', withCookie.headers.get('cf-cache-status') !== 'HIT' && again.status === 404, `cf-cache-status=${withCookie.headers.get('cf-cache-status')}`);
  for (const [n, u] of [['첫 주소', '/'], ['틀린 키', `/${'A'.repeat(43)}/`], ['키 일부', `/${key.slice(0, 42)}/`], ['/index.html', '/index.html']]) ok(`${n} → 404`, (await get(origin + u)).status === 404);
  ok('/robots.txt 는 Cloudflare 자체 안내문뿐(우리 파일 없음)', !/킥데이|_expo/.test(await (await get(`${origin}/robots.txt`)).text()));
  ok('틀린 쿠키 → 404', (await get(origin + js, { cookie: `kp=${key}` })).status === 404);
  // 주소를 다듬지 않고 그대로 보내 본다 (로컬 서버에 직접)
  const raw = (p) => new Promise((r) => http.get({ host: '127.0.0.1', port, path: p, headers: { cookie } }, (x) => { x.resume(); r(x.statusCode); }));
  for (const p of ['/../config.json', '/..%2fconfig.json', '/%2e%2e/%2e%2e/config.json', '/..%5cconfig.json', `/${key}/../../state.json`, '/C:/Windows/win.ini', '/assets', '/assets/', '/_expo/', '/%00', '/%E0%A4%A']) { const s = await raw(p); ok(`폴더 밖·목록 ${p.replace(key, '<키>')} → 404`, s === 404, String(s)); }
}

const t0 = Date.now();
const browser = await webkit.launch({ headless: true });
const queue = Object.entries(groups);
await Promise.all([security(), ...Array.from({ length: Number(process.env.KP_JOBS ?? 3) }, async () => { for (let g; (g = queue.shift()); ) await phone(browser, g[0], ...g[1]); })]);
await browser.close();
if (!only.length || !only.includes('보안')) results.push(['네트워크', '앱이 바깥으로 보낸 요청 없음', outside.filter((x) => !x.endsWith('kickday.app')).length === 0, [...new Set(outside)].join(', ')]);
for (const [g, n, ok, note] of results.sort((a, b) => a[0].localeCompare(b[0], 'ko'))) console.log(`${ok ? 'PASS' : 'FAIL'} [${g}] ${n}${note ? ` — ${note}` : ''}`);
const bad = results.filter((r) => !r[2]).length;
console.log(`\n${results.length - bad}/${results.length} 통과 (${Math.round((Date.now() - t0) / 1000)}초)`);
process.exit(bad ? 1 : 0);
