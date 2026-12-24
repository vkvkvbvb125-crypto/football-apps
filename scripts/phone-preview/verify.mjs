// 켜져 있는 미리보기를 터널 주소로 열어 WebKit(iPhone 크기·터치)에서 실제로 눌러 본다. 창은 띄우지 않는다.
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
const kstDay = (offset) => new Date(Date.now() + 9 * 3600_000 + offset * 86400_000).getUTCDate();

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
        const hit = await el.evaluate((e) => { e.scrollIntoView({ block: 'nearest' }); const probe = () => { const b = e.getBoundingClientRect(); const x = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!x && (e.contains(x) || x.contains(e) && x.closest('[role=tabpanel],body') !== x && x.getBoundingClientRect().height < b.height + 80); }; return probe() || (e.scrollIntoView({ block: 'center' }), probe()); }).catch(() => false);
        if (hit) return el;
      }
    throw new Error(`맨 위에 안 보임: ${l}`);
  };
  const h = {
    p, ctx, dialogs, t,
    btn: (name, exact = true) => ({ tap: async () => (await top(p.getByRole('button', { name, exact }))).tap() }),
    tap: async (text, exact = true) => (await top(p.getByText(text, { exact }))).tap(),
    see: (text, exact = true) => top(p.getByText(text, { exact })),
    gone: async (text) => { for (let i = 0; i < 40; i++) { if (!(await top(p.getByText(text, { exact: true }), 1).catch(() => 0))) return; await p.waitForTimeout(100); } throw new Error(`아직 보임: ${text}`); },
    label: (name) => ({ tap: async () => (await top(p.getByLabel(name, { exact: true }))).tap(), waitFor: () => top(p.getByLabel(name, { exact: true })), count: () => vis(p.getByLabel(name, { exact: true })).count() }),
    tab: async (name) => { await p.getByRole('tab', { name }).tap(); await p.waitForTimeout(450); },
    /** 홈 → 일정 화면 (탭바에는 없다) */
    cal: async () => { await h.tab('홈'); await h.btn('일정').tap(); await h.see(/^(이후|다른) 일정$/); await p.waitForTimeout(400); },
    newMatch: async () => { await h.cal(); await h.btn('경기 만들기').tap(); await p.waitForTimeout(900); },
    open: async (q = query) => { await p.goto(base + q); await t('경기 찾기').first().waitFor({ timeout: 25000 }); },
    step: async (name, fn) => {
      try { await fn(); results.push([group, name, true]); }
      catch (e) { results.push([group, name, false, e.message.split('\n')[0].slice(0, 160)]); await p.screenshot({ path: path.join(shots, `fail-${group}-${results.length}.png`) }).catch(() => {}); }
    },
  };
  await p.addInitScript(() => { const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.addEventListener('playing', () => { window.__played = (window.__played ?? 0) + 1; }); return play.call(this); }; });
  await setup?.(h);
  try { await h.open(); await body(h); } catch (e) { results.push([group, '열기', false, e.message.split('\n')[0]]); }
  await p.screenshot({ path: path.join(shots, `end-${group}.png`) }).catch(() => {});
  await ctx.close();
}

