// 실제 앱 화면 캡처 + 배치 재기 — 헤드리스 Chromium 만 쓴다(사용자 화면·마우스를 건드리지 않는다).
// 번들: node scripts/kickday-preview/build.mjs <dist> (예시 키와 가짜 서버 주소를 넣어 만든다).
// node shots.mjs <dist> <출력 폴더> <chromium 실행 파일> <playwright-core 경로> <폭x높이@배율> <이름|주소 쿼리|누를 글자(>로 이어 씀, '칸 안내=글'·'#칸 이름=글'은 입력, 'tab:'·'radio:'·'switch:' 로 종류를 고른다)>...
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [dist, out, exe, pw, view, ...cases] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(path.join(pw, 'index.mjs')).href);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf' };
const server = http.createServer((req, res) => {
  let file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
fs.mkdirSync(out, { recursive: true });
const report = [];
const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--mute-audio'] });

// 렌더된 요소를 재서 기준에서 벗어난 것만 돌려준다: 8 배수 아닌 안쪽 여백·바깥 여백·간격·높이(1px 테두리 제외), 터치 44, 겹침, 잘림, 밑선, 버튼 높이
function audit() {
  const out = new Set();
  const box = (e) => e.getBoundingClientRect();
  const shown = (e) => { const r = box(e); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden'; };
  const tag = (e) => (e.innerText || e.getAttribute('aria-label') || '(그림)').replace(/\s+/g, ' ').slice(0, 18);
  // 맨 위에 보이는 화면만: 열린 시트가 있으면 시트, 아니면 스크롤 영역이 든 화면
  const top = (d) => { const r = box(d); const hitEl = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 2, r.top + Math.min(r.height / 2, 60))); return hitEl && (d.contains(hitEl) || hitEl.contains(d)); };
  const scroll = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).overflowY === 'auto' && shown(d) && top(d)).at(-1);
  if (!scroll) return ['스크롤 영역을 못 찾음'];
  const bar = [...document.querySelectorAll('[role=tablist]')].filter((t) => shown(t) && !scroll.contains(t)).at(-1);
  const off = (v) => Math.abs(v / 8 - Math.round(v / 8)) * 8 > 0.3;
  const texts = [...scroll.querySelectorAll('[dir=auto]')].filter((e) => shown(e) && !e.parentElement.closest('[dir=auto]') && !/^[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]$/u.test(e.innerText.trim())); // 아이콘 글꼴 제외
  for (const e of scroll.querySelectorAll('*')) {
    if (!shown(e) || e.closest('svg') || e.parentElement.closest('[dir=auto]')) continue;
    const c = getComputedStyle(e);
    const column = c.flexDirection.startsWith('column');
    for (const k of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', ...(e.children.length < 2 ? [] : column ? ['rowGap'] : c.flexWrap === 'wrap' ? ['rowGap', 'columnGap'] : ['columnGap'])]) if (off(parseFloat(c[k]) || 0)) out.add(`간격 ${k} ${c[k]} · ${tag(e)}`);
  }
  for (const e of texts) if (off(box(e).height) && !e.closest("[aria-label^=참석자]") && e.innerText.trim().length > 1) out.add(`높이 ${box(e).height.toFixed(1)} · ${tag(e)}`);
  const buttons = [...document.querySelectorAll('[role=button],[role=tab],[tabindex="0"]')].filter((e) => shown(e) && top(e));
  for (const e of buttons) { const r = box(e); if (r.width < 44 || r.height < 44) out.add(`터치 ${r.width}x${r.height} · ${tag(e)}`); }
  const mint = buttons.filter((e) => e.querySelector('[id^=mint]'));
  if (mint.length > 1) out.add(`주 버튼 ${mint.length}개 · ${mint.map(tag).join(' / ')}`);
  // 글자 겹침·잘림
  // 낱말마다 재서 합친다 — 줄 끝 빈칸은 보이지 않으므로 빼고
  const ink = (e) => {
    const rects = [];
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/\S+/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); rects.push(...g.getClientRects()); }
    return { left: Math.min(...rects.map((q) => q.left)), right: Math.max(...rects.map((q) => q.right)), top: Math.min(...rects.map((q) => q.top)), bottom: Math.max(...rects.map((q) => q.bottom)) };
  };
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const inks = texts.map((e) => [e, ink(e)]);
  inks.forEach(([e, r], i) => {
    inks.slice(i + 1).forEach(([f, q]) => hit(r, q) && out.add(`겹침 ${tag(e)} × ${tag(f)}`));
    const im = [...scroll.querySelectorAll('img')].filter(shown).find((m) => hit(r, { left: box(m).left + 10, right: box(m).right - 10, top: box(m).top + 10, bottom: box(m).bottom - 10 }));
    if (im) out.add(`겹침 ${tag(e)} × 그림`);
    if (bar && hit(r, box(bar))) out.add(`탭바에 가림 ${tag(e)}`);
    if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4) out.add(`잘림 ${tag(e)} ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight}`);
    for (let p = e.parentElement; p && p !== scroll; p = p.parentElement) if (r.right > box(p).right + 1 || r.left < box(p).left - 1) { out.add(`넘침 ${tag(e)}`); break; }
  });
  // 밑선: 같은 줄로 보이는(밑선 차 1~7) 글자
  const base = texts.map((e) => { const s = document.createElement('span'); s.style.cssText = 'display:inline-block;width:0;height:0'; e.prepend(s); const y = box(s).bottom; s.remove(); return [e, y]; });
  base.forEach(([e, y], i) => base.slice(i + 1).forEach(([f, z]) => { const d = Math.abs(y - z); if (d > 0.6 && d < 8) out.add(`밑선 ${d.toFixed(1)} · ${tag(e)} / ${tag(f)}`); }));
  // 화면 맨 위 카드들의 좌우 끝·사이 간격
  const kids = [...scroll.firstElementChild.children].flatMap((e) => (e.children.length > 1 && parseFloat(getComputedStyle(e).rowGap) > 0 ? [...e.children] : [e])).filter(shown).map(box);
  out.add(`카드 사이 ${kids.slice(1).map((r, i) => +(r.top - kids[i].bottom).toFixed(1))} · 좌우 ${[...new Set(kids.map((r) => `${r.left}/${innerWidth - r.right}`))]}`);
  return [...out];
}

