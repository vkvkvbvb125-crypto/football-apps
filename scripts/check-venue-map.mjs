// 구장 찾기 지도 점검: node scripts/check-venue-map.mjs   (네트워크·카카오 미접속 — 지도 SDK 는 가짜)
// 목록 ↔ 핀 ↔ 상세가 늘 같은 구장, 거리, 겹친 핀, 구장 이름은 데이터로만, 지도 밖 이동 금지, 키 없음·실패·시간 초과·위치 거부에서도 목록은 그대로.
// 실제 화면(VenuePicker)과 실제 지도 페이지 코드(kakaoMapPage)를 이어 붙여 돌린다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { React, act, appState, button, create, flush, location, shows, take, texts } from './screen-harness.mjs';

process.env.EXPO_PUBLIC_KAKAO_MAPS_JS_KEY = 'test-key';
const { VenuePicker } = await import('../src/features/attendance/components/PlaceSearchModal.tsx');
const { staysOnMap } = await import('../src/features/attendance/components/MapFrame.tsx');
const { mapPage, parseMapMessage } = await import('../src/features/attendance/utils/kakaoMapPage.ts');
const { mapFocus } = await import('../src/features/attendance/utils/venueFinder.ts');
const fakeSdk = readFileSync(new URL('./kickday-preview/fake-kakao-sdk.js', import.meta.url), 'utf8');

// ── 메시지: 형식과 구장 ID ──
const ids = new Set(['a']);
const msg = (o) => parseMapMessage(JSON.stringify(o), ids);
assert.deepEqual(msg({ type: 'select', id: 'a' }), { type: 'select', id: 'a' });
assert.deepEqual(msg({ type: 'select', id: null }), { type: 'select', id: null });
assert.deepEqual(msg({ type: 'ready', extra: 1 }), { type: 'ready' });
for (const bad of [{ type: 'select', id: 'x' }, { type: 'select' }, { type: 'select', id: 1 }, { type: 'open', url: 'https://x' }, null, 3, []]) assert.equal(msg(bad), null, JSON.stringify(bad));
for (const bad of ['', '{', undefined, { type: 'ready' }]) assert.equal(parseMapMessage(bad, ids), null);

// ── 지도 밖 주소 ──
assert.ok(staysOnMap({ url: 'https://kickday.app/' }) && staysOnMap({ url: 'about:blank' }));
for (const url of ['https://map.kakao.com/', 'https://kickday.app.evil.com/', 'https://kickday.app/x', 'http://kickday.app', 'intent://x', 'kakaomap://open', 'javascript:1']) assert.equal(staysOnMap({ url }), false, url);

// ── 처음 맞출 범위: 가까운 구장 + 나. 근처에 없으면 구장만 ──
const me = { latitude: 37.515, longitude: 127.08 };
const near = { latitude: 37.52, longitude: 127.08 };
const busan = { latitude: 35.18, longitude: 129.07 };
assert.deepEqual(mapFocus([near, busan, { latitude: null, longitude: null }], me), [near, me]);
assert.deepEqual(mapFocus([busan], me), [busan]);
assert.deepEqual(mapFocus([near, busan], null), [near, busan]);
assert.deepEqual(mapFocus([], me), [me]);
assert.deepEqual(mapFocus([], null), []);

// ── 키는 주소 값으로만 들어간다 ──
const color = { bg: '#000', accent: '#0f0', onAccent: '#000', text: '#fff' };
assert.ok(!mapPage('"><script>x', color).includes('"><script>x'));

