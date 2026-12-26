// 움직임 점검 — 정지 캡처로 볼 수 없는 것을 프레임마다 재서 확인한다. 인자는 shots.mjs 와 같고 폭·사례는 없다.
// node motion.mjs <dist> <chromium 실행 파일> <playwright-core 경로> [이름 일부]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const [dist, exe, pw, only = ''] = process.argv.slice(2);
assert.ok(fs.existsSync(path.join(dist, 'preview-keys')), '예시 키가 든 번들이 아니다 — node scripts/kickday-preview/build.mjs 로 만든다 (키가 없으면 간편 로그인·지도가 사라져 앱 문제처럼 실패한다)');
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
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--mute-audio'] });

async function open(query, reducedMotion = 'no-preference') {
  const page = await browser.newPage({ viewport: { width: 360, height: 756 }, reducedMotion, hasTouch: true, isMobile: true, timezoneId: 'Asia/Seoul' });
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = async () => {}; }); // 소리는 절대 내지 않는다 — 타이머(호루라기) 화면도 열지 않는다
  await page.addInitScript(() => { const T = Date; const off = new T(new URLSearchParams(location.search).get('now') ?? '2026-12-24T10:00:00+09:00') - T.now(); globalThis.Date = class extends T { constructor(...a) { a.length ? super(...a) : super(T.now() + off); } static now() { return T.now() + off; } }; });
  // 로그인 → 홈 전환이 덮고 있던 시간(ms)을 센다
  await page.addInitScript(() => {
    const f = globalThis.flights = [];
    let from = 0;
    new MutationObserver(() => {
      const screen = document.querySelector('[data-testid=session-screen]');
      if (screen && !globalThis.firstSession) {
        globalThis.firstSession = {
          confirmed: !!globalThis.confirmedAt,
          y: screen.getBoundingClientRect().y,
          opacity: +getComputedStyle(screen).opacity,
        };
      }
      const on = !!document.querySelector('[data-testid=login-handoff]');
      if (on && !from) { from = performance.now(); globalThis.onCover?.(); }
      if (!on && from) { f.push(Math.round(performance.now() - from)); from = 0; }
    }).observe(document, { childList: true, subtree: true });
  });
  page.setDefaultTimeout(8000);
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort());
  await page.goto(`${origin}/?${query}`);
  await page.locator('[role=tablist],[role=button]').locator('visible=true').first().waitFor({ timeout: 15000 });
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