const [, W, H, S] = view.match(/^(\d+)x(\d+)@(\d)$/).map(Number);
async function shoot(spec) {
  const [name, query = '', taps = ''] = spec.split('|');
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: S, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = async () => {}; }); // 소리는 절대 내지 않는다 — 타이머(호루라기) 화면도 열지 않는다
  const errors = [];
  page.on('pageerror', (e) => errors.push(`오류 ${e.message.slice(0, 160)}`));
  await page.clock.install({ time: new Date(new URLSearchParams(query).get('now') ?? '2026-12-24T10:00:00+09:00') });
  await page.route((u) => !u.href.startsWith(origin), (r) => r.abort()); // 서버·운영 DB 에 닿지 않는다
  // 카카오 지도만 따로: &sdk=hang(답이 안 옴) | real(진짜 카카오 서버에 물음 — 키가 맞고 이 주소가 등록돼 있어야 지도가 뜬다). 없으면 끊긴 것
  const sdk = new URLSearchParams(query).get('sdk');
  if (sdk) await page.route(/^https?:\/\/([a-z0-9-]+\.)*(kakao\.com|daumcdn\.net|kakaocdn\.net)\//, (r) => (sdk === 'real' ? r.continue() : undefined));
  await page.goto(`${origin}/?${query}`);
  await page.locator('[role=tablist],[role=heading],[role=progressbar],[role=button]').locator('visible=true').first().waitFor({ timeout: 12000 });
  await page.evaluate(() => document.fonts.ready);
  const settle = async () => { await page.clock.runFor(1500); await page.waitForTimeout(500); };
  await settle();
  for (const t of taps.split('>').filter(Boolean)) { const [field, text] = t.split('='); if (text) { await (field[0] === '#' ? page.getByLabel(field.slice(1), { exact: true }) : page.getByPlaceholder(field)).last().fill(text); await settle(); continue; } const role = t.match(/^(tab|radio|switch):/)?.[1]; await page.getByRole(role ?? 'button', { name: new RegExp(role ? t.slice(role.length + 1) : t) }).last().click({ timeout: 8000 }); await settle(); }
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  // 한 화면보다 길면 높이를 내용만큼 늘려 전체도 찍는다 → 탭바는 맨 아래 한 번만 나온다
  const extra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).overflowY === 'auto' && d.clientWidth > 0 && d.getBoundingClientRect().left < innerWidth).map((d) => d.scrollHeight - d.clientHeight)));
  if (extra > 1) {
    await page.setViewportSize({ width: W, height: H + extra });
    await settle();
    await page.screenshot({ path: path.join(out, `${name}-full.png`) });
  }
  report.push({ name, bad: [...errors, ...(await page.evaluate(audit))] });
  await page.close();
}
await Promise.all(cases.map((c) => shoot(c).catch((e) => report.push({ name: c.split('|')[0], bad: [`오류 ${e.message.split('\n')[0]}`] }))));
// 같은 문제는 한 줄로 묶는다
const found = new Map();
for (const { name, bad } of report) for (const b of bad) found.set(b, [...(found.get(b) ?? []), name]);
for (const [b, names] of [...found].sort()) console.log(b, '←', names.length === report.length ? '전부' : names.join(' '));
await browser.close();
server.close();