/** 지도 페이지를 가짜 브라우저에서 돌린다. 앱으로 나가는 글은 out 으로 */
function openPage(html, out, { sdk = 'ok' } = {}) {
  const win = { listeners: {} };
  const el = (tag) => ({ tag, children: [], attrs: {}, style: {}, listeners: {}, clientWidth: 390, clientHeight: 300,
    setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); c.parent = this; }, remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); },
    addEventListener(k, f) { (this.listeners[k] ??= []).push(f); }, set innerHTML(v) { throw new Error('innerHTML 로 그리면 안 됨'); } });
  const mapEl = el('div');
  const src = html.match(/data-sdk="([^"]+)"/)[1].replaceAll('&amp;', '&');
  const doc = Object.assign(el('document'), { getElementById: () => mapEl, createElement: el, body: { getAttribute: () => src } });
  Object.assign(win, { document: doc, JSON, Math, Array, String, setTimeout, console, addEventListener: el('w').addEventListener, ReactNativeWebView: { postMessage: out } });
  win.window = win.parent = win;
  const ctx = vm.createContext(win);
  doc.head = { appendChild: (s) => { assert.equal(s.src, 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=test-key&autoload=false'); if (sdk === 'ok') setTimeout(() => { vm.runInContext(fakeSdk, ctx); s.onload(); }, 0); if (sdk === 'fail') setTimeout(() => s.onerror(), 0); } };
  vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1], ctx);
  const pins = () => mapEl.children.flatMap((b) => b.children).filter((c) => c.tag === 'button');
  return {
    win, mapEl, pins,
    receive: (data) => win.listeners.message.forEach((f) => f({ data })),
    pin: (name) => pins().find((p) => p.attrs['aria-label'].includes(name)),
    on: () => pins().filter((p) => p.attrs['aria-pressed'] === 'true').map((p) => p.attrs['aria-label']),
    me: () => mapEl.children.flatMap((b) => b.children).some((c) => c.attrs['aria-label'] === '내 위치'),
    fire: (name) => win.listeners[name]?.forEach((f) => f({})),
    calls: () => JSON.parse(JSON.stringify(win.fakeMap.calls)), // 다른 실행 환경의 배열이라 옮겨 담는다
  };
}

const evil = '</script><img src=x onerror=alert(1)>풋살장';
const RESULTS = [
  { id: 'k2', name: evil, category: '풋살장', address: '서울 광진구 자양동', latitude: 37.53, longitude: 127.07 },
  { id: 'k1', name: '하이파이브 1구장', category: '풋살장', address: '서울 성동구 성수동', latitude: 37.52, longitude: 127.08 },
  { id: 'k3', name: '하이파이브 2구장', category: '풋살장', address: '서울 성동구 성수동', latitude: 37.52, longitude: 127.08 },
  { id: 'k4', name: '하이파이브 1구장', category: '풋살장', address: '서울 송파구 방이동', latitude: 37.516, longitude: 127.12 },
];
const recent = [{ name: '지난 구장', category: null, address: '서울 송파구 잠실동', latitude: 37.515, longitude: 127.09 }, { name: '위치 모르는 구장', category: null, address: null, latitude: null, longitude: null }];

const settle = () => act(async () => { for (let i = 0; i < 12; i++) await flush(); });
async function open({ allowed = true, sdk, results = RESULTS, search = 'resolve', undecided } = {}) {
  Object.assign(location, { permission: { granted: allowed, canAskAgain: true }, services: true, coords: me });
  const s = { pages: [], scrolls: [], picked: [], closed: 0, sdk };
  const createNodeMock = (e) => {
    if (e.type === 'ScrollView') return { scrollTo: (o) => s.scrolls.push(o.y) };
    if (e.type !== 'WebView') return null;
    const html = e.props.source.html;
    assert.ok(!RESULTS.some((r) => html.includes(r.name)) && !html.includes('37.52'), '구장 이름·좌표가 HTML 에 들어감');
    const page = openPage(html, (data) => web(s.r)?.props.onMessage({ nativeEvent: { data } }), { sdk: s.sdk });
    s.pages.push(page);
    return { postMessage: page.receive };
  };
  await act(async () => { s.r = create(React.createElement(VenuePicker, { visible: true, onClose: () => s.closed++, onSelect: (v) => s.picked.push(v), recent, onUndecided: undecided }), { createNodeMock }); });
  await settle();
  if (allowed) { const q = await take('searchPlaces', '풋살장'); await act(async () => q[search](search === 'reject' ? new Error('x') : results)); await settle(); }
  s.page = () => s.pages.at(-1);
  s.press = async (label) => { await act(async () => button(s.r, label)()); await settle(); };
  s.tap = async (name) => { const p = s.page().pin(name); assert.ok(p, `핀 없음: ${name}`); await act(async () => p.listeners.click.forEach((f) => f())); await settle(); };
  s.rows = () => s.r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'radio');
  s.picks = () => s.rows().filter((n) => n.props['aria-checked']).map((n) => texts({ root: n })[0]);
  s.sheet = () => s.r.root.findAll((n) => n.type?.name === 'VenueDetailSheet').map((n) => [n.props.venue.name, n.props.visible])[0];
  return s;
}
const web = (r) => r?.root.findAll((n) => n.type === 'WebView')[0];
const close = (s) => act(async () => { s.r.unmount(); await flush(); });