// onCover: 덮개가 붙는 바로 그 순간 화면 안에서 할 일 — 밖에서 기다렸다 하면 PC 가 바쁠 때 이미 끝나 있다
const signIn = async (query, reduced, onCover) => {
  const page = await open(`start=login&member${query}`, reduced);
  if (onCover) await page.evaluate(`globalThis.onCover = ${onCover}`);
  return submitEmail(page);
};
const submitEmail = async (page) => {
  await page.getByRole('button', { name: '이메일로 로그인' }).last().click();
  await page.getByRole('textbox', { name: '이메일' }).fill('kickday@example.com');
  await page.getByRole('textbox', { name: '비밀번호' }).fill('password1');
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '로그인', exact: true }).last().dblclick();
  return page;
};
const covering = (page) => page.locator('[data-testid=login-handoff]');
const flights = (page) => page.evaluate(() => globalThis.flights);
const tests = {
  async '로그인 → 홈: 한 번만 감속하며 탭까지 함께 8px 올라온다'() {
    const page = await signIn('', undefined, () => {
      const frames = globalThis.path = [];
      const step = () => {
        const a = document.querySelector('[data-testid=login-screen]');
        const b = document.querySelector('[data-testid=session-screen]');
        if (!a || !b) return;
        frames.push([+getComputedStyle(a).opacity, +getComputedStyle(b).opacity, b.getBoundingClientRect().y,
          document.elementFromPoint(160, 320)?.dataset.testid]);
        requestAnimationFrame(step);
      };
      step();
    });
    await page.waitForFunction(() => globalThis.flights.length);
    const path = await page.evaluate(() => globalThis.path);
    assert.deepEqual(path[0].slice(0, 3), [1, 0, 8]);
    assert.ok(path.length > 3 && path.at(-1)[2] < 1 && path.at(-1)[1] > 0.9);
    path.forEach(([a, b, y, hit], i) => {
      assert.equal(hit, 'login-handoff');
      assert.ok(Math.min(a, b) < 0.3);
      if (i) assert.ok(a <= path[i-1][0] && b >= path[i-1][1] && y <= path[i-1][2]);
    });
    const [ms, ...more] = await flights(page);
    assert.ok(ms >= 250 && ms < 500 && !more.length, `${ms}ms`);
    assert.equal(await page.evaluate(() => globalThis.calls.signIn), 1, '두 번 눌러 두 번 로그인');
    await page.getByTestId('session-screen').getByRole('tab', { name: '내 정보' }).waitFor();
    await page.getByRole('button', { name: /참석/ }).first().click({ trial: true });
    return `${ms}ms, ${path.length}프레임, 두 번 눌러도 로그인 한 번`;
  },
  async '로그인 → 홈: 인증 대기·뒤로 가기·로그아웃 후 재로그인'() {
    const p = await open('start=login&member&authDelay=1100');
    await p.getByRole('button', { name: '이메일로 로그인' }).last().click();
    await p.getByRole('button', { name: '뒤로 가기' }).last().click();
    await submitEmail(p);
    await p.waitForTimeout(550);
    assert.ok(!await p.evaluate(() => globalThis.firstSession || globalThis.flights.length));
    await p.getByTestId('login-screen').waitFor();
    await p.waitForFunction(() => globalThis.flights.length);
    assert.ok(await p.evaluate(() => globalThis.firstSession.confirmed));
    await p.getByRole('tab', { name: '내 정보' }).click();
    await p.getByText('프로필과 팀 설정').click();
    await p.getByRole('button', { name: '로그아웃', exact: true }).click();
    await submitEmail(p);
    await p.waitForFunction(() => globalThis.flights.length === 2);
    assert.equal(await p.evaluate(() => globalThis.calls.signIn), 2);
    return '확인 전 홈 노출 없음, 로그인 두 번에 전환 두 번';
  },
  async '로그인: 답을 기다리다 뒤로 가거나 이메일로 옮겨도 한 번만, 503 뒤 Google 복구'() {
    const p = await open('start=login&member&social=ok&auth=slow&settings503');
    const social = async () => { await p.getByRole('button', { name: '간편 로그인' }).last().click(); await p.waitForTimeout(600); };
    const google = () => p.getByRole('button', { name: 'Google로 로그인' }).last();
    await social();
    assert.deepEqual(await p.getByRole('button', { name: /^(카카오|네이버|Google)로 로그인/ }).evaluateAll((l) => l.map((b) => b.ariaLabel)), ['카카오로 로그인', '네이버로 로그인', 'Google로 로그인'], '503 뒤 다시 묻지 않음');
    await google().click();
    await p.waitForFunction(() => globalThis.calls.setSession);
    await p.getByRole('button', { name: '뒤로 가기' }).last().click();
    await p.waitForTimeout(600);
    await social();
    assert.equal(await google().getAttribute('aria-disabled'), 'true');
    await google().evaluate((b) => b.click());
    await p.getByRole('button', { name: '이메일로 로그인' }).last().click();
    await p.getByRole('textbox', { name: '이메일' }).fill('kickday@example.com');
    await p.getByRole('textbox', { name: '비밀번호' }).fill('password1');
    await p.getByRole('textbox', { name: '비밀번호' }).press('Enter');
    await p.getByRole('button', { name: '로그인하는 중' }).last().evaluate((b) => b.click());
    await p.waitForTimeout(700);
    assert.deepEqual(await p.evaluate(() => globalThis.calls), { setSession: 1 });
    assert.deepEqual(await flights(p), []);
    return '인증 요청 1번, 세 버튼 순서 유지';
  },
  async '로그인 → 홈: 어떤 경우에도 덮개가 남지 않는다'() {
    const out = [];
    const gone = async (page, name, text) => { await page.waitForFunction(() => globalThis.flights.length); const [ms] = await flights(page); assert.ok(ms < 1000, `${name} ${ms}ms`); if (text) await page.getByText(text).first().waitFor(); out.push(`${name} ${ms}`); };
    await Promise.all([
      signIn('&home=2500').then(async (p) => {
        await gone(p, '홈 늦음', '다음 경기를 불러오고 있어요');
        await p.getByText('20:00').first().waitFor();
        await p.waitForTimeout(350);
        assert.equal((await flights(p)).length, 1);
      }),
      signIn('&teams=2500').then((p) => gone(p, '팀 늦음', '팀 일정을 불러오고 있어요')),
      signIn('', undefined, () => setTimeout(() => { Object.defineProperty(visualViewport, 'width', { value: 756 }); visualViewport.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize')); }, 60)).then((p) => cut(p, '화면 돌림')),
      signIn('', undefined, () => setTimeout(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden' }); Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); }, 60)).then((p) => cut(p, '앱을 나감')),
      (async () => { const p = await open('start=login&member&social=ok'); await p.getByRole('button', { name: '간편 로그인' }).last().click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Google로 로그인' }).click(); await gone(p, 'Google', '20:00'); })(),
    ]);
    async function cut(p, name) { await p.waitForFunction(() => globalThis.flights.length); const [ms] = await flights(p); assert.ok(ms < 250, `${name} ${ms}ms`); out.push(`${name} ${ms}`); }
    return out.join(', ');
  },
  async '로그인 → 홈: 실패·취소·자동 로그인·동작 줄이기에는 없다'() {
    const none = async (page, name, text) => { await page.getByText(text).first().waitFor(); await page.waitForTimeout(300); assert.deepEqual([await flights(page), await covering(page).count()], [[], 0], name);
      if (['틀림', '끊김'].includes(name)) assert.ok(!await page.evaluate(() => globalThis.firstSession));
      if (name === '동작 줄이기') assert.deepEqual(await page.evaluate(() => globalThis.firstSession), { confirmed: true, y: 0, opacity: 1 });
    };
    await Promise.all([
      signIn('&auth=wrong').then((p) => none(p, '틀림', /비밀번호.*(맞지|다시|확인)/)),
      signIn('&auth=offline').then((p) => none(p, '끊김', /인터넷|연결/)),
      signIn('', 'reduce').then((p) => none(p, '동작 줄이기', '20:00')),
      open('start=done').then((p) => none(p, '자동 로그인', /불러오고|20:00/)),
      (async () => { const p = await open('start=login&member&social=cancel'); await p.getByRole('button', { name: '간편 로그인' }).last().click(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Google로 로그인' }).click(); await none(p, '취소', 'Google 로그인을 취소했어요'); })(),
    ]);
    return '다섯 경우 모두 덮개 없음';
  },
  async '로그인 → 홈: 전환이 끝난 뒤에 홈 안내가 뜬다'() {
    // 덮개가 붙은 순간부터 프레임마다: 전환 덮개와 안내 말풍선이 함께 있는가
    const watch = () => { globalThis.both = 0; const step = () => { if (document.querySelector('[data-testid=login-handoff]') && document.querySelector('[role=dialog][aria-label="홈 안내"]')) globalThis.both++; requestAnimationFrame(step); }; step(); };
    const apart = async (page, count) => {
      await page.getByRole('dialog', { name: '홈 안내' }).getByText(count, { exact: true }).waitFor();
      assert.deepEqual([(await flights(page)).length, await covering(page).count(), await page.evaluate(() => globalThis.both)], [1, 0, 0], '전환과 안내가 겹침');
    };
    await Promise.all([
      (async () => { // 이미 팀이 있는 계정 — 로그아웃된 채로 켜면 기기의 안내 기록을 지우므로(RootNavigator) 다시 로그인하면 본 계정으로 여긴다
        const p = await signIn('&tour=attend', undefined, watch);
        await p.getByRole('tab', { name: '홈' }).waitFor();
        await p.waitForTimeout(3000);
        assert.deepEqual([(await flights(p)).length, await covering(p).count(), await p.getByRole('dialog', { name: '홈 안내' }).count()], [1, 0, 0], '다시 로그인한 계정에 안내가 뜸');
      })(),
      (async () => { // 처음 가입한 사람: 로그인 → 팀 만들기 → 홈
        const p = await open('start=login&tour');
        await p.evaluate(`globalThis.onCover = ${watch}`);
        await p.getByRole('button', { name: '이메일로 로그인' }).last().click();
        await p.getByRole('textbox', { name: '이메일' }).fill('kickday@example.com');
        await p.getByRole('textbox', { name: '비밀번호' }).fill('password1');
        await p.waitForTimeout(500);
        await p.getByRole('button', { name: '로그인', exact: true }).last().click();
        await p.getByRole('button', { name: /팀 만들기/ }).click();
        await p.getByPlaceholder('예: 킥데이 FC').fill('새 팀');
        await p.getByRole('button', { name: '팀 만들기', exact: true }).click();
        await apart(p, '1/4');
      })(),
    ]);
    return '첫 가입(팀 만들기)은 전환 뒤에, 다시 로그인한 계정에는 없음';
  },
  async '로딩 → 본 화면'() {
    const page = await open('state=loading');
    const card = () => page.evaluate(() => { const el = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).borderTopLeftRadius === '23px' && d.getBoundingClientRect().height > 100).at(-1).getBoundingClientRect(); return [el.top, el.height].map((v) => +v.toFixed(1)); });
    assert.equal(await page.getByText('한 게임 어때요').count(), 0, '시안 24 로딩에는 인사말이 없다');
    const before = await card();
    const hero = track(page, '20:00', 700);
    const quick = track(page, '내 경기', 700);
    await page.evaluate(() => globalThis.finishLoading());
    const [a, b] = [await hero, await quick];
    const after = await card();
    for (const [name, f] of [['경기 카드', a], ['빠른 버튼', b]]) {
      assert.ok(f[0][1] < 0.3, `${name}가 새 자리에 바로 나타남 (투명도 ${f[0][1]})`);
      assert.ok(f.some((x) => x[1] > 0 && x[1] < 1) && f.at(-1)[1] === 1, `${name} 등장 투명도 변화 없음`);
      assert.ok(f[0][0] >= f.at(-1)[0] && f[0][0] - f.at(-1)[0] <= 10.5, `${name} 등장 이동 10 초과`);
    }
    return `카드 위·높이 ${before} → ${after} (남는 이동 ${+(after[0] - before[0]).toFixed(1)}), 카드 투명도 ${range(a.map((f) => f[1]))}·이동 ${range(a.map((f) => f[0]))}`;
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
    return `y ${up[0]} → ${up.at(-1)}, 프레임 ${new Set(up).size}`;
  },
  // 시트를 닫은 순간부터 뒤 화면의 버튼이 손가락을 받기까지. 공통 Modal 이라 모든 시트에 해당한다
  async '시트를 닫으면 뒤 화면이 바로 눌림'() {
    const out = [];
    for (const [query, opener, closer, behind] of [['state=voted', '구장 정보 보기', '확인', '내 경기'], ['role=admin&tab=Attendance', null, null, '경기 만들기']]) {
      const page = await open(query);
      if (opener) await page.getByRole('button', { name: opener }).click();
      else { // 경기 상세의 관리 메뉴
        await page.getByRole('button', { name: /12월 26일 .토. 20:00/ }).click();
        await page.waitForTimeout(600);
        await page.getByRole('button', { name: '경기 관리', exact: true }).click();
      }
      await page.waitForTimeout(900);
      const [ms, left] = await page.evaluate(([closer, behind]) => new Promise((done) => {
        const buttons = () => [...document.querySelectorAll('[role=button]')];
        const layer = [...document.querySelectorAll('[role=dialog]')].at(-1);
        const slide = [...layer.querySelectorAll('div')].find((d) => d.style.transform.includes('translateY'));
        const back = closer ? buttons().find((e) => e.innerText.trim() === behind) : buttons().find((e) => e.getAttribute('aria-label') === '경기 관리');
        const r = back.getBoundingClientRect();
        const t0 = performance.now();
        let y = 0;
        (closer ? buttons().filter((e) => e.innerText.trim() === closer).at(-1) : [...layer.querySelectorAll('[tabindex="0"],[role=button]')][0]).click();
        const step = () => {
          if (slide.isConnected) y = slide.getBoundingClientRect().top;
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          if (back.contains(hit) || performance.now() - t0 > 3000) return done([Math.round(performance.now() - t0), Math.round(innerHeight - y)]);
          requestAnimationFrame(step);
        };
        step();
      }), [closer, behind]);
      assert.ok(ms > 100, '시트가 움직이지 않고 사라짐');
      assert.ok(ms <= 400, `${ms}ms 동안 뒤 화면이 막힘`);
      out.push(`${opener ?? '경기 관리'} ${ms}ms(마지막으로 본 남은 높이 ${left})`);
      await page.close();
    }
    return out.join(', ');
  },
  async '경기 만들기는 늘 처음 상태, 당일 경기 마감'() {
    const page = await open('role=admin&tab=Attendance');
    const boxes = () => Promise.all(['장소 미정', /매주 같은 요일/].map((name) => page.getByRole('checkbox', { name }).getAttribute('aria-checked')));
    const make = () => page.getByRole('button', { name: '경기 만들기' }).first().click();
    for (const how of ['취소', '경기 만들고 알림 보내기']) {
      await make();
      await page.waitForTimeout(700);
      assert.deepEqual(await boxes(), ['false', 'false'], `${how} 전: 직전 선택이 남음`);
      assert.equal(await page.getByRole('textbox', { name: '상대 팀 이름' }).count(), 0);
      await page.getByRole('checkbox', { name: '장소 미정' }).click();
      await page.getByRole('checkbox', { name: /매주 같은 요일/ }).click();
      await page.getByText('대외전', { exact: true }).last().click();
      await page.getByRole('textbox', { name: '상대 팀 이름' }).fill('상대');
      await page.getByRole('button', { name: how }).last().click();
      await page.waitForTimeout(900);
    }
    await page.close();
    const today = await open('role=admin&tab=Attendance');
    await today.getByRole('button', { name: /24일/ }).first().click();
    await today.getByRole('button', { name: /경기 만들기/ }).last().click();
    await today.getByText('1일 전은 이미 지나서 경기 시작(12월 24일 (목) 20:00)까지 받아요').waitFor({ timeout: 3000 });
    await today.getByRole('checkbox', { name: '장소 미정' }).click();
    await today.getByRole('button', { name: '경기 만들고 알림 보내기' }).click();
    await today.getByText('경기를 만들었어요').waitFor({ timeout: 3000 });
    await today.getByRole('button', { name: /12월 24일 .목. 20:00/ }).first().click();
    await today.getByRole('button', { name: '참석', exact: true }).waitFor({ timeout: 3000 });
    assert.ok(await today.getByRole('button', { name: '참석', exact: true }).isEnabled(), '만들자마자 투표 마감');
    return '취소·저장 뒤 다시 열면 초기값, 당일 경기는 시작까지 투표 가능';
  },
  async '미응답 알림 결과를 사실대로'() {
    const seen = [];
    for (const [how, text, done] of [['', '3명에게 알림을 보냈어요', true], ['partial', /명 중 .명에게 푸시를 보냈어요/, true], ['none', /푸시를 받은 팀원이 없어요/, false], ['fail', '알림을 보내지 못했어요. 다시 눌러 주세요', false]]) {
      const page = await open(`role=admin&pend&notify=${how}`);
      await page.getByRole('button', { name: '참석 명단' }).click();
      await page.getByRole('button', { name: /미응답자 .명에게 알림 보내기/ }).click();
      await page.getByText(text).waitFor({ timeout: 3000 });
      assert.equal(await page.getByRole('button', { name: '미응답자에게 알림을 보냈어요' }).count(), done ? 1 : 0, `${how || '성공'}: 버튼 상태`);
      seen.push(how.split('&')[0] || '성공');
      await page.close();
    }
    // 미응답자가 나뿐이면 보낼 사람이 없다 — 눌러도 아무에게도 가지 않는 버튼을 두지 않는다
    const alone = await open('role=admin');
    await alone.getByRole('button', { name: '참석 명단' }).click();
    await alone.getByText('나만 아직 투표하지 않았어요').waitFor({ timeout: 3000 });
    assert.equal(await alone.getByRole('button', { name: /알림 보내기/ }).count(), 0);
    return seen.join('·');
  },
  async '탭 전환'() {
    const page = await open('role=admin');
    const move = page.evaluate(() => new Promise((done) => { const xs = new Set(); const t0 = performance.now(); const step = () => { for (const e of document.querySelectorAll('[dir=auto]')) if (e.innerText === '팀 운영') xs.add(Math.round(e.getBoundingClientRect().left)); performance.now() - t0 < 900 ? requestAnimationFrame(step) : done([...xs]); }; step(); }));
    await page.getByRole('tab', { name: '팀' }).click();
    const xs = await move;
    assert.ok(xs.length > 3, `x 변화 ${xs}`);
    return `x ${xs[0]} → ${xs.at(-1)}, 프레임 ${xs.length}`;
  },
  async '물방울이 선택한 탭 뒤로 미끄러짐'() {
    // 물방울 가운데와 다섯 탭 가운데를 프레임마다 잰다
    const slide = (page, name) => page.evaluate((name) => new Promise((done) => {
      const bar = [...document.querySelectorAll('[role=tablist]')].find((t) => t.querySelectorAll('[role=tab]').length === 5);
      const mid = (e) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2; };
      const bubble = [...bar.children].find((e) => e.getAttribute('role') !== 'tab' && getComputedStyle(e).transform !== 'none');
      const tab = [...bar.querySelectorAll('[role=tab]')].find((t) => t.innerText.trim().endsWith(name));
      const xs = [mid(bubble)]; tab.click();
      const t0 = performance.now();
      const step = () => { xs.push(mid(bubble)); performance.now() - t0 < 900 ? requestAnimationFrame(step) : done({ xs, to: mid(tab) }); };
      requestAnimationFrame(step);
    }), name);
    const out = [];
    for (const still of [false, true]) {
      const page = await open('role=admin', still ? 'reduce' : 'no-preference');
      for (const name of ['내 정보', '팀', '홈', '정산', '경기']) {
        const { xs, to } = await slide(page, name);
        assert.ok(Math.abs(xs.at(-1) - to) < 0.6, `${name}: 멈춘 자리 ${xs.at(-1)} ≠ ${to}`);
        const way = Math.abs(to - xs[0]), mids = new Set(xs.filter((x) => Math.abs(x - xs[0]) > 1 && Math.abs(x - to) > 1).map(Math.round)).size;
        assert.ok(still ? mids === 0 : mids >= 4, `${name}: ${still ? '동작 줄이기인데 미끄러짐' : '중간 자리'} ${mids}`);
        assert.ok(Math.max(...xs.map((x) => Math.abs(x - xs[0]))) - way < 6, `${name}: 너무 지나침`);
        if (!still) out.push(mids);
      }
      await page.close();
    }
    return `다섯 번 이동, 중간 자리 ${range(out)}, 동작 줄이기에서는 바로`;
  },
  async '떠 있는 탭바가 내용·토스트를 가리지 않음'() {
    const measure = (page) => page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const bar = [...document.querySelectorAll('[role=tablist]')].find((t) => t.querySelectorAll('[role=tab]').length === 5);
      const tabs = [...bar.querySelectorAll('[role=tab]')];
      const c = box(bar), bubble = [...bar.children].find((e) => e.getAttribute('role') !== 'tab' && getComputedStyle(e).transform !== 'none');
      const scroll = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).overflowY === 'auto' && box(d).width && box(d).left >= 0 && box(d).left < innerWidth).at(-1);
      scroll.scrollTop = 1e6;
      const low = Math.max(0, ...[...scroll.querySelectorAll('[dir=auto],[role=button],img,svg,input')].map(box).filter((x) => x.width).map((x) => x.bottom));
      const labels = tabs.map((t) => box(t.lastElementChild));
      return { gap: c.top - low, bar: [c.left, c.top, c.right, c.bottom], under: innerHeight - c.bottom, tops: [...new Set(labels.map((l) => Math.round(l.top * 2) / 2))], icon: Math.min(...tabs.map((t, i) => labels[i].top - box(t.querySelector('svg')).bottom)), inside: Math.min(...labels.map((l) => {
        // 이름표 아랫변의 두 끝이 물방울의 둥근 모서리 안에 드는지: 남는 폭(작은 쪽). 물방울을 그 탭 뒤로 옮겼다고 보고 잰다
        const b = box(bubble), rad = Math.min(parseFloat(getComputedStyle(bubble).borderTopLeftRadius), b.height / 2, b.width / 2), up = Math.max(0, rad - (b.bottom - l.bottom + 2)); // 글자 아래 빈 줄 2
        return b.width / 2 - rad + Math.sqrt(rad ** 2 - up ** 2) - l.width / 2;
      })), spill: c.bottom - Math.max(...labels.map((l) => l.bottom)), small: tabs.filter((t) => box(t).width < 44 || box(t).height < 44).length };
    });
    const live = 'now=2026-12-26T20:20:00%2B09:00', gaps = [];
    const cases = [
      ...['Home', 'Discover', 'Attendance', 'Team', 'Settlement', 'Profile', 'Club', 'Costs'].flatMap((t) => [`role=admin&tab=${t}`, `role=member&tab=${t}`]),
      `role=admin&tab=Matchday&day=pre&${live}`, `role=admin&tab=Matchday&day=live&${live}`, `role=member&tab=Matchday&day=live&${live}`, `role=admin&tab=Matchday&day=post&${live}`,
      'role=member&tab=Profile&level=self', 'role=admin&tab=Profile&level=captain', `role=admin&tab=Matchday&day=pre&skill&${live}`, `role=admin&tab=Matchday&day=pre&level=self&${live}`, `role=admin&tab=Matchday&day=live&level=self&${live}`,
      'role=admin&inset=34', 'role=admin&inset=48', 'role=admin&tab=Club&inset=34', 'role=admin&tab=Club&inset=48', 'role=admin&offline', 'role=admin&tab=Discover&open=many', 'role=admin&state=empty', 'role=admin&state=error',
    ];
    const one = async (q) => {
      const page = await open(q, 'reduce');
      const m = await measure(page);
      assert.ok(m.gap >= 12, `${q}: 맨 아래 내용과 바 사이 ${m.gap.toFixed(1)}`);
      assert.ok(m.under >= Math.max(18, +(q.match(/inset=(\d+)/)?.[1] ?? 0)), `${q}: 바 아래 ${m.under}`);
      assert.ok(m.inside >= 3, `${q}: 이름표와 물방울 옆 ${m.inside}`);
      assert.equal(m.small, 0, `${q}: 터치 44 미만`);
      assert.equal(m.tops.length, 1, `${q}: 이름표 윗줄 ${m.tops}`);
      gaps.push(m.gap);
      // 큰 글씨: 이름표 배율 상한 1.3 을 그대로 입힌다
      await page.evaluate(() => { for (const e of document.querySelectorAll('[role=tab] > [dir=auto]')) Object.assign(e.style, { fontSize: '15.6px', lineHeight: '20.8px' }); });
      const big = await measure(page);
      assert.ok(big.tops.length === 1 && big.icon >= 0 && big.inside >= 0 && big.spill >= 2 && big.gap >= 8, `${q}: 큰 글씨 ${JSON.stringify(big)}`);
      await page.close();
    };
    for (let i = 0; i < cases.length; i += 6) await Promise.all(cases.slice(i, i + 6).map(one));
    const over = [];
    await Promise.all([0, 34, 48].map(async (inset) => {
      const page = await open(`role=admin&inset=${inset}`, 'reduce');
      await page.getByRole('button', { name: '보류' }).click();
      const toast = page.getByText('보류로 바꿨어요');
      await toast.waitFor({ timeout: 3000 });
      await page.waitForTimeout(400);
      const b = await toast.evaluate((e) => e.parentElement.getBoundingClientRect().bottom);
      const { bar } = await measure(page);
      over.push(bar[1] - b);
      assert.ok(bar[1] - b >= 8, `토스트와 바 사이 ${bar[1] - b} (아래 ${inset})`);
      await page.close();
    }));
    // 바 뒤에 꽉 찬 민트·흰색이 지나가도 이름표가 읽힌다 (그림에서 글자색과 바탕을 직접 잰다)
    const page = await open('role=admin&inset=34', 'reduce');
    const worst = [];
    for (const behind of ['#45F5A5', '#FFFFFF']) {
      await page.evaluate((c) => {
        const bar = [...document.querySelectorAll('[role=tablist]')].find((t) => t.querySelectorAll('[role=tab]').length === 5);
        (globalThis.behind ??= bar.parentElement.insertBefore(document.createElement('div'), bar)).style.cssText = `position:absolute;left:0;right:0;bottom:0;height:160px;background:${c}`;
      }, behind);
      const colors = await page.locator('[role=tab]').evaluateAll((tabs) => tabs.map((t) => getComputedStyle(t.lastElementChild).color));
      await page.evaluate(() => { for (const t of document.querySelectorAll('[role=tab]')) t.lastElementChild.style.color = 'transparent'; }); // 바탕만 남긴다
      for (const [i, c] of colors.entries()) {
        const box = await page.locator('[role=tab]').nth(i).locator('> :last-child').boundingBox();
        const png = (await page.screenshot({ clip: box })).toString('base64');
        worst.push(await page.evaluate(async ([png, c]) => {
          const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
          const g = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d'); g.drawImage(img, 0, 0);
          const lum = (r) => { const [x, y, z] = r.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
          const d = g.getImageData(0, 0, img.width, img.height).data, text = lum(c.match(/\d+/g).slice(0, 3).map(Number));
          let low = 99; for (let k = 0; k < d.length; k += 4) low = Math.min(low, (text + 0.05) / (lum([d[k], d[k + 1], d[k + 2]]) + 0.05));
          return +low.toFixed(1);
        }, [png, c]));
      }
      await page.locator('[role=tab]').evaluateAll((tabs, colors) => tabs.forEach((t, i) => { t.lastElementChild.style.color = colors[i]; }), colors);
      if (process.env.BAR_SHOT) await page.screenshot({ path: `${process.env.BAR_SHOT}${behind.slice(1)}.png` });
    }
    assert.ok(Math.min(...worst) >= 4.5, `밝은 것이 뒤에 있을 때 이름표 대비 ${worst}`);
    await page.close();
    return `${cases.length}개 화면 간격 ${range(gaps.map((g) => +g.toFixed(1)))}, 토스트와 ${range(over)}, 큰 글씨·터치, 밝은 뒤 배경에서 이름표 대비 ${range(worst)}`;
  },
  async '탭을 길게 눌러도 이동'() {
    const page = await open('role=admin');
    const box = await page.getByRole('tab', { name: /^정산/ }).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.waitForTimeout(900);
    await page.mouse.up();
    await page.getByText('총 비용', { exact: true }).waitFor({ timeout: 3000 });
    return '0.9초 누르고 떼면 정산으로';
  },
  async '투표 → 안내 줄·코트, 명단 칸 이동'() {
    const page = await open('role=admin');
    await page.getByRole('button', { name: '참석', exact: true }).click();
    await page.getByText('참석이에요').waitFor({ timeout: 3000 });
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
    const move = track(page, '내 경기', 500);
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
  async '경기 만들기 → 일정, 취소 확인 → 되돌아가기'() {
    const page = await open('role=admin&tab=Attendance');
    await page.getByRole('button', { name: '경기 만들기' }).click();
    await page.getByRole('button', { name: /최근 이용한/ }).click();
    await page.getByRole('checkbox', { name: /매주 같은 요일/ }).click();
    await page.getByRole('button', { name: '경기 만들고 알림 보내기' }).click();
    await page.getByText('12경기를 만들었어요').waitFor({ timeout: 3000 });
    await page.getByRole('button', { name: /12월 26일 .토. 20:00.*참석 9명/ }).click();
    const dialogs = [];
    page.on('dialog', (d) => (dialogs.push(d.message()), dialogs.length === 1 ? d.dismiss() : d.accept()));
    for (const left of [true, false]) {
      await page.getByRole('button', { name: '경기 관리', exact: true }).click();
      await page.getByRole('button', { name: '경기 취소' }).click();
      if (left) { await page.waitForTimeout(700); assert.ok(await page.getByRole('button', { name: '경기 관리', exact: true }).isVisible(), '아니오인데 닫힘'); }
    }
    await page.getByText('경기를 취소했어요').waitFor({ timeout: 3000 });
    assert.equal(await page.getByRole('button', { name: /참석 9명/ }).count(), 0, '취소한 경기가 목록에 남음');
    assert.ok(dialogs.length === 2 && /함께 삭제/.test(dialogs[0]), '확인 창');
    return '반복 12경기, 아니오=그대로, 예=목록에서 빠짐·상세 닫힘';
  },
  async '키보드가 올라와도 입력칸·저장 버튼이 보임'() {
    const seen = [];
    const cases = [
      ['role=admin&tab=Attendance', ['경기 만들기'], ['구장명 또는 주소'], '경기 만들고 알림 보내기'],
      ['role=admin&tab=Attendance', [/12월 26일 .토. 20:00/, '경기 관리', '경기 수정'], ['구장명 또는 주소', '쿼터 시간 (분)'], '수정하고 알림 보내기'],
      ['role=admin&tab=Attendance', [/12월 26일 .토. 20:00/, '경기 관리', '구장 예약 기록'], ['구장비 (원)', '메모', '예약번호', '예약 링크'], '기록 저장'],
      ['role=admin&tab=Settlement&settle=pending', ['정산 만들기'], ['정산 이름', '총 금액 (원)'], '정산 요청하기'],
      ['role=admin&tab=Team', ['팀 설정'], ['팀 이름'], '변경 사항 저장'],
      ['role=admin&tab=Settlement&settle=pending', ['정산 만들기', /^입금 계좌/], ['계좌번호', '예금주'], '계좌 저장하고 돌아가기'],
      ['start=login', ['이메일로 로그인'], ['이메일', '비밀번호'], '로그인'],
      ['start=login', ['이메일 회원가입'], ['이름', '이메일', '비밀번호'], '가입하고 시작하기'],
      ['start=login', ['비밀번호 찾기'], ['이메일'], '재설정 링크 받기'],
      ['start=recover', [], ['새 비밀번호', '새 비밀번호 확인'], '변경하고 로그인하기'],
      ['start=team', [/팀 만들기/], ['팀 이름'], '팀 만들기'],
      ['start=team', [/팀 참여하기/], ['초대 코드'], '이 팀에 참여하기'],
    ].flatMap(([query, taps, fields, submit]) => fields.map((field) => [query, taps, field, submit]));
    const one = async ([query, taps, field, submit]) => {
      const page = await open(query);
      for (const t of taps) { await page.getByRole('button', { name: t }).last().click(); await page.waitForTimeout(700); }
      await page.getByRole('textbox', { name: field, exact: true }).click();
      await page.setViewportSize({ width: 360, height: 420 }); // 안드로이드 키보드(약 336)가 화면을 줄인 모양
      await page.waitForTimeout(900);
      const input = await page.getByRole('textbox', { name: field, exact: true }).boundingBox();
      const button = await page.getByRole('button', { name: submit, exact: true }).last().boundingBox();
      assert.ok(input.y >= 72 && input.y + input.height <= button.y, `${field} 가림 ${input.y}~${input.y + input.height}, 버튼 ${button.y}`);
      assert.ok(button.y + button.height <= 420, `${submit} 가림`);
      seen.push(`${field} ${Math.round(input.y)}`);
      await page.close();
    };
    for (let i = 0; i < cases.length; i += 5) await Promise.all(cases.slice(i, i + 5).map(one)); // 다섯 화면씩 함께
    return seen.join(', ');
  },
  async '정산: 만들기 → 입금 확인 → 완료, 화면 금액이 이어짐'() {
    const page = await open('role=admin&tab=Settlement&settle=pending');
    const tap = (name) => page.getByRole('button', { name }).last().click();
    await tap('정산 만들기');
    await page.getByRole('textbox', { name: '총 금액 (원)' }).fill('100001');
    await tap(/경기 참석자 전원/);
    await page.getByRole('checkbox', { name: '이서준' }).click();
    await tap('9명으로 나누기');
    await page.waitForTimeout(600);
    await page.getByText('11,120원', { exact: true }).waitFor({ timeout: 3000 });
    await page.getByText('10원 단위로 올려서 모두 100,080원, 79원이 더 모여요.').waitFor({ timeout: 3000 });
    await tap('정산 요청하기');
    await page.getByText('정산을 만들었어요. 8명에게 알림을 보냈어요').waitFor({ timeout: 3000 });
    await page.getByRole('tab', { name: '미납 9', exact: true }).waitFor({ timeout: 3000 });
    assert.equal(await page.getByText('11,120원', { exact: true }).count(), 9, '대상마다 같은 금액');
    await page.close();
    const last = await open('role=admin&tab=Settlement&settle=allpaid');
    await last.getByRole('button', { name: '정산 완료', exact: true }).click();
    await last.getByText('정산이 끝났어요!').waitFor({ timeout: 3000 });
    await last.getByRole('button', { name: '지난 내역 보기' }).click();
    await last.getByText('완료된 정산 5건').waitFor({ timeout: 3000 });
    return '100,001원 ÷ 9명 = 11,120원, 완료하면 지난 정산 5건';
  },
  async '정산: 송금 알림·입금 확인·실패'() {
    const member = await open('role=member&tab=Settlement');
    await member.getByRole('tab', { name: '정산, 내가 낼 정산 1건' }).waitFor({ timeout: 3000 });
    await member.getByRole('button', { name: '송금 방법 보기' }).click();
    await member.waitForTimeout(700);
    await member.getByRole('button', { name: '송금했어요' }).click();
    await member.getByText('팀장의 입금 확인을 기다려 주세요.').waitFor({ timeout: 3000 });
    await member.getByRole('tab', { name: '정산', exact: true }).waitFor({ timeout: 3000 });
    await member.getByRole('button', { name: '아직 안 보냈어요' }).click();
    await member.getByRole('button', { name: '송금 방법 보기' }).waitFor({ timeout: 3000 });
    const broken = await open('role=member&tab=Settlement&fail');
    await broken.getByRole('button', { name: '송금 방법 보기' }).click();
    await broken.waitForTimeout(700);
    await broken.getByRole('button', { name: '송금했어요' }).click();
    await broken.getByText('저장하지 못했어요. 다시 눌러 주세요').waitFor({ timeout: 3000 });
    assert.ok(await broken.getByRole('button', { name: '송금했어요' }).isVisible(), '실패했는데 시트가 닫힘');
    const admin = await open('role=admin&tab=Settlement');
    await admin.getByRole('button', { name: '김민준 입금 확인' }).click();
    await admin.getByText('90,000원', { exact: true }).waitFor({ timeout: 3000 });
    await admin.getByRole('tab', { name: '확인 대기 1' }).waitFor({ timeout: 3000 });
    const undo = () => admin.getByRole('button', { name: '김민준 입금 확인 되돌리기' });
    await admin.getByRole('tab', { name: /^완료/ }).click();
    const asked = [];
    admin.on('dialog', (d) => (asked.push(d.message()), asked.length === 1 ? d.dismiss() : d.accept()));
    await undo().click();
    assert.ok(await undo().isVisible(), '아니오인데 되돌아감');
    await undo().click();
    await admin.getByText('75,000원', { exact: true }).waitFor({ timeout: 3000 });
    await admin.getByRole('tab', { name: '확인 대기 2' }).waitFor({ timeout: 3000 });
    assert.match(asked[0], /확인 대기로 돌아가요/);
    return '되돌리기 90,000→75,000원, 팀원 숫자 1→없음→1, 실패하면 시트 유지, 팀장 75,000→90,000원';
  },
  async '정산: 은행 고르기·계좌 저장'() {
    const page = await open('role=admin&tab=Settlement&settle=pending&noaccount');
    const tap = (name) => page.getByRole('button', { name }).last().click();
    await tap('정산 만들기');
    await page.getByRole('textbox', { name: '총 금액 (원)' }).fill('150000');
    await tap('정산 요청하기'); // 계좌가 없으면 등록부터
    await page.getByText('입금받을 계좌를 확인해 주세요').waitFor({ timeout: 3000 });
    await tap('은행 고르기');
    await page.waitForTimeout(700);
    await page.getByRole('textbox', { name: '은행 이름' }).fill('동네금고');
    await tap(/동네금고.*직접 입력/);
    await page.waitForTimeout(700);
    await page.getByRole('textbox', { name: '계좌번호' }).fill('123-456-7890');
    await page.getByRole('textbox', { name: '예금주' }).fill('김범준');
    await tap('계좌 저장하고 돌아가기');
    await page.getByText('동네금고 123-456-7890').waitFor({ timeout: 3000 });
    assert.equal(await page.getByRole('textbox', { name: '총 금액 (원)' }).last().inputValue(), '150,000', '돌아왔더니 금액이 지워짐');
    return '직접 적은 은행 저장, 돌아와도 입력한 금액 유지';
  },
  async '팀 설정: 지역 바꿔도 화면 유지, 저장, 실패'() {
    const setup = async (q) => {
      const page = await open(`role=admin&tab=Team&weather${q}`);
      await page.getByRole('button', { name: '팀 설정' }).click();
      await page.getByRole('textbox', { name: '팀 이름' }).fill('새 이름 FC');
      return page;
    };
    const page = await setup('');
    await page.getByRole('button', { name: '지역 찾기' }).click();
    await page.getByRole('textbox', { name: '활동 지역' }).fill('광진');
    await page.getByRole('button', { name: '서울 광진구' }).click();
    await page.getByText('활동 지역을 서울 광진구로 바꿨어요').waitFor({ timeout: 3000 });
    await page.waitForTimeout(500);
    assert.equal(await page.getByRole('textbox', { name: '팀 이름' }).inputValue(), '새 이름 FC', '지역을 바꿨더니 쓰던 이름이 사라짐');
    await page.getByRole('button', { name: /주 활동 지역.*서울 광진구/ }).waitFor({ timeout: 3000 });
    await page.getByRole('button', { name: '변경 사항 저장' }).click();
    await page.getByText('팀 설정을 저장했어요').waitFor({ timeout: 3000 });
    await page.getByText('새 이름 FC', { exact: true }).last().waitFor({ timeout: 3000 });
    const broken = await setup('&fail');
    await broken.getByRole('button', { name: '변경 사항 저장' }).click();
    await broken.getByText('저장하지 못했어요. 입력한 내용은 그대로 있어요').waitFor({ timeout: 3000 });
    assert.equal(await broken.getByRole('textbox', { name: '팀 이름' }).inputValue(), '새 이름 FC');
    const asked = [];
    broken.on('dialog', (d) => (asked.push(d.message()), asked.length === 1 ? d.dismiss() : d.accept()));
    await broken.getByRole('button', { name: '뒤로 가기' }).last().click();
    assert.ok(await broken.getByRole('textbox', { name: '팀 이름' }).isVisible(), '아니오인데 나감');
    await broken.getByRole('button', { name: '뒤로 가기' }).last().click();
    await broken.getByRole('textbox', { name: '팀 이름' }).waitFor({ state: 'detached', timeout: 3000 });
    assert.equal(asked.length, 2);
    return '지역 저장 뒤 쓰던 이름 유지 → 저장, 실패하면 입력 유지, 나갈 때 한 번 확인';
  },
  async '공지·투표: 등록, 투표, 밀어서 삭제 되돌리기'() {
    const page = await open('role=admin&tab=Team');
    const tap = (name) => page.getByRole('button', { name }).last().click();
    await page.getByRole('button', { name: '전체 보기' }).last().click();
    await tap('작성');
    await page.waitForTimeout(700);
    await page.getByRole('textbox', { name: '제목' }).fill('새 공지 하나');
    await page.getByRole('textbox', { name: '내용' }).fill('내용');
    await tap('공지 등록');
    await page.getByText('새 공지 하나', { exact: true }).last().waitFor({ timeout: 3000 });
    await page.waitForTimeout(700);
    await tap(/연말 회식/);
    await page.waitForTimeout(700);
    await page.getByRole('radio').first().click();
    await tap('투표 완료');
    await page.getByText('6명 참여 · 투표 중').last().waitFor({ timeout: 3000 });
    await page.waitForTimeout(700);
    const finger = await page.context().newCDPSession(page);
    for (const undo of [true, false]) {
      const box = await page.getByText('연말 회식 언제가 좋을까요?', { exact: true }).last().boundingBox();
      const y = box.y + box.height / 2;
      // 진짜 손가락처럼 — 마우스로 밀면 브라우저가 끝에 클릭을 덧붙인다
      const touch = (type, x) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] });
      await touch('touchStart', 300);
      for (let x = 290; x >= 40; x -= 25) { await touch('touchMove', x); await page.waitForTimeout(16); }
      await touch('touchEnd');
      await page.waitForTimeout(500);
      if (undo) {
        await page.getByRole('button', { name: /되돌리기|실행 취소/ }).last().click();
        await page.getByText('연말 회식 언제가 좋을까요?', { exact: true }).last().waitFor({ timeout: 3000 });
        await page.waitForTimeout(600);
      }
    }
    await page.waitForTimeout(6000);
    assert.equal(await page.getByText('연말 회식 언제가 좋을까요?', { exact: true }).count(), 0, '밀어서 지운 투표가 돌아옴');
    return '등록 → 목록, 투표 5→6명, 되돌리면 남고 두 번째는 삭제';
  },
  async '멤버: 팀장 지정·내보내기 확인, 팀원에게는 없음'() {
    const page = await open('role=admin&tab=Team');
    const asked = [];
    page.on('dialog', (d) => (asked.push(d.message()), d.accept()));
    await page.getByRole('button', { name: /관리$/ }).last().click();
    const row = (n) => page.getByRole('button', { name: new RegExp(n) }).last();
    await row('강하준').click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: '팀장으로 지정' }).click();
    await page.waitForTimeout(1200);
    await row('박도윤').click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: '팀에서 내보내기' }).click();
    await page.waitForTimeout(1200);
    assert.equal(await page.getByText('박도윤', { exact: true }).count(), 0, '내보낸 멤버가 남음');
    assert.equal(asked.length, 2, `확인 ${asked}`);
    const member = await open('role=member&tab=Team');
    await member.getByRole('button', { name: /강하준/ }).last().click();
    await member.waitForTimeout(700);
    for (const name of [/팀장으로 지정/, /내보내기/, '미지정', '팀 설정', /초대/]) assert.equal(await member.getByRole('button', { name }).count(), 0, `팀원에게 ${name}`);
    return '확인 두 번, 목록 반영, 팀원에게 관리 버튼 0';
  },
  async '내 정보: 탈퇴는 두 번 묻고 실패하면 그대로, 되돌아가기'() {
    const page = await open('role=admin&tab=Profile&plan=mixed&fail');
    const asked = [];
    let yes = false;
    page.on('dialog', (d) => (asked.push(d.message()), yes ? d.accept() : d.dismiss()));
    await page.getByRole('button', { name: '설정', exact: true }).click();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: '회원 탈퇴' }).click();
    await page.getByText('왕십리 유나이티드', { exact: true }).last().waitFor();
    const up = await track(page, '정말 탈퇴하시겠어요?', 700);
    assert.ok(new Set(up.map((f) => f[0])).size > 3, '시트가 올라오지 않음');
    const leave = page.getByRole('button', { name: '회원 탈퇴' }).last();
    await leave.click();
    await page.waitForTimeout(500);
    assert.equal(await page.getByText(/탈퇴하지 못했어요/).count(), 0, '취소했는데 요청함');
    yes = true;
    await leave.click();
    await page.getByText(/탈퇴하지 못했어요. 계정과 팀은 그대로예요/).waitFor();
    assert.equal(asked.length, 2);
    await page.getByRole('button', { name: '팀장 권한 넘기기' }).click();
    await page.getByRole('heading', { name: /멤버/ }).last().waitFor();
    await page.getByRole('button', { name: '뒤로 가기' }).last().click();
    await page.waitForTimeout(500);
    assert.equal(await page.getByRole('heading', { name: '설정' }).count(), 1, '설정으로 돌아오지 않음');
    return '취소·실패 모두 계정 그대로, 멤버 화면에 갔다가 설정으로';
  },
  async '알림: 읽음, 모두 읽음 실패, 관련 화면으로'() {
    const page = await open('role=admin');
    await page.getByRole('button', { name: '알림 2개 안 읽음' }).last().click();
    const dots = page.getByLabel('안 읽음', { exact: true });
    await dots.first().waitFor();
    assert.equal(await dots.count(), 2);
    await page.getByRole('button', { name: /공지사항/ }).last().click();
    await page.getByRole('heading', { name: '공지' }).last().waitFor();
    await page.getByRole('button', { name: '뒤로 가기' }).last().click();
    await page.waitForTimeout(500);
    assert.equal(await dots.count(), 1, '눌러 본 알림이 읽음이 아님');
    await page.getByRole('button', { name: '모두 읽음' }).click();
    await page.waitForTimeout(700);
    assert.equal(await dots.count(), 0);
    await page.getByRole('button', { name: /정산 요청/ }).first().click();
    await page.waitForTimeout(700);
    assert.equal(await page.getByRole('tab', { name: /정산/ }).last().getAttribute('aria-selected'), 'true');
    const bad = await open('role=admin&fail');
    await bad.getByRole('button', { name: '알림 2개 안 읽음' }).last().click();
    await bad.getByRole('button', { name: '모두 읽음' }).click();
    await bad.getByText('읽음으로 바꾸지 못했어요. 다시 눌러 주세요').waitFor();
    return '하나만 읽음 → 모두 읽음 → 정산 탭, 실패 안내';
  },
  async '시각 휠'() {
    const page = await open('role=admin&tab=Attendance');
    await page.getByRole('button', { name: '경기 만들기' }).click();
    await page.getByRole('button', { name: /^시작 시간/ }).click();
    await page.waitForTimeout(700);
    await page.getByText('21', { exact: true }).last().evaluate((e) => { let p = e; while (getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; p.scrollTop += 44; });
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: '확인' }).click();
    await page.getByRole('button', { name: '시작 시간, 20:01' }).waitFor({ timeout: 3000 });
    return '분 휠 한 칸 → 20:01, 칸에 반영';
  },
  async '소개: 버튼·밀기·건너뛰기, 다시 열면 안 나옴'() {
    const page = await open('start=fresh');
    await page.getByRole('button', { name: '시작하기' }).click();
    await page.getByText('01 / 06').waitFor();
    const drag = async (from, to) => { await page.mouse.move(from, 300); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(from + ((to - from) * i) / 8, 300); await page.mouse.up(); await page.waitForTimeout(400); };
    await drag(300, 100);
    await page.getByText('02 / 06').waitFor();
    await drag(100, 300);
    await page.getByText('01 / 06').waitFor();
    await page.getByRole('button', { name: '다음' }).click();
    const seen = (await track(page, '팀을 만들고 초대 코드를 공유하면\n팀원들이 바로 참여할 수 있어요.', 400)).map((f) => f[1]);
    assert.ok(seen.some((o) => o < 1) && seen.at(-1) === 1, `나타나는 움직임 ${range(seen)}`);
    await page.getByRole('button', { name: '건너뛰기' }).click();
    await page.getByRole('button', { name: '이메일로 로그인' }).waitFor();
    await page.goto(page.url().replace('fresh', 'login'));
    await page.getByRole('button', { name: '이메일로 로그인' }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('futsalclub:onboarding_seen')), 'true');
    const calm = await open('start=fresh', 'reduce');
    await calm.getByRole('button', { name: '시작하기' }).click();
    const still = (await track(calm, '01 / 06', 200)).map((f) => f[1]);
    assert.ok(still.every((o) => o === 1), '동작 줄이기인데 움직임');
    return `장 투명도 ${range(seen)}, 동작 줄이기 ${range(still)}`;
  },
  async '권한: 화면만으로는 안 묻고, 거절해도 들어감'() {
    const page = await open('start=perm&deny');
    const calls = () => page.evaluate(() => globalThis.calls);
    await page.waitForTimeout(500);
    assert.deepEqual(await calls(), {}, '누르기 전에 물었다');
    await page.getByRole('button', { name: '킥데이 시작하기' }).click();
    await page.getByText('알림 없이 시작해요. 내 정보의 설정에서 다시 켤 수 있어요').waitFor();
    assert.deepEqual(await calls(), { 'ask-notifications': 1 }, '켜지 않은 위치까지 물었다');
    await page.getByText('어떻게 시작할까요?').waitFor();
    const skip = await open('start=perm');
    await skip.getByRole('button', { name: '건너뛰기' }).click();
    await skip.getByText('어떻게 시작할까요?').waitFor();
    assert.deepEqual(await skip.evaluate(() => globalThis.calls), {});
    return '누른 뒤 알림만 한 번, 거절·건너뛰기 모두 앱으로';
  },
  async '로그인·가입·재설정: 두 번 눌러도 한 번, 실패해도 적은 값 유지'() {
    const twice = async (page, name) => { await page.getByRole('button', { name, exact: true }).last().evaluate((b) => { b.click(); b.click(); }); await page.waitForTimeout(900); };
    const count = (page) => page.evaluate(() => globalThis.calls);
    const fill = (page, label, text) => page.getByRole('textbox', { name: label, exact: true }).last().fill(text);
    const a = await open('start=login&auth=wrong');
    await a.getByRole('button', { name: '이메일로 로그인' }).click();
    await fill(a, '이메일', 'kickday@example.com'); await fill(a, '비밀번호', 'abcd1234!');
    await twice(a, '로그인');
    assert.deepEqual(await count(a), { signIn: 1 });
    await a.getByText('이메일 또는 비밀번호가 맞지 않아요').waitFor();
    assert.equal(await a.getByRole('textbox', { name: '비밀번호', exact: true }).inputValue(), 'abcd1234!');
    await a.getByRole('button', { name: '이메일로 회원가입' }).click();
    assert.equal(await a.getByRole('textbox', { name: '이메일', exact: true }).last().inputValue(), 'kickday@example.com', '적은 이메일이 회원가입으로 이어지지 않음');
    assert.ok(!(await a.evaluate(() => JSON.stringify(localStorage))).includes('abcd1234'), '비밀번호가 기기에 남음');
    const b = await open('start=login&auth=offline');
    await b.getByRole('button', { name: '이메일 회원가입' }).click();
    await fill(b, '이름', '김범준'); await fill(b, '이메일', 'kickday@example.com'); await fill(b, '비밀번호', 'abcd1234!');
    await twice(b, '가입하고 시작하기');
    await b.getByText('필수 항목에 동의해야 가입할 수 있어요').waitFor();
    assert.deepEqual(await count(b), {}, '동의 없이 가입을 보냄');
    await b.getByRole('switch', { name: '모두 동의' }).click();
    await twice(b, '가입하고 시작하기');
    assert.deepEqual(await count(b), { signUp: 1 });
    await b.getByText(/인터넷에 연결되지 않았어요/).waitFor();
    assert.equal(await b.getByRole('textbox', { name: '이름', exact: true }).inputValue(), '김범준');
    const c = await open('start=recover');
    await fill(c, '새 비밀번호', 'abcd1234!'); await fill(c, '새 비밀번호 확인', 'abcd1234!');
    await twice(c, '변경하고 로그인하기');
    assert.deepEqual(await count(c), { update: 1 });
    await c.getByText('어떻게 시작할까요?').waitFor(); // 정상 화면으로
    return '로그인·가입·재설정 요청 1번씩';
  },
  async '팀 만들기·초대: 두 번 눌러도 한 팀, 초대가 로그인 뒤까지 이어짐'() {
    const page = await open('start=team');
    await page.getByRole('button', { name: /팀 만들기/ }).click();
    await page.getByRole('textbox', { name: '팀 이름' }).fill('킥데이 FC');
    await page.getByRole('button', { name: '팀 만들기', exact: true }).evaluate((b) => { b.click(); b.click(); });
    await page.locator('[role=tablist]').locator('visible=true').first().waitFor();
    assert.equal(await page.evaluate(() => globalThis.calls.create_team), 1);
    // 답이 끊긴 사이 생긴 팀 — 묻기 전에는 들어가지도 또 만들지도 않고, 새로 만들기를 골라야 한 번 더 만든다
    const lost = await open('start=team&made=2');
    await lost.getByRole('button', { name: /팀 만들기/ }).click();
    await lost.getByRole('textbox', { name: '팀 이름' }).fill('킥데이 FC');
    await lost.getByRole('button', { name: '팀 만들기', exact: true }).click();
    await lost.getByText('방금 만든 팀인가요?').waitFor();
    assert.equal(await lost.evaluate(() => globalThis.calls.create_team), 1);
    await lost.getByRole('button', { name: '아니요, 새 팀 만들기' }).evaluate((b) => { b.click(); b.click(); });
    await lost.locator('[role=tablist]').locator('visible=true').first().waitFor();
    assert.equal(await lost.evaluate(() => globalThis.calls.create_team), 2);
    const inv = await open('start=login&link=' + encodeURIComponent('kickday://join?code=abcd1234efgh'));
    await inv.getByRole('button', { name: '이메일로 로그인' }).click();
    await inv.getByRole('textbox', { name: '이메일', exact: true }).fill('kickday@example.com');
    await inv.getByRole('textbox', { name: '비밀번호', exact: true }).fill('abcd1234!');
    await inv.getByRole('button', { name: '로그인', exact: true }).click();
    await inv.getByRole('textbox', { name: '초대 코드' }).waitFor();
    assert.equal(await inv.getByRole('textbox', { name: '초대 코드' }).inputValue(), 'abcd1234efgh');
    assert.equal(await inv.evaluate(() => globalThis.calls.join_team_by_invite), undefined, '누르기 전에 저절로 가입함');
    await inv.getByRole('button', { name: '이 팀에 참여하기' }).evaluate((b) => { b.click(); b.click(); });
    await inv.locator('[role=tablist]').locator('visible=true').first().waitFor();
    assert.equal(await inv.evaluate(() => globalThis.calls.join_team_by_invite), 1);
    assert.equal(await inv.evaluate(() => localStorage.getItem('kickday.invite')), null, '쓴 초대가 남음');
    return '팀 1개, 초대 코드 유지 → 참여 1번 → 지움';
  },
  async '단계가 바뀌면 맨 위로, 같은 단계에서는 그대로'() {
    const top = (page) => page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).overflowY === 'auto' && d.clientWidth && d.scrollHeight > d.clientHeight + 1).map((d) => d.scrollTop), 0));
    const down = (page, y) => page.evaluate((y) => { for (const d of document.querySelectorAll('div')) if (getComputedStyle(d).overflowY === 'auto' && d.clientWidth) d.scrollTop = y; }, y);
    const page = await open('role=admin&day=pre&now=2026-12-26T19:30:00%2B09:00&tab=Matchday');
    await down(page, 400);
    const before = await top(page);
    assert.ok(before > 100, `내려가지 않음 ${before}`);
    await page.getByRole('button', { name: /타이머 없이 기록/ }).click(); // '경기 시작'은 누르지 않는다
    await page.waitForTimeout(500);
    const live = await top(page);
    assert.equal(live, 0, '기록 화면이 내려간 채 열림');
    await down(page, 200);
    const at = await top(page);
    await page.getByRole('button', { name: /득점/ }).first().evaluate((b) => b.click()); // 눌러 보려고 화면을 끌어오지 않게
    await page.waitForTimeout(500);
    await page.getByRole('dialog').or(page.getByRole('button', { name: /닫기/ })).last().waitFor();
    await page.getByRole('button', { name: /^닫기$|닫기$/ }).last().click();
    await page.waitForTimeout(500);
    assert.equal(await top(page), at, '같은 단계인데 위치가 바뀜');
    const money = await open('role=admin&settle=two&tab=Settlement');
    await down(money, 900);
    const low = await top(money);
    await money.getByRole('button', { name: /12월 12일 구장비/ }).evaluate((b) => b.click());
    await money.waitForTimeout(400);
    assert.ok(low > 100 && (await top(money)) === 0, `다른 정산이 내려간 채 열림 ${low}`);
    return `편성 ${before} → 기록 ${live}, 득점 창 앞뒤 ${at} 유지`;
  },
  async '늦게 온 자료가 누를 버튼을 밀지 않음'() {
    const cases = [
      ['로그인', 'start=login', []], ['로그인(구글 없음)', 'start=login&social=none', []], ['간편 로그인', 'start=login', ['간편 로그인']],
      ['홈 팀원', 'role=member&settle=past', []], ['홈 팀장', 'role=admin', []], ['홈 빈 일정', 'role=member&state=empty', []], ['홈 비 올 확률', 'role=admin&weather=rain', []],
      ['경기 상세 팀장(비)', 'role=admin&weather=rain&booked', ['>MatchDetail:g1']], ['경기 상세 팀원', 'role=member&weather&booked', ['>MatchDetail:g1']],
      ['공지 팀원', 'role=member', ['>Announcements']], ['공지 팀장', 'role=admin', ['>Announcements']],
      ['팀 홈 팀원', 'role=member&tab=Team', []], ['팀 정보 팀장', 'role=admin&tab=Team', []], ['팀 관리', 'role=admin&tab=Club', [], 'matches'],
      ['정산 만들기', 'role=admin&booked&settle=pending', ['>SettlementForm:g0'], 'booking'], ['내 정보', 'role=member&tab=Profile', []],
      ['경기 탭 팀장', 'role=admin&tab=Discover', []], ['경기 탭 팀원', 'role=member&tab=Discover', []], ['내 참여', 'role=member&state=voted&tab=Discover', ['내 참여']],
      ['탈퇴', 'role=admin&tab=Profile', ['설정', '회원 탈퇴']], ['매치데이 편성', 'role=admin&day=pre&now=2026-12-26T19:30:00%2B09:00&tab=Matchday', []],
    ];
    const bad = [];
    const one = async ([name, query, taps, what = '']) => {
      const page = await open(`${query}&late=${what}`, 'reduce'); // 등장 움직임은 밀림이 아니다
      await page.setViewportSize({ width: 360, height: 1500 });
      await page.waitForTimeout(400); // 창 높이로 크기가 정해지는 그림이 자리를 잡은 뒤에 잰다
      for (const t of taps) {
        if (t[0] === '>') await page.evaluate((to) => globalThis.go(to[0], { matchId: to[1] }), t.slice(1).split(':'));
        else await page.getByRole('button', { name: t, exact: true }).or(page.getByRole('tab', { name: t, exact: true })).locator('visible=true').last().click();
        await page.waitForTimeout(700);
      }
      const moved = await page.evaluate(async () => {
        const at = (x, y) => document.elementFromPoint(x, y)?.closest('[role=button],[role=tab],[role=switch],[role=radio],input,textarea');
        const say = (e) => (e.getAttribute('aria-label') || e.placeholder || e.innerText || '?').split('\n')[0].slice(0, 24);
        const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top].map(Math.round); };
        const seen = () => [...document.querySelectorAll('[role=button],[role=tab],[role=switch],[role=radio],input,textarea')]
          .map((e) => { const b = e.getBoundingClientRect(); return { e, name: say(e), p: box(e), c: [b.left + b.width / 2, b.top + b.height / 2] }; }).filter((o) => at(...o.c) === o.e);
        const moved = (was) => was.flatMap((o) => {
          if (/닫기$/.test(o.name)) return []; // 아래에 붙은 시트는 위로 자란다 — 닫기만 올라가고 아래 버튼은 그대로
          if (o.e.isConnected) { const p = box(o.e); return Math.hypot(p[0] - o.p[0], p[1] - o.p[1]) > 1 ? [`${o.name} ${o.p}→${p}`] : []; }
          const now = at(...o.c);
          return now && say(now) !== o.name ? [`${o.name} 자리에 ${say(now)}`] : [];
        });
        const first = seen();
        globalThis.finishLate();
        await new Promise((ok) => setTimeout(ok, 250));
        const out = moved(first);
        const second = seen(); // 먼저 온 것만 보일 때 다시 잰다
        await new Promise((ok) => setTimeout(ok, 900));
        return { n: first.length, out: [...new Set([...out, ...moved(second)])] };
      });
      assert.ok(moved.n > 0, `${name}: 잴 버튼이 없음`);
      if (moved.out.length) bad.push(`${name}: ${moved.out.join(' | ')}`);
      await page.close();
    };
    for (let i = 0; i < cases.length; i += 6) await Promise.all(cases.slice(i, i + 6).map((c) => one(c).catch((e) => bad.push(`${c[0]}: ${e.message.split('\n')[0]}`))));
    assert.equal(bad.length, 0, `밀림 ${bad.length}/${cases.length} — ${bad.join(' // ')}`);
    return `${cases.length}개 화면에서 움직인 버튼 0`;
  },
  async '팀장 탭: 팀 관리·비용이 첫 화면, 갔다가 돌아옴'() {
    const page = await open('role=admin&settle=two');
    const tab = (name) => page.getByRole('tab', { name }).click();
    const tap = (name) => page.getByRole('button', { name }).locator('visible=true').last().click();
    const on = (name) => page.getByRole('header', { name, exact: true }).or(page.getByText(name, { exact: true })).locator('visible=true').first().waitFor({ timeout: 3000 });
    await tap('팀 관리');
    await on('팀 운영');
    assert.equal(await page.getByRole('tab', { name: '팀', exact: true }).getAttribute('aria-selected'), 'true');
    assert.equal(await page.getByRole('button', { name: /가입 신청/ }).count(), 0, '받을 곳이 없는 가입 신청 입구가 보임');
    await tap('팀 정보');
    await on('팀 정보');
    await tap(/뒤로/);
    await on('팀 운영');
    await tab(/^정산/);
    await on('총 비용');
    await tap(/12월 12일 구장비/);
    await page.getByRole('button', { name: '새 정산' }).locator('visible=true').waitFor({ timeout: 3000 });
    assert.match(await page.getByRole('tab', { name: /^정산/ }).getAttribute('aria-selected'), /true/);
    await tab(/^정산/); // 켜진 탭을 다시 누르면 첫 화면으로
    await on('총 비용');
    const member = await open('role=member&settle=two&tab=Costs'); // 팀원은 이름으로 열어도 자기 정산만
    await member.getByText('내 정산', { exact: true }).locator('visible=true').first().waitFor({ timeout: 3000 });
    assert.equal(await member.getByText('총 비용', { exact: true }).locator('visible=true').count(), 0);
    return '홈 → 82 → 53 → 82, 85 → 45 → 85, 팀원은 46';
  },
  // 지도는 가짜 SDK 로 잇는다 — 진짜 카카오 지도 확인이 아니다. iframe·메시지·크기 변화가 실제 브라우저에서 맞물리는지만 본다
  async '구장 찾기: 목록 ↔ 지도'() {
    const page = await open('role=admin&tab=Attendance&geo&venues=many');
    const referers = [];
    await page.route('https://dapi.kakao.com/**', async (r) => { referers.push((await r.request().allHeaders()).referer); return r.fulfill({ contentType: 'text/javascript', path: path.join(import.meta.dirname, 'fake-kakao-sdk.js') }); });
    await page.getByRole('button', { name: '경기 만들기' }).first().click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: '구장 찾기' }).click();
    await page.getByText('석촌 풋살장').waitFor();
    await page.getByRole('button', { name: '지도로 보기' }).click();
    const map = page.frameLocator('iframe[title="카카오 지도"]');
    const row = (name) => page.getByRole('radio', { name: new RegExp(name) });
    const middle = () => map.locator('.pin.on').evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2 - innerWidth / 2), Math.round(r.bottom - innerHeight / 2)]; });
    const near = ([x, y], why) => assert.ok(Math.abs(x) <= 1 && Math.abs(y) <= 1, `${why}: 가운데에서 ${x},${y}`);
    await map.getByRole('img', { name: '내 위치' }).waitFor();
    await page.getByRole('button', { name: '지도 확대' }).waitFor();
    // 누르는 칸 44 이상, 서로 닿지 않고 모두 지도 안
    const boxes = await map.locator('.pin').evaluateAll((a) => a.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom, innerWidth, innerHeight]; }));
    boxes.forEach((a, i) => {
      assert.ok(a[2] - a[0] >= 44 && a[3] - a[1] >= 44 && a[0] >= 0 && a[1] >= 0 && a[2] <= a[4] && a[3] <= a[5], `핀이 지도 밖 ${a}`);
      boxes.slice(i + 1).forEach((b) => assert.ok(a[0] >= b[2] - 0.5 || b[0] >= a[2] - 0.5 || a[1] >= b[3] - 0.5 || b[1] >= a[3] - 0.5, `핀 겹침 ${a} / ${b}`));
    });
    await row('석촌 풋살장').click();
    await map.locator('.pin.on[aria-label="석촌 풋살장"]').waitFor();
    near(await middle(), '고른 구장');
    await map.locator('.pin[aria-label="올림픽 풋살장"]').evaluate((e) => e.click());
    await map.locator('.pin.on[aria-label="올림픽 풋살장"]').waitFor();
    assert.equal(await row('올림픽 풋살장').getAttribute('aria-checked'), 'true', '핀을 골랐는데 목록은 그대로');
    assert.equal(await page.getByRole('radio', { checked: true }).count(), 1);
    // 목록으로 갔다 와도 그 지도 그대로
    await page.getByRole('button', { name: '뒤로 가기' }).last().click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: '지도로 보기' }).click();
    assert.equal(await page.getByText('지도를 불러오고 있어요').count(), 0, '돌아오며 다시 불러옴');
    await page.waitForTimeout(300);
    near(await middle(), '돌아온 뒤');
    await page.getByRole('button', { name: '구장 정보' }).click();
    await page.getByRole('button', { name: '이 구장으로 선택' }).click();
    await page.waitForTimeout(500);
    assert.equal(await page.getByLabel('구장명 또는 주소').inputValue(), '올림픽 풋살장');
    assert.deepEqual(referers, [`${origin}/`], `${JSON.stringify(referers)} 지도는 한 번만, 등록할 도메인으로 부른다`);
    return `핀 ${boxes.length}개 겹침 0, 지도 불러오기 1번`;
  },
  // 밖으로 나가는 주소는 미리보기가 열지 않고 적어만 둔다 — 진짜 예약 사이트에 닿지 않는다
  async '구장 예약: 나갔다 돌아와 기록'() {
    const page = await open('role=admin&tab=Attendance&geo&book');
    const seen = (text) => page.getByText(text).locator('visible=true').first().waitFor({ timeout: 4000 });
    const press = async (name) => { await page.getByRole('button', { name }).locator('visible=true').last().click(); await page.waitForTimeout(600); };
    const opened = () => page.evaluate(() => globalThis.opened);
    await page.evaluate(() => globalThis.go('MatchDetail', { matchId: 'g1' }));
    await page.waitForTimeout(600);
    await press(/^구장 정보/);
    await press('예약하러 가기');
    assert.deepEqual(await opened(), ['https://booking.example.com/jamsil-a']);
    await seen(/예약했다면 구장비를 확인하고/);
    assert.equal(await page.getByLabel('예약 링크').inputValue(), 'https://booking.example.com/jamsil-a');
    await page.evaluate(() => globalThis.nav.goBack()); // 예약하지 않고 나감
    await seen('예약했다면 눌러서 기록해 주세요');
    await press(/^구장 예약/);
    await press('기록 저장');
    await seen(/대관비 150,000원/);
    // 경기 만들기에서 다녀오면 만든 뒤 안내에서 그 경기의 기록으로
    const form = await open('role=admin&tab=Attendance&geo&book');
    const tap = async (name) => { await form.getByRole('button', { name }).locator('visible=true').last().click(); await form.waitForTimeout(600); };
    await form.evaluate(() => globalThis.go('MatchForm', {}));
    await form.waitForTimeout(600);
    await tap('구장 찾기');
    await tap(/^잠실 풋살파크 A구장/);
    await tap('예약하러 가기');
    assert.equal(await form.getByLabel('구장명 또는 주소').inputValue(), '잠실 풋살파크 A구장');
    await tap(/경기 만들고/);
    await tap('예약 기록하기');
    await form.getByText('기록 전', { exact: true }).locator('visible=true').waitFor({ timeout: 4000 });
    assert.equal(await form.getByLabel('구장비 (원)').inputValue(), '150,000');
    return '상세 → 예약 → 기록 → 연결, 만들기 → 예약 → 기록';
  },
  // 진짜 손가락 자리를 눌러 본다 — 짚은 버튼도 하단 탭도 안내가 끝날 때까지 받지 않는다
  async '홈 안내: 짚은 버튼을 눌러도 투표·이동 없음, 말풍선이 가리지 않음'() {
    const steps = [['참석', '보류'], ['매치데이', '참석 명단'], ['정산', '일정'], ['일정', '정산']];
    const seen = await Promise.all([[360, 756], [360, 690], [390, 844], [320, 568], [844, 390]].map(async ([w, h]) => {
      const page = await open('role=admin&tour');
      await page.setViewportSize({ width: w, height: h });
      const bubble = page.getByRole('dialog', { name: '홈 안내' });
      await bubble.waitFor();
      for (const [i, [name]] of steps.entries()) {
        await bubble.getByText(`${i + 1}/4`, { exact: true }).waitFor();
        await page.waitForTimeout(700); // 다시 재서 따라올 때까지
        const [b, t, view] = await page.evaluate((name) => {
          const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
          const el = [...document.querySelectorAll('[role=button]')].find((e) => e.innerText.trim() === name && !e.closest('[role=dialog]'));
          let s = el; while (s && getComputedStyle(s).overflowY !== 'auto') s = s.parentElement;
          return [box(document.querySelector('[role=dialog]')), box(el), { ...box(s), b: document.querySelector('[role=tablist]').getBoundingClientRect().top }];
        }, name);
        const at = `${w}x${h} ${name}`;
        assert.ok(b.l >= 0 && b.r <= w && b.t >= 0 && b.b <= h, `말풍선이 화면 밖 ${at} ${JSON.stringify(b)}`);
        assert.ok(b.t >= t.b || b.b <= t.t, `말풍선이 버튼을 가림 ${at}`);
        assert.ok(t.t >= view.t - 1 && t.b <= view.b + 1, `버튼이 스크롤 밖이거나 탭바 뒤 ${at}`);
        await page.mouse.click((t.l + t.r) / 2, (t.t + t.b) / 2);
        await page.mouse.click(w * 0.5, h - 24); // 하단 '팀' 탭
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => globalThis.nav.getCurrentRoute().name), 'Home', `안내 중에 이동함 ${at}`);
        assert.ok(await bubble.getByText(`${i + 1}/4`, { exact: true }).isVisible(), `뒤를 눌렀더니 넘어감 ${at}`);
        assert.equal(await page.getByText('참석이에요', { exact: false }).count(), 0, `안내 중에 투표됨 ${at}`);
        if (i === 0) assert.ok(await page.evaluate(() => !!document.querySelector('[role=tablist]').closest('[aria-hidden=true]')), '낭독기가 뒤 화면을 읽음');
        await bubble.getByRole('button', { name: i < 3 ? '다음' : '확인' }).click();
      }
      await bubble.waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => !!document.querySelector('[role=tablist]').closest('[aria-hidden=true]')), false);
      await page.getByRole('button', { name: '참석', exact: true }).click(); // 끝나면 앱은 그대로 눌린다
      await page.getByText('참석이에요', { exact: false }).waitFor();
      await page.close();
      return `${w}x${h}`;
    }));
    return `${seen.join(' ')} 에서 4단계 모두`;
  },
  async '홈 안내: 새로 만든 팀에서 한 번, 다시 열면 없음, 설정에서 다시 보기'() {
    const page = await open('start=team&tour');
    const bubble = page.getByRole('dialog', { name: '홈 안내' });
    await page.getByRole('button', { name: /팀 만들기/ }).click();
    await page.getByPlaceholder('예: 킥데이 FC').fill('새 팀');
    await page.getByRole('button', { name: '팀 만들기', exact: true }).click();
    await page.getByText(/팀을 만들었어요/).waitFor();
    assert.equal(await bubble.count(), 0, '토스트와 겹쳐 뜸');
    await bubble.getByText('경기를 만들면 참석을 받아요').waitFor();
    assert.equal(await page.getByText(/팀을 만들었어요/).count(), 0, '토스트와 겹쳐 뜸');
    await bubble.getByRole('button', { name: '건너뛰기' }).click();
    await bubble.waitFor({ state: 'detached' });
    await page.goto(`${origin}/?start=done&tour`); // 앱을 다시 연 것
    await page.getByText('첫 경기를 잡아 볼까요?').waitFor();
    await page.waitForTimeout(1500);
    assert.equal(await bubble.count(), 0, '다시 열었더니 또 뜸');
    await page.getByRole('tab', { name: '내 정보' }).click();
    await page.getByRole('button', { name: '설정', exact: true }).click();
    await page.getByRole('button', { name: '홈 안내 다시 보기' }).click();
    await bubble.getByText('1/4', { exact: true }).waitFor();
    // 나타남은 짧게, 움직임 줄이기에서는 바로
    const fade = async (motion) => {
      const p = await open('role=admin&tour', motion);
      await p.getByRole('dialog', { name: '홈 안내' }).waitFor();
      await p.waitForTimeout(400);
      const out = await p.evaluate(() => new Promise((done) => {
        const seen = []; const t0 = performance.now();
        [...document.querySelectorAll('[role=dialog] [role=button]')].at(-1).click();
        const step = () => { const d = document.querySelector('[role=dialog]'); if (d?.innerText.includes('2/4')) seen.push(+getComputedStyle(d).opacity); performance.now() - t0 < 900 ? requestAnimationFrame(step) : done(seen); };
        step();
      }));
      await p.close();
      return out;
    };
    const [moving, still] = [await fade('no-preference'), await fade('reduce')];
    assert.ok(moving.some((o) => o < 1) && moving.at(-1) === 1, `나타남 없음 ${range(moving)}`);
    assert.ok(still.filter((o) => o < 1).length <= 1, `움직임 줄이기인데 나타남 ${still.slice(0, 8)}`);
    return `나타남 ${range(moving)}, 줄이기 ${range(still)}`;
  },
};
const names = Object.keys(tests).filter((n) => n.includes(only));
const results = await Promise.allSettled(names.map((n) => tests[n]()));
results.forEach((r, i) => console.log(r.status === 'fulfilled' ? 'PASS' : 'FAIL', names[i], '·', r.value ?? `${r.reason.message.split('\n')[0]} ${r.reason.stack.match(/motion\.mjs:\d+/g)?.[0] ?? ''}`));
await browser.close();
server.close();
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0;
