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

/** 한 묶음 = 새 폰 하나(저장소 비어 있음). step 하나가 실패해도 다음을 계속한다 */
async function phone(browser, group, query, body, setup) {
  if (only.length && !only.includes(group)) return;
  const ctx = await browser.newContext({ ...devices['iPhone 15'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  p.setDefaultNavigationTimeout(25000);
  const dialogs = [];
  p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  p.on('request', (r) => { if (!r.url().startsWith(origin) && !/^(data|blob|about):/.test(r.url())) outside.push(`${group}: ${new URL(r.url()).host}`); });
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
    p, ctx, dialogs, t,
    btn: (name, exact = true) => ({ tap: async () => (await top(p.getByRole('button', { name, exact }))).tap() }), // name 은 글자 또는 정규식
    tap: async (text, exact = true) => (await top(p.getByText(text, { exact }))).tap(),
    see: (text, exact = true) => top(p.getByText(text, { exact })),
    gone: async (text) => { for (let i = 0; i < 40; i++) { if (!(await top(p.getByText(text, { exact: true }), 1).catch(() => 0))) return; await p.waitForTimeout(100); } throw new Error(`아직 보임: ${text}`); },
    label: (name) => ({ tap: async () => (await top(p.getByLabel(name, { exact: true }))).tap(), waitFor: () => top(p.getByLabel(name, { exact: true })), count: () => vis(p.getByLabel(name, { exact: true })).count() }),
    tab: async (name) => { await p.getByRole('tab', { name }).tap(); await p.waitForTimeout(450); },
    /** 홈 → 일정 화면 (탭바에는 없다) */
    cal: async () => { await h.tab('홈'); await h.btn('일정').tap(); await p.waitForTimeout(500); if (await t('한 달 보기').count()) await h.tap('한 달 보기'); await h.see(/^예정 경기/); await p.waitForTimeout(400); }, // 만든 뒤에는 그 날짜가 골라져 있다
    newMatch: async () => { await h.cal(); await h.btn('경기 만들기').tap(); await h.see('경기 만들고 알림 보내기'); await p.waitForTimeout(600); },
    /** 시트가 다 내려갈 때까지 */
    shut: async (text) => { await t(text).first().waitFor({ state: 'hidden' }); await p.waitForTimeout(200); },
    open: async (q = query) => { await p.goto(base + q); await t('경기 찾기').first().waitFor({ timeout: 25000 }); await p.waitForTimeout(400); /* 화면이 뜨는 순간의 누름은 가끔 빠진다 → 사람이 보고 누르는 만큼 기다린다 */ },
    step: async (name, fn) => {
      try { await fn(); results.push([group, name, true]); }
      catch (e) { results.push([group, name, false, `${e.message.split('\n')[0].slice(0, 160)} · 직전 입력 ${await p.evaluate(() => window.__ev.join(' | ')).catch(() => '')}`]); await p.screenshot({ path: path.join(shots, `fail-${group}-${results.length}.png`) }).catch(() => {}); }
    },
  };
  await p.addInitScript(() => { window.__ev = []; const t0 = Date.now(); for (const n of ['touchstart', 'touchend', 'touchcancel', 'click', 'scroll']) addEventListener(n, (e) => { window.__ev.push(`${Date.now() - t0}${n}:${(e.target.innerText ?? '').slice(0, 8).replace(/\s/g, ' ')}`); if (window.__ev.length > 12) window.__ev.shift(); }, true); });
  // 이 PC 에서 소리가 나지 않게: 재생을 막는다. 그래서 소리는 여기서 확인하지 않는다
  await ctx.addInitScript(() => { HTMLMediaElement.prototype.play = function () { this.muted = true; return Promise.resolve(); }; });
  await setup?.(h);
  try { await h.open(); await body(h); } catch (e) { results.push([group, '열기', false, e.message.split('\n')[0]]); }
  await p.screenshot({ path: path.join(shots, `end-${group}.png`) }).catch(() => {});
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
    await step('알림 벨 → 목록, 닫으면 바로 점이 사라지고 새로고침 후에도 읽음', async () => { await label('알림 1개 안 읽음').tap(); await see('새 공지가 올라왔어요'); await p.mouse.click(20, 640); await gone('새 공지가 올라왔어요'); await label('알림').waitFor(); await open(); await p.waitForTimeout(400); await label('알림').waitFor(); });
    await step('참석 현황: 참석·보류·불참·미응답 전환', async () => {
      await btn('참석 명단').tap(); await see('참석 현황'); await see('김민준');
      const to = async (n, who) => { await vis1(p, 'tab', n).tap(); await see(who); };
      await to('불참 1', '김범준'); await to('보류 0', '해당하는 팀원이 없어요.'); await to('미응답 2', '한도현'); await to('참석 9', '이서준'); });
    await step('미응답자에게 알림 보내기 → 뒤로 가기', async () => { await label('미응답자 2명에게 알림 보내기').tap(); await see('2명에게 알림을 보냈어요'); await label('미응답자에게 알림을 보냈어요').waitFor(); await label('뒤로 가기').tap(); await see('경기 찾기'); });
    for (const [b, s] of [['경기 찾기', '아직 찾을 수 있는 경기가 없어요'], ['팀 관리', '초대 코드'], ['정산', '납부 현황'], ['일정', /^예정 경기/], ['매치데이', '지금 할 일']])
      await step(`'${b}' 버튼 → 화면 이동`, async () => { await tab('홈'); await btn(b).tap(); await see(s); });
    await step("'공지' → 팀 공지 목록", async () => { await tab('홈'); await btn('공지').tap(); await see('토요일은 흰색 상의 챙겨 주세요'); await open(); });
    await step('경기 카드 → 경기 상세 → 뒤로', async () => { await tap('20:00'); await see('경기 안내'); await label('뒤로 가기').tap(); await see('경기 찾기'); });
    await step("'이후 일정' 줄 → 상세, 전체 보기 → 일정", async () => { await btn('성수 하이파이브 2구장', false).tap(); await see('대외전 vs FC 왕십리'); await label('뒤로 가기').tap(); await label('이후 일정 전체 보기').tap(); await see(/^예정 경기/); });
    for (const [n, go, s] of [['회비', /입금 확인 2건/, '납부 현황'], ['공지', '토요일은 흰색 상의 챙겨 주세요', '이번 자체전은 흰색 상의를 입고 진행해요.'], ['투표', '연말 회식 언제가 좋을까요?', '초대 코드']])
      await step(`'팀 소식' ${n} 줄`, async () => { await open(); await tap(go); await see(s); });
    await step("'팀 소식' 전체 보기 → 알림 목록", async () => { await open(); await label('팀 소식 전체 보기').tap(); await see('새 공지가 올라왔어요'); await open(); });
    await step('모집 배너 → 안내 화면 → 초대 코드', async () => { await tab('홈'); await tap('지금, 함께할 팀원을 모집해보세요!'); await see('모집 글은 아직 올릴 수 없어요'); await btn('초대 코드 보기').tap(); await see('SAMPLE-01'); });
    for (const [n, s] of [['홈', '팀 관리'], ['경기', '아직 찾을 수 있는 경기가 없어요'], ['팀', '초대 코드'], ['정산', '납부 현황'], ['내 정보', '로그아웃']])
      await step(`탭 '${n}'`, async () => { await tab(n); await see(s); });
    await step('경기 탭 → 팀 일정 보기', async () => { await tab('경기'); await btn('팀 일정 보기').tap(); await see(/^예정 경기/); });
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
    await step('정원 찬 경기 → 대기 신청 → 대기 1번 → 명단에도 대기 1번', async () => { await cal(); await btn(/정원 마감/).tap(); await btn('대기 신청').tap(); await see('대기 1번'); await label('경기 안내 참석 명단').tap(); await see('참석 현황'); await see('대기 1번'); });
    await step('매치데이 열기', async () => { await open(); await tap('20:00'); await see('경기 안내'); await btn('매치데이 열기').tap(); await see('지금 할 일'); });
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
        if (left[0] !== 4 || left[1]) throw new Error(`남은 것 ${left}`);
        await btn('참석').tap(); await see('참석으로 저장했어요.', false); await tap('20:00'); await see('경기 안내'); await label('뒤로 가기').tap(); await cal(); await tab('팀'); await see('공지사항'); await tab('정산'); await see(/^(납부 현황|송금 방법 보기)$/); await tab('홈'); await btn('매치데이').tap(); await see(q.includes('today') ? '체크인' : '지금 할 일'); });
  }],
  '팀장-팀': ['?role=admin', async ({ p, t, btn, tap, see, gone, tab, open, step, label, dialogs }) => {
    await tab('팀');
    await step('초대 코드 복사', async () => { await tap('복사'); await see(/복사됨|복사했|완료/); });
    await step('엠블럼 → 준비 중 안내', async () => { await label('팀 엠블럼 수정').tap(); await p.waitForTimeout(300); if (!dialogs.some((d) => d.includes('준비 중'))) throw new Error('안내 없음'); });
    await step('공지 쓰기', async () => { await label('공지 작성').tap(); await p.waitForTimeout(700); await p.getByPlaceholder('제목').fill('확인용 공지'); await p.getByPlaceholder('내용').fill('본문입니다'); await tap('저장'); await gone('저장'); await see('확인용 공지'); });
    await step('공지 열기 · 수정', async () => { await tap('확인용 공지'); await see('본문입니다'); await label('더보기').tap(); await tap('수정'); await p.waitForTimeout(700); await p.getByPlaceholder('제목').fill('고친 공지'); await tap('저장'); await gone('저장'); await see('고친 공지'); });
    await step('투표 만들기', async () => { await label('투표 만들기').tap(); await p.waitForTimeout(700); await p.getByPlaceholder('질문').fill('유니폼 색?'); await p.getByPlaceholder('선택지 1').fill('흰색'); await p.getByPlaceholder('선택지 2').fill('검정'); await tap('만들기'); await see('유니폼 색?'); });
    await step('투표 참여', async () => { await gone('만들기'); await tap('흰색'); await see('1명 참여'); });
    await step('멤버 전체보기 · 실력 바꾸기 · 총무 임명 · 내보내기', async () => {
      await tap('전체보기', false); await see('멤버 (12)'); await p.waitForTimeout(500); const lv = t(/실력 ?상|^상$/); const n = await lv.count(); if (!n) throw new Error('실력 버튼 못 찾음'); await lv.last().tap(); await p.waitForTimeout(500); if ((await lv.count()) !== n - 1) throw new Error('실력이 안 바뀜'); await tap('총무 임명'); await p.waitForTimeout(500);
      if ((await t('총무 임명').count()) !== 10) throw new Error('임명 안 됨'); await t('내보내기').last().tap(); await see('멤버 (11)'); await label('닫기').tap(); });
    await step('팀 설정 저장 → 다시 열어도 유지', async () => {
      await tap('팀 설정'); await see('정기모임'); await p.waitForTimeout(500); await p.getByPlaceholder('10000').fill('13000'); await tap('저장'); await see('저장됐어요');
      await open(); await tab('팀'); await tap('팀 설정'); await see('정기모임'); await p.waitForTimeout(400); if ((await p.getByPlaceholder('10000').inputValue()) !== '13000') throw new Error('값이 안 남음'); await label('뒤로').tap(); await see('초대 코드'); });
  }],
  // 계좌는 예시 번호(000-…)만 쓴다
  '팀장-정산': ['?role=admin', async ({ p, t, btn, tap, see, gone, tab, open, step, label, shut, dialogs }) => {
    await tab('정산');
    const seg = (n) => vis1(p, 'tab', n).tap();
    await step('진행 카드: 모인 금액·완료 인원·비율', async () => { await see('60,000원'); await see('4명 완료 · 전체 10명'); await see('40%'); });
    await step('정산 계좌 시트 → 번호 복사 → 닫기', async () => { await tap('정산 계좌'); await see('000-0000-0000'); await tap('계좌번호 복사'); await see('계좌번호를 복사했어요'); await p.waitForTimeout(500); await p.touchscreen.tap(196, 60); await shut('000-0000-0000'); });
    await step('납부 현황 전환: 미납·완료·확인 대기', async () => { await seg('미납 4'); await see('한승우'); await seg('완료 4'); await see('김민준'); await seg('확인 대기 2'); await see('조현우'); });
    await step('한 명 입금 확인 → 50%', async () => { await label('조현우 입금 확인').tap(); await see('조현우님 입금을 확인했어요'); await see('50%'); await see('5명 완료 · 전체 10명'); });
    await step('미납자 알림', async () => { await tap('미납 4명에게만 알림 보내기'); await see('4명에게 알림을 보냈어요'); await see('미납자에게 알림을 보냈어요'); });
    await step('송금 표시가 없는 사람 납부 처리는 한 번 더 물음', async () => { await seg('미납 4'); await label('한승우 납부 처리').tap(); await see('한승우님 입금을 확인했어요'); if (!dialogs.some((d) => d.includes('한승우님은 아직'))) throw new Error('묻지 않음'); await see('60%'); });
    await step('새로고침해도 입금 확인이 남음', async () => { await open(); await tab('정산'); await see('60%'); });
    await step('모두 납부 → 정산 완료 → 정산 없음 화면', async () => { await label('박도윤 입금 확인').tap(); await see('70%'); for (const [n, v] of [['김범준', 80], ['정지우', 90], ['윤서진', 100]]) { await label(`${n} 납부 처리`).tap(); await see(`${v}%`); } await tap('정산 완료'); await see('정산을 완료했어요. 지난 내역에서 볼 수 있어요'); await see('진행 중인 정산이 없어요'); });
    await step('지난 내역 4건(방금 끝낸 것 포함) → 뒤로', async () => { await tap('지난 내역'); await see('완료된 정산 4건'); await see('590,000원'); await label('뒤로 가기').tap(); await see('진행 중인 정산이 없어요'); });
    await step('새로고침해도 완료가 남음', async () => { await open(); await tab('정산'); await see('진행 중인 정산이 없어요'); });
  }],
  '팀장-정산만들기': ['?role=admin', async ({ p, btn, tap, see, gone, tab, open, step, label, shut }) => {
    await tab('정산');
    const total = () => p.getByLabel('총 금액 (원)', { exact: true }).filter({ visible: true });
    const save = () => tap('정산 요청하기');
    await step('입금 표시한 2명 한꺼번에 확인', async () => { await tap('2명 모두 입금 확인'); await see('2명 입금을 확인했어요'); await see('60%'); });
    await step('새 정산 → 금액 없이 누르면 안내', async () => { await btn('새 정산').tap(); await see('정산 대상'); await p.waitForTimeout(600); await save(); await see('총 금액을 입력해 주세요'); });
    await step('다른 경기 고르기', async () => { const d = (n) => { const x = new Date(`${kstDate(n)}T12:00:00+09:00`); return `${x.getMonth() + 1}월 ${x.getDate()}일`; }; await label('다른 경기 고르기').tap(); await see('19일 지났어요'); await p.waitForTimeout(500); await tap('19일 지났어요'); await shut('19일 지났어요'); await see(new RegExp(`^${d(-19)}.*자체전$`)); await label('다른 경기 고르기').tap(); await p.waitForTimeout(500); await tap(/^[45]일 지났어요$/); await see(new RegExp(`^${d(-5)}.*자체전$`)); await p.waitForTimeout(500); });
    await step('1인당 금액 · 대상에서 한 명 빼기', async () => { await total().fill('90000'); await see('9,000원'); await tap('경기 참석자 전원'); await see('10명으로 나누기'); await p.waitForTimeout(500); await label('한승우').tap(); await tap('9명으로 나누기'); await shut('9명으로 나누기'); await see('참석자 10명 중 9명'); await see('10,000원'); });
    await step('계좌 등록 → 은행 고르기(목록) → 저장 → 만들던 값 유지', async () => {
      await tap('입금 계좌'); await see('입금받을 계좌를 확인해 주세요'); await p.waitForTimeout(600); await tap('킥데이은행'); await see('은행 목록'); await p.waitForTimeout(500); await btn('토스뱅크').tap(); await shut('은행 목록'); await see('토스뱅크');
      await p.getByLabel('계좌번호', { exact: true }).fill('000-1111-0000'); await p.getByLabel('예금주', { exact: true }).fill('예시 예금주'); await tap('계좌 저장하고 돌아가기'); await see('계좌를 저장했어요'); await see('토스뱅크 000-1111-0000'); await see('10,000원'); });
    await step('은행 검색 · 직접 입력 · 짧은 번호 안내', async () => {
      await p.waitForTimeout(600); await tap('입금 계좌'); await see('입금받을 계좌를 확인해 주세요'); await p.waitForTimeout(600); await tap('토스뱅크'); await see('은행 목록'); await p.waitForTimeout(500); await p.getByLabel('은행 이름', { exact: true }).fill('신'); await see('신협'); await see('신한은행'); await gone('카카오뱅크');
      await p.getByLabel('은행 이름', { exact: true }).fill('예시은행'); await tap('‘예시은행’ 직접 입력'); await shut('은행 목록'); await see('예시은행'); const no = p.getByLabel('계좌번호', { exact: true }); await no.fill('000'); await tap('계좌 저장하고 돌아가기'); await see('계좌번호를 확인해 주세요'); await no.fill('000-2222-0000'); await tap('계좌 저장하고 돌아가기'); await see('예시은행 000-2222-0000'); await p.waitForTimeout(600); });
    await step('정산 요청 → 새 정산이 열리고 앞 정산도 남음', async () => { await save(); await see('9명에게 10,000원씩 정산을 만들었어요'); await see('0명 완료 · 전체 9명'); await see('다른 진행 중 정산'); await see(/^150,000원 · 확인 전 4명$/); });
    await step('다른 진행 중 정산으로 바꾸기', async () => { await tap(/^150,000원 · 확인 전 4명$/); await see('6명 완료 · 전체 10명'); await see(/^90,000원 · 확인 전 9명$/); });
    await step('앞 정산의 계좌는 그대로', async () => { await tap('정산 계좌'); await see('000-0000-0000'); await p.waitForTimeout(500); await tap('다음 정산 계좌 바꾸기'); await see('입금받을 계좌를 확인해 주세요'); await see('예시은행'); await label('뒤로 가기').tap(); await see('납부 현황'); });
    await step('새로고침해도 두 정산이 남음', async () => { await open(); await tab('정산'); await see('0명 완료 · 전체 9명'); await see('다른 진행 중 정산'); });
    await step('정산할 경기 → 정산 없이 끝내기', async () => { await tap(/^참석 10명 · /); await see('정산 대상'); await p.waitForTimeout(600); await tap('정산 없이 끝내기'); await see('정산 없이 끝냈어요'); await gone('정산할 경기'); await btn('새 정산').tap(); await see('정산할 경기가 없어요'); });
  }],
  '매치데이-전': ['?role=admin', async ({ p, btn, tap, see, tab, step }) => {
    await btn('매치데이').tap();
    await step('참석 투표', async () => { await btn('참석').tap(); await see('참석으로 바꿨어요'); });
    await step('랜덤 분배 · 선수 팀 옮기기 · 팀 추가', async () => { await tap('랜덤 분배'); await see('다시 분배'); const y = async () => { await p.waitForTimeout(500); const [a, b] = [await (await see('이서준', false)).boundingBox(), await (await see('B팀', false)).boundingBox()]; return Math.abs(a.x - b.x) < 60; }; const was = await y(); await tap('이서준', false); if ((await y()) === was) throw new Error('팀이 안 바뀜'); await tap('팀 추가'); await see('C팀'); });
  }],
  '매치데이-당일': ['?role=admin&today=1', async ({ p, t, btn, tap, see, tab, open, step, label }) => {
    await btn('참석').tap(); await see('참석으로 저장했어요.', false); await btn('매치데이').tap();
    await step('체크인', async () => { await tap('체크인'); await see('1 / 10'); });
    await step('다른 사람 체크인(팀장)', async () => { await label('이서준 체크인').tap(); await see('2 / 10'); });
    // 타이머 시작·호루라기는 누르지 않는다 (CEO 지시: 음소거로도 검사하지 않음) — 미검증으로 보고
    await step('득점 추가 → 점수', async () => { await label('A팀 득점 추가').tap(); await see('1', true); await label('마지막 골 되돌리기').waitFor(); });
    await step('득점 되돌리기', async () => { await label('마지막 골 되돌리기').tap(); await p.waitForTimeout(500); if (await label('마지막 골 되돌리기').count()) throw new Error('골이 남음'); });
    await step('쿼터 종료 저장', async () => { await label('B팀 득점 추가').tap(); await tap('1쿼터 종료 저장'); await see('2쿼터 종료 저장'); });
    await step('경기 종료 → MVP 투표', async () => { await tap('경기 종료'); await see('경기 리포트'); await label('이서준 MVP 투표').tap(); await see('1표'); });
    await step('새로고침해도 기록이 남음', async () => { await open(); await btn('매치데이').tap(); await see('경기 리포트'); await see('1표'); });
  }],
  '팀원': ['?role=member', async ({ p, t, btn, tap, see, gone, tab, open, step, label, cal, shut }) => {
    await step('팀장 전용 버튼이 없음', async () => { if (await t('경기 만들기').count()) throw new Error('경기 만들기가 보임'); });
    await step('참석 투표 → 저장 안내 줄 → 구장 정보', async () => { await btn('참석').tap(); await see('참석으로 저장했어요.', false); await label('구장 정보 보기').tap(); await see('주차 안내'); await p.waitForTimeout(700); await btn('확인').tap(); await t('주차 안내').first().waitFor({ state: 'hidden' }); });
    await step('참석 현황에 알림 보내기 버튼이 없음', async () => { await btn('참석 명단').tap(); await see('참석 현황'); if (await p.getByText('미응답자에게 알림 보내기').count()) throw new Error('보임'); await label('뒤로 가기').tap(); await see('경기 찾기'); });
    await step('공지 배너 → 공지 내용', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); await open(); });
    await step('일정·상세에 팀장용 버튼이 없음', async () => { await cal(); if (await t('경기 만들기').count()) throw new Error('만들기 보임'); await btn('성수 하이파이브 2구장', false).tap(); await see('경기 안내'); if ((await label('경기 관리').count()) || (await t('구장 예약').count()) || (await t('실내로 변경').count())) throw new Error('관리 보임'); await label('뒤로 가기').tap(); });
    await step('정산 버튼 → 내 정산(팀장용 버튼 없음)', async () => { await tab('홈'); await btn('정산').tap(); await see('내 정산'); await see('입금 전'); await see('총 150,000원 · 10명 균등 분할'); for (const x of ['새 정산', '납부 현황', '정산할 경기']) if (await t(x).count()) throw new Error(`${x} 보임`); });
    await step('팀원도 지난 정산 보기 → 뒤로', async () => { await tab('홈'); await tab('정산'); await tap('지난 내역'); await see('완료된 정산 3건'); await label('뒤로 가기').tap(); await see('송금 방법 보기'); });
    await step('입금 계좌 → 번호 복사 → 닫기', async () => { await tap('킥데이은행 · 김민준'); await see('정산 계좌'); await tap('계좌번호 복사'); await see('계좌번호를 복사했어요'); await p.waitForTimeout(500); await p.touchscreen.tap(196, 60); await shut('정산 계좌'); });
    await step('송금 방법 → 송금했어요 → 확인 대기', async () => { await tap('송금 방법 보기'); await see('어떻게 송금할까요?'); await p.waitForTimeout(500); await tap('송금했어요'); await see('팀장에게 송금했다고 알렸어요'); await see('확인 대기'); await shut('어떻게 송금할까요?'); });
    await step('새로고침해도 확인 대기', async () => { await open(); await tab('정산'); await see('확인 대기'); });
    await step('송금 표시 취소 → 입금 전, 새로고침 후 유지', async () => { await tap('아직 안 보냈어요'); await see('송금 표시를 취소했어요'); await see('입금 전'); await open(); await tab('정산'); await see('입금 전'); await see('송금 방법 보기'); });
    await step('팀 투표 참여', async () => { await tab('팀'); await tap('수요일 경기 후', false); await see(/6명|6표/); });
    await step('공지 열기', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); });
  }],
  '팀장-더': ['?role=admin', async ({ cal, newMatch, p, tap, see, gone, tab, step, label }) => {
    await tab('팀');
    await step('공지 삭제', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await p.waitForTimeout(500); await label('더보기').tap(); await tap('삭제'); await gone('토요일은 흰색 상의 챙겨 주세요'); });
    await step('투표 삭제', async () => { await label('삭제').tap(); await gone('연말 회식 언제가 좋을까요?'); });
    await step('팀 대표 지역 바꾸기', async () => { await tap('서울 송파구'); await p.waitForTimeout(800); await p.getByLabel('구장명 검색').fill('성수'); await tap('성수 하이퍼풋살'); await see('이 구장으로 선택'); await p.waitForTimeout(600); await tap('이 구장으로 선택'); await p.waitForTimeout(1200); await see('초대 코드'); await see('성수 하이퍼풋살'); });
  }],
  '팀장-반복': ['?role=admin', async ({ cal, newMatch, p, tap, see, step, label }) => {
    await step('매주 반복 12경기 한 번에', async () => { await newMatch(); await tap(/^최근 이용한/); await tap('매주 같은 요일에 반복'); await tap('경기 만들고 알림 보내기'); await see('12경기를 만들었어요'); await see('한 달 보기'); await p.waitForTimeout(600); await cal(); await label('다음 달').tap(); await see(/^예정 경기 [4-6]$/); });
  }],
  '팀원-당일': ['?role=member&today=1', async ({ p, t, btn, tap, see, step }) => {
    await btn('참석').tap(); await see('참석으로 저장했어요.', false); await btn('매치데이').tap();
    await step('팀원 본인 체크인', async () => { await tap('체크인'); await see('1 / 10'); });
    await step('팀원에게는 득점·경기 종료 버튼이 없음', async () => { if (await t('경기 종료').count()) throw new Error('보임'); });
  }],
  '로그인전': ['?role=member', async ({ p, tap, see, tab, step }) => {
    await tab('내 정보'); await tap('로그아웃');
    await step('회원가입 화면 열기', async () => { await tap('이메일로 회원가입'); await p.waitForTimeout(700); if ((await p.getByRole('textbox').count()) < 2) throw new Error('입력칸 없음'); });
    await p.reload(); await see('경기 찾기'); await tab('내 정보'); await tap('로그아웃');
    await step('비밀번호 찾기 화면 열기', async () => { await tap('비밀번호 찾기'); await p.waitForTimeout(700); if (!(await p.getByRole('textbox').count())) throw new Error('입력칸 없음'); });
  }],
  '내정보': ['?role=admin', async ({ p, t, btn, tap, see, tab, step, ctx }) => {
    await tab('내 정보');
    await step('계정 삭제 시트 → 취소', async () => { await tap('계정 삭제'); await see('계정을 삭제할까요?'); await see('킥데이 FC', false); await p.waitForTimeout(500); await tap('취소'); });
    await step('약관 → 새 창으로 kickday.app', async () => { await ctx.route(/kickday\.app/, (r) => r.abort()); await Promise.all([ctx.waitForEvent('page'), tap('이용약관')]); });
    await step('로그아웃 → 로그인 화면', async () => { await p.waitForTimeout(400); await tap('로그아웃'); await see('비밀번호 찾기'); });
    await step('간편 로그인은 안내만', async () => { await tap('간편 로그인'); await p.waitForTimeout(500); await tap('카카오'); await p.waitForTimeout(700); await see(/실패|준비|환경변수/); await p.waitForTimeout(500); });
    await step('이메일 로그인 → 홈', async () => { await tap('이메일로 로그인'); await p.waitForTimeout(500); await p.getByPlaceholder('이메일').fill('a@example.com'); await p.getByPlaceholder('비밀번호').fill('preview123'); await p.getByPlaceholder('비밀번호').press('Enter'); await p.waitForTimeout(600); if (!(await t('경기 찾기').count())) await tap('로그인'); await see('경기 찾기'); });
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