{
  const s = await open();
  assert.equal(web(s.r), undefined, '목록만 볼 때는 카카오를 부르지 않는다');
  assert.ok(shows(s.r, '서울 성동구 성수동 · 0.6km') && shows(s.r, '최근 이용 · 0.9km'), `거리 — ${texts(s.r)}`);
  await s.press('지도로 보기');
  assert.ok(!shows(s.r, '지도를 불러오고 있어요') && !shows(s.r, '지도를 불러오지 못했어요'), '지도가 뜨면 안내가 사라짐');
  assert.ok(s.page().me(), '내 위치 표시');
  assert.ok(s.page().calls().some((c) => c[0] === 'setBounds' && c[1] === 6), `가까운 구장 다섯(같은 이름도 따로)과 내 위치에 맞춤 — ${JSON.stringify(s.page().calls())}`);

  // 목록 → 지도
  await s.press(evil);
  assert.deepEqual(s.page().calls().at(-1), ['panTo', 37.53, 127.07], '지도가 고른 구장으로');
  assert.deepEqual(s.page().on(), [evil], '핀이 선택됨(이름은 글자 그대로)');
  assert.deepEqual(s.picks(), [evil]);
  assert.deepEqual(s.sheet(), [evil, false]);

  // 핀 → 목록·상세
  await act(async () => { for (const n of s.r.root.findAll((x) => x.type === 'View' && x.props.onLayout)) n.props.onLayout({ nativeEvent: { layout: { y: 100, height: 1 } } }); });
  s.scrolls.length = 0;
  await s.tap('지난 구장');
  assert.deepEqual([s.picks(), s.page().on(), s.sheet()], [['지난 구장'], ['지난 구장'], ['지난 구장', false]]);
  assert.equal(s.scrolls.length, 1, '목록이 고른 줄로');
  await s.press('구장 정보');
  assert.deepEqual(s.sheet(), ['지난 구장', true], '상세도 같은 구장');

  // 같은 자리 구장: 가까이 가서도 겹치면 누를 때마다 다음 구장
  while (s.page().win.fakeMap.l > 1) await s.press('지도 확대');
  assert.ok(s.page().pin('구장 2곳: 하이파이브 1구장, 하이파이브 2구장'), '겹친 핀은 수로 묶음');
  await s.tap('하이파이브 2구장');
  assert.deepEqual(s.picks(), ['하이파이브 1구장']);
  await s.tap('하이파이브 2구장');
  assert.deepEqual(s.picks(), ['하이파이브 2구장']);
  assert.ok(s.page().on()[0].startsWith('구장 2곳: 하이파이브 2구장'), '묶여 있어도 고른 구장이 앞');

  // 지도에 없는 구장도 고를 수 있고, 지도는 그대로
  let calls = s.page().calls().length;
  await s.press('위치 모르는 구장');
  assert.equal(s.page().calls().length, calls);
  assert.ok(shows(s.r, '지도에 표시할 위치 없음'));
  assert.deepEqual([s.page().on(), s.picks()], [[], ['위치 모르는 구장']]);

  // 목록 보기로 갔다 와도 같은 지도. 숨은 사이 고른 구장이 돌아오면 반영된다
  const html = web(s.r).props.source;
  await s.press('뒤로 가기');
  assert.equal(s.closed, 0, '지도에서 뒤로 = 목록');
  await s.press('하이파이브 2구장');
  await s.press('지도로 보기');
  assert.equal(s.pages.length, 1, '지도를 새로 부름');
  assert.equal(web(s.r).props.source, html);
  assert.deepEqual([s.page().on().length, s.picks()], [1, ['하이파이브 2구장']]);

  // 검색: 답이 오기 전에는 앞의 핀을 두고, 오면 바꾼다
  const n = s.page().pins().length;
  await act(async () => { s.r.root.findAll((x) => x.type === 'TextInput')[0].props.onChangeText('없는 곳'); });
  await settle();
  assert.equal(s.page().pins().length, n, '검색 중에 핀이 깜빡임');
  await act(async () => { await new Promise((ok) => setTimeout(ok, 320)); });
  const q = await take('searchPlaces', '없는 곳');
  await act(async () => q.resolve([]));
  await settle();
  assert.equal(s.page().pins().length, 0);
  assert.ok(shows(s.r, '검색 결과가 없어요.'));

  // 지도 프로세스가 꺼지면 다시 부르고 상태를 되살린다
  await act(async () => { s.r.root.findAll((x) => x.type === 'TextInput')[0].props.onChangeText('지난'); });
  await act(async () => { await new Promise((ok) => setTimeout(ok, 320)); });
  await act(async () => (await take('searchPlaces', '지난')).resolve([]));
  await settle();
  await act(async () => web(s.r).props.onContentProcessDidTerminate());
  await settle();
  assert.equal(s.pages.length, 2);
  assert.ok(s.page().pin('지난 구장') && !shows(s.r, '지도를 불러오고 있어요'));
  await s.tap('지난 구장');
  await s.press('지난 구장 선택');
  assert.deepEqual([s.picked.map((v) => v.name), s.closed], [['지난 구장'], 1]);
  await close(s);
}