const day = kstDay(2);
const groups = {
  '팀장-홈': ['?role=admin', async ({ p, t, btn, tap, see, gone, tab, open, step, label }) => {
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
    await step('알림 벨 → 목록, 새로고침 후 읽음', async () => { await label('알림 1개 안 읽음').tap(); await see('새 공지가 올라왔어요'); await p.mouse.click(20, 640); await gone('새 공지가 올라왔어요'); await open(); await p.waitForTimeout(400); await label('알림').waitFor(); });
    await step('참석 현황: 참석·보류·불참·미응답 전환', async () => {
      await btn('참석 명단').tap(); await see('참석 현황'); await see('김민준');
      const to = async (n, who) => { await vis1(p, 'tab', n).tap(); await see(who); };
      await to('불참 1', '김범준'); await to('보류 0', '해당하는 팀원이 없어요.'); await to('미응답 2', '한도현'); await to('참석 9', '이서준'); });
    await step('미응답자에게 알림 보내기 → 뒤로 가기', async () => { await label('미응답자 2명에게 알림 보내기').tap(); await label('미응답자에게 알림을 보냈어요').waitFor(); await label('뒤로 가기').tap(); await see('경기 찾기'); });
    for (const [b, s] of [['경기 찾기', '아직 찾을 수 있는 경기가 없어요'], ['팀 관리', '초대 코드'], ['정산', '정산 만들기'], ['일정', /^(이후|다른) 일정$/], ['매치데이', '지금 할 일']])
      await step(`'${b}' 버튼 → 화면 이동`, async () => { await tab('홈'); await btn(b).tap(); await see(s); });
    await step("'공지' → 팀 공지 목록", async () => { await tab('홈'); await btn('공지').tap(); await see('토요일은 흰색 상의 챙겨 주세요'); await open(); });
    await step('경기 카드 → 그날 일정', async () => { await btn('잠실 풋살파크 A구장', false).tap(); await see('참석 명단 보기'); });
    await step('모집 배너 → 안내 화면 → 초대 코드', async () => { await tab('홈'); await tap('지금, 함께할 팀원을 모집해보세요!'); await see('모집 글은 아직 올릴 수 없어요'); await btn('초대 코드 보기').tap(); await see('SAMPLE-01'); });
    for (const [n, s] of [['홈', '팀 관리'], ['경기', '아직 찾을 수 있는 경기가 없어요'], ['팀', '초대 코드'], ['정산', '정산 만들기'], ['내 정보', '로그아웃']])
      await step(`탭 '${n}'`, async () => { await tab(n); await see(s); });
    await step('경기 탭 → 팀 일정 보기', async () => { await tab('경기'); await btn('팀 일정 보기').tap(); await see(/^(이후|다른) 일정$/); });
  }],
  '팀장-경기': ['?role=admin', async ({ cal, newMatch, p, t, btn, tap, see, gone, tab, open, step, label, dialogs }) => {
    await cal();
    await step('달 넘기기', async () => { const [y, m] = [new Date().getFullYear(), new Date().getMonth() + 1]; const title = (k) => `${m + k > 12 ? y + 1 : y}년 ${((m + k - 1) % 12) + 1}월`; const x = await t(title(0)).first().boundingBox(); await p.touchscreen.tap(x.x + x.width + 40, x.y + x.height / 2); await see(title(1)); await p.touchscreen.tap(x.x - 40, x.y + x.height / 2); await see(title(0)); });
    await step('일정 줄 → 경기 상세', async () => { await tap('잠실 풋살파크 A구장', false); await see('참석 명단 보기'); });
    await step('상세에서 투표', async () => { await btn('참석').tap(); await see('참석으로 바꿨어요'); });
    await step('정원 찬 경기 → 대기 신청 → 대기 1번', async () => { await tap('성수 하이퍼풋살 2구장', false); await btn('대기 신청').tap(); await see('대기 1번'); });
    await step('참석 명단 보기 → 대기 1번 표시 → 뒤로', async () => { await tap('참석 명단 보기'); await see('참석 현황'); await see('대기 1번'); await label('뒤로 가기').tap(); await see('참석 명단 보기'); });
    await step('구장 예약 기록 저장 → 1인당 금액', async () => { await tap('구장 예약', false); await p.waitForTimeout(700); await p.getByPlaceholder('0', { exact: true }).fill('120000'); await see('1인당 12,000원', false); await tap('저장하고 정산에 반영'); await see('저장했어요', false); await tap('확인'); await see('120,000원', false); });
    await step('경기 수정 (쿼터 시간)', async () => { await label('더보기').tap(); await tap('수정'); await p.waitForTimeout(700); await p.getByPlaceholder('10', { exact: true }).fill('15'); await tap('저장'); await gone('저장'); await label('더보기').tap(); await tap('수정'); await p.waitForTimeout(600); if ((await p.getByPlaceholder('10', { exact: true }).inputValue()) !== '15') throw new Error('값이 안 남음'); await tap('취소'); await gone('취소'); });
    await step('경기 삭제', async () => { await label('더보기').tap(); await tap('삭제'); await gone('참석 명단 보기'); if (!dialogs.length) throw new Error('확인 창 없음'); });
    await step('경기 만들기 (즐겨찾기 구장) → 목록에 생김, 새로고침 후 유지', async () => {
      await newMatch();
      await tap('잠실 풋살파크 A구장', false); await tap('경기 만들고 알림 보내기'); await gone('경기 만들고 알림 보내기'); await open(); await cal(); await see('3경기'); });
    await step('장소 검색 → 고르기', async () => { await newMatch(); await tap('장소 검색'); await p.waitForTimeout(700); const i = p.getByPlaceholder('구장 이름이나 지역으로 검색'); await i.fill('왕십리'); await p.waitForTimeout(1500); await tap('왕십리 풋살장'); await p.waitForTimeout(500); await see('왕십리 풋살장'); });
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
  '팀장-정산': ['?role=admin', async ({ p, btn, tap, see, gone, tab, open, step }) => {
    await tab('정산');
    await step('계좌 복사', async () => { await tap('복사'); await see(/복사됨|복사했|완료/); });
    await step('미확인만 보기', async () => { await tap('미확인만 6'); await tap('미확인만 6'); });
    await step('입금 표시한 사람 한꺼번에 확인', async () => { await tap('입금 표시 2명 선택'); await tap('2명 입금 확인'); await see('60%'); });
    await step('미납자 알림', async () => { await tap('미납 4명에게 알림 보내기'); await see('독촉 알림을 보냈어요'); });
    await step('전원 확인 → 정산 완료 처리', async () => { for (const n of ['김범준 (나)', '정지우', '윤서진', '한승우']) await tap(n, false); await tap('4명 입금 확인'); await tap('정산 완료 처리'); await gone('정산 완료 처리'); });
    await step('정산 만들기 → 1인당 금액, 면제', async () => { await tap('정산 만들기'); await p.waitForTimeout(700); await p.getByPlaceholder('0', { exact: true }).fill('90000'); await see('9,000원'); await tap('한승우'); await see('10,000원'); await tap('9명에게 정산 요청 보내기'); await see('정산 대상 9명', false); });
    await step('새로고침해도 정산이 남음', async () => { await open(); await tab('정산'); await see('정산 대상 9명', false); });
  }],
  '팀장-정산없이': ['?role=admin', async ({ tap, gone, tab, step }) => {
    await step('정산 없이 종료', async () => { await tab('정산'); await tap('정산 없이 종료'); await gone('정산 없이 종료'); });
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
    await step('타이머 시작 · 일시정지 · 1분 추가 · 초기화', async () => { await tap('시작'); await p.waitForTimeout(1300); await tap('일시정지'); await see('계속'); await see(/^0?9:5\d$/); await tap('1분'); await see(/^10:5\d$/); await tap('초기화'); await see('시작'); });
    await step('호루라기 소리 재생', async () => { const n = await p.evaluate(() => window.__played); if (!n) throw new Error('재생 안 됨'); });
    await step('득점 추가 → 점수', async () => { await label('A팀 득점 추가').tap(); await see('1', true); await label('마지막 골 되돌리기').waitFor(); });
    await step('득점 되돌리기', async () => { await label('마지막 골 되돌리기').tap(); await p.waitForTimeout(500); if (await label('마지막 골 되돌리기').count()) throw new Error('골이 남음'); });
    await step('쿼터 종료 저장', async () => { await label('B팀 득점 추가').tap(); await tap('1쿼터 종료 저장'); await see('2쿼터 종료 저장'); });
    await step('경기 종료 → MVP 투표', async () => { await tap('경기 종료'); await see('경기 리포트'); await label('이서준 MVP 투표').tap(); await see('1표'); });
    await step('새로고침해도 기록이 남음', async () => { await open(); await btn('매치데이').tap(); await see('경기 리포트'); await see('1표'); });
  }],
  '팀원': ['?role=member', async ({ p, t, btn, tap, see, gone, tab, open, step, label, cal }) => {
    await step('팀장 전용 버튼이 없음', async () => { if (await t('경기 만들기').count()) throw new Error('경기 만들기가 보임'); });
    await step('참석 투표 → 저장 안내 줄 → 구장 정보', async () => { await btn('참석').tap(); await see('참석으로 저장했어요.', false); await label('구장 정보 보기').tap(); await see('주차 안내'); await p.waitForTimeout(700); await btn('확인').tap(); await t('주차 안내').first().waitFor({ state: 'hidden' }); });
    await step('참석 현황에 알림 보내기 버튼이 없음', async () => { await btn('참석 명단').tap(); await see('참석 현황'); if (await p.getByText('미응답자에게 알림 보내기').count()) throw new Error('보임'); await label('뒤로 가기').tap(); await see('경기 찾기'); });
    await step('공지 배너 → 공지 내용', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); await open(); });
    await step('일정 화면에도 경기 만들기가 없음', async () => { await cal(); if (await t('경기 만들기').count()) throw new Error('보임'); });
    await step('정산 버튼 → 내 회비', async () => { await tab('홈'); await btn('정산').tap(); await see('내 회비 · 미납'); });
    await step('송금하기 시트 · 앱 고르기 · 닫기', async () => { await tap('송금하기'); await p.waitForTimeout(700); await see('카카오뱅크', false); await tap('닫기'); await gone('닫기'); });
    await step('입금했어요 → 확인 대기, 새로고침 후 유지', async () => { await tap('입금했어요'); await see('내 회비 · 확인 대기'); await open(); await tab('정산'); await see('내 회비 · 확인 대기'); });
    await step('팀 투표 참여', async () => { await tab('팀'); await tap('수요일 경기 후', false); await see(/6명|6표/); });
    await step('공지 열기', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await see('이번 자체전은 흰색 상의를 입고 진행해요.'); });
  }],
  '팀장-더': ['?role=admin', async ({ cal, newMatch, p, tap, see, gone, tab, step, label }) => {
    await step('대외전 + 장소 미정으로 만들기', async () => { await newMatch(); await tap('대외전'); await p.getByLabel('상대 팀 이름').fill('한강 FC'); await tap('장소 미정으로 투표 시작'); await tap('경기 만들고 알림 보내기'); await gone('경기 만들고 알림 보내기'); await see('장소 미정', false); });
    await tab('팀');
    await step('공지 삭제', async () => { await tap('토요일은 흰색 상의 챙겨 주세요'); await p.waitForTimeout(500); await label('더보기').tap(); await tap('삭제'); await gone('토요일은 흰색 상의 챙겨 주세요'); });
    await step('투표 삭제', async () => { await label('삭제').tap(); await gone('연말 회식 언제가 좋을까요?'); });
    await step('팀 대표 지역 바꾸기', async () => { await tap('서울 송파구'); await p.waitForTimeout(800); await p.getByPlaceholder('구장 이름이나 지역으로 검색').fill('성수'); await p.waitForTimeout(1500); await tap('성수 하이퍼풋살'); await p.waitForTimeout(1200); await tab('팀'); await see('성수 하이퍼풋살'); /* 저장하면 앱이 팀을 다시 불러오며 홈으로 돌아간다 */ });
  }],
  '팀장-3개월': ['?role=admin', async ({ cal, newMatch, p, tap, see, gone, step }) => {
    await step('3개월치 12경기 한 번에', async () => { await newMatch(); await tap('잠실 풋살파크 A구장', false); await tap('다음 3개월치 한 번에 생성'); await tap('12경기 만들고 알림 보내기'); await gone('12경기 만들고 알림 보내기'); await p.waitForTimeout(1500); await cal(); await see(/^1[4-6]경기$/); });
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
    await step('약관 → 새 창으로 kickday.app', async () => { await ctx.route(/kickday\.app/, (r) => r.abort()); const w = ctx.waitForEvent('page'); await tap('이용약관'); await w; });
    await step('로그아웃 → 로그인 화면', async () => { await p.waitForTimeout(400); await tap('로그아웃'); await see('비밀번호 찾기'); });
    await step('간편 로그인은 안내만', async () => { await tap('간편 로그인'); await p.waitForTimeout(500); await tap('카카오'); await p.waitForTimeout(700); await see(/실패|준비|환경변수/); });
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
await Promise.all([security(), ...Array.from({ length: 5 }, async () => { for (let g; (g = queue.shift()); ) await phone(browser, g[0], ...g[1]); })]);
await browser.close();
if (!only.length || !only.includes('보안')) results.push(['네트워크', '앱이 바깥으로 보낸 요청 없음', outside.filter((x) => !x.endsWith('kickday.app')).length === 0, [...new Set(outside)].join(', ')]);
for (const [g, n, ok, note] of results.sort((a, b) => a[0].localeCompare(b[0], 'ko'))) console.log(`${ok ? 'PASS' : 'FAIL'} [${g}] ${n}${note ? ` — ${note}` : ''}`);
const bad = results.filter((r) => !r[2]).length;
console.log(`\n${results.length - bad}/${results.length} 통과 (${Math.round((Date.now() - t0) / 1000)}초)`);
process.exit(bad ? 1 : 0);