// ── 앱에 돌아왔을 때: 지도를 새로 부르지 않는다 ──
{
  const s = await open();
  await s.press('지도로 보기');
  await act(async () => { appState('background'); appState('active'); });
  await settle();
  assert.equal(s.pages.length, 1);
  // 화면이 접혔다(크기 0) 펴져도 보던 자리
  const page = s.page();
  const { c } = page.win.fakeMap;
  page.mapEl.clientWidth = 0;
  page.fire('resize');
  page.mapEl.clientWidth = 390;
  page.fire('resize');
  assert.deepEqual(page.win.fakeMap.c, c);
  // 지도를 눌러 선택을 풀면 바닥 버튼도 처음으로
  await s.tap('지난 구장');
  await act(async () => page.win.fakeFire('click'));
  await settle();
  assert.deepEqual([s.picks(), page.on()], [[], []]);
  await close(s);
}

// ── 지도를 못 띄워도 목록·검색·거리·상세는 그대로 ──
const listWorks = async (s, why) => {
  assert.ok(shows(s.r, '지도를 불러오지 못했어요') && shows(s.r, '목록과 검색은 그대로 쓸 수 있어요.'), `${why}: 안내 없음 — ${texts(s.r)}`);
  button(s.r, '지도 다시 시도');
  assert.ok(shows(s.r, '0.6km'), `${why}: 거리`);
  await s.press('하이파이브 2구장');
  assert.deepEqual(s.picks(), ['하이파이브 2구장'], why);
  await s.press('구장 정보');
  assert.deepEqual(s.sheet(), ['하이파이브 2구장', true], why);
};
{
  delete process.env.EXPO_PUBLIC_KAKAO_MAPS_JS_KEY;
  const s = await open();
  await s.press('지도로 보기');
  assert.equal(web(s.r), undefined, '키가 없으면 카카오를 부르지 않는다');
  await listWorks(s, '키 없음');
  await s.press('지도 다시 시도');
  assert.ok(shows(s.r, '지도를 불러오지 못했어요'));
  await close(s);
  process.env.EXPO_PUBLIC_KAKAO_MAPS_JS_KEY = 'test-key';
}
{
  const s = await open({ sdk: 'fail' });
  await s.press('지도로 보기');
  await listWorks(s, '끊김·도메인 미등록');
  s.sdk = 'ok';
  await s.press('지도 다시 시도');
  assert.equal(s.pages.length, 2);
  assert.ok(!shows(s.r, '지도를 불러오지 못했어요'), '다시 시도하면 뜬다');
  assert.ok(s.page().on()[0].includes('하이파이브 2구장'), '그사이 고른 구장이 다시 뜬 지도에도');
  await close(s);
}
{
  const realTimeout = globalThis.setTimeout;
  let expire;
  globalThis.setTimeout = (f, ms, ...a) => (ms === 15_000 ? ((expire = f), 0) : realTimeout(f, ms, ...a));
  const s = await open({ sdk: 'hang' });
  expire = null; // 위치 확인용이 아닌 지도용만
  await s.press('지도로 보기');
  assert.ok(shows(s.r, '지도를 불러오고 있어요'));
  await act(async () => expire());
  await listWorks(s, '시간 초과');
  globalThis.setTimeout = realTimeout;
  await close(s);
}
// ── 위치 거부: 지도와 검색은 된다 ──
{
  const s = await open({ allowed: false, undecided: () => {} });
  await s.press('지도로 보기');
  assert.ok(shows(s.r, '위치를 허용하면') && s.page().pin('지난 구장') && !s.page().me());
  assert.ok(!texts(s.r).some((t) => /\dkm/.test(t)), '모르는 거리를 보임');
  button(s.r, '장소 미정으로 진행');
  await s.tap('지난 구장');
  assert.deepEqual(s.picks(), ['지난 구장']);
  assert.throws(() => button(s.r, '장소 미정으로 진행'), undefined, '초록 버튼은 하나');
  await close(s);
}
console.log('venue-map OK');
