// 카카오 지도 화면(HTML) — 앱은 WebView, 웹 미리보기는 iframe 에 똑같이 띄운다. 점검: node scripts/check-venue-map.mjs
// 구장 이름·좌표는 HTML 에 끼워 넣지 않는다. 화면이 뜬 뒤 postMessage(JSON)로만 넘기고, 페이지는 textContent·속성으로만 쓴다.
//   앱 → 지도: MapState(전체 상태) · { type: 'zoom', by } · { type: 'me' }
//   지도 → 앱: MapMessage
import type { Coords } from './venueFinder';

/** 카카오 콘솔 [JavaScript SDK 도메인]에 등록할 주소 — WebView 문서가 이 주소에서 온 것으로 보인다 */
export const MAP_BASE_URL = 'https://kickday.app';

export interface MapPin extends Coords {
  id: string;
  name: string;
}
export interface MapState {
  type: 'state';
  pins: MapPin[];
  /** 고른 구장이 없을 때 화면에 다 들어오게 맞출 좌표 */
  fit: Coords[];
  me: Coords | null;
  selected: string | null;
}
export type MapMessage = { type: 'map' | 'ready' | 'failed' } | { type: 'select'; id: string | null };

/** 지도에서 온 메시지 — 모르는 형식이거나 지금 지도에 없는 구장이면 null */
export function parseMapMessage(raw: unknown, ids: ReadonlySet<string>): MapMessage | null {
  if (typeof raw !== 'string') return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const { type, id } = m as { type?: unknown; id?: unknown };
  if (type === 'map' || type === 'ready' || type === 'failed') return { type };
  if (type === 'select' && (id === null || (typeof id === 'string' && ids.has(id)))) return { type, id };
  return null;
}

// Hermes 는 함수를 글자로 되돌리지 못해 페이지 코드는 글자 그대로 둔다.
const SCRIPT = `
(function () {
  var GAP = 44; // 핀 하나의 터치 크기 — 이보다 가까운 핀은 숫자 하나로 묶는다
  var el = document.getElementById('map');
  var map = null, next = null, state = null, overlays = [], drawn = '', painted = false, told = false, fromPin = null, view = null;

  function post(m) {
    var s = JSON.stringify(m);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  function at(c) { return new kakao.maps.LatLng(c.latitude, c.longitude); }
  function pin(id) { return state.pins.filter(function (p) { return p.id === id; })[0]; }

  // 지도 밖으로 나가지 않는다 (로고·저작권 링크 포함)
  window.open = function () { return null; };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a');
    if (a) e.preventDefault();
  }, true);

  function fit(points) {
    if (!points.length) return;
    if (points.length === 1) { map.setLevel(4); map.setCenter(at(points[0])); return; }
    var b = new kakao.maps.LatLngBounds();
    points.forEach(function (p) { b.extend(at(p)); });
    map.setBounds(b, 56, 64, 40, 40); // 위는 핀 높이, 오른쪽은 확대 버튼 자리
    if (map.getLevel() < 3) map.setLevel(3);
  }

  // 겹치는 핀 묶기. 고른 핀이 먼저라 늘 자기 자리에 보인다
  function groups() {
    var proj = map.getProjection(), heads = [];
    state.pins.slice().sort(function (a, b) { return (b.id === state.selected) - (a.id === state.selected); }).forEach(function (p) {
      var xy = proj.containerPointFromCoords(at(p));
      var near = heads.filter(function (h) { return Math.abs(h.x - xy.x) < GAP && Math.abs(h.y - xy.y) < GAP; })[0];
      if (near) near.pins.push(p); else heads.push({ x: xy.x, y: xy.y, pins: [p] });
    });
    return heads.map(function (h) { return h.pins; });
  }

  function choose(id) { fromPin = id; post({ type: 'select', id: id }); }
  function tap(g) {
    if (g.length === 1) return choose(g[0].id);
    var apart = g.some(function (p) { return Math.abs(p.latitude - g[0].latitude) > 1e-5 || Math.abs(p.longitude - g[0].longitude) > 1e-5; });
    var level = map.getLevel();
    if (apart && level > 1) { // 넓혀서 떼어 놓는다
      var b = new kakao.maps.LatLngBounds();
      g.forEach(function (p) { b.extend(at(p)); });
      map.setBounds(b, 56, 64, 40, 40);
      if (map.getLevel() >= level) map.setLevel(level - 1, { anchor: at(g[0]) });
      return;
    }
    // 같은 자리(한 건물의 여러 구장)는 누를 때마다 다음 구장
    var i = g.map(function (p) { return p.id; }).indexOf(state.selected);
    choose(g[(i + 1) % g.length].id);
  }

  function overlay(node, c, y, z) {
    overlays.push(new kakao.maps.CustomOverlay({ map: map, position: at(c), content: node, yAnchor: y, zIndex: z, clickable: true }));
  }
  function draw() {
    if (!map || !state || !el.clientWidth) return;
    var gs = groups();
    var key = JSON.stringify([gs, state.me, state.selected]);
    if (key === drawn) return; // 바뀐 것이 없으면 다시 그리지 않는다
    drawn = key;
    overlays.forEach(function (o) { o.setMap(null); });
    overlays = [];
    if (state.me) {
      var me = document.createElement('div');
      me.className = 'me';
      me.setAttribute('role', 'img');
      me.setAttribute('aria-label', '내 위치');
      overlay(me, state.me, 0.5, 1);
    }
    gs.forEach(function (g) {
      var on = g[0].id === state.selected;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = on ? 'pin on' : 'pin';
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', (g.length > 1 ? '구장 ' + g.length + '곳: ' : '') + g.map(function (p) { return p.name; }).join(', '));
      var head = document.createElement('span');
      var n = document.createElement('b');
      n.textContent = g.length > 1 ? String(g.length) : '';
      if (g.length === 1) n.className = 'dot';
      head.appendChild(n);
      b.appendChild(head);
      b.addEventListener('click', function () { tap(g); });
      overlay(b, g[0], 1, on ? 3 : 2);
    });
  }

  function apply() {
    if (!map || !next || !el.clientWidth) return; // 숨어 있는 동안에는 크기가 0 이라 맞출 수 없다 — 다시 보일 때 한다
    var prev = state, s = next;
    next = null;
    state = s;
    var moved = !prev || JSON.stringify(prev.fit) !== JSON.stringify(s.fit);
    var target = s.selected && pin(s.selected);
    if (target) {
      if (!prev || prev.selected !== s.selected) {
        if (fromPin !== s.selected && map.getLevel() > 4) map.setLevel(4, { anchor: at(target) });
        if (prev) map.panTo(at(target)); else map.setCenter(at(target));
      }
    } else if (moved) fit(s.fit);
    fromPin = null;
    draw();
    ready();
  }
  function ready() {
    if (told || !painted || !state) return;
    told = true;
    post({ type: 'ready' });
  }
  function paint() { painted = true; ready(); }

  function command(e) {
    if (window.parent !== window && e.source !== window.parent) return;
    var m;
    try { m = JSON.parse(e.data); } catch (_) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.type === 'state') { next = m; apply(); }
    else if (!map || !state) return;
    else if (m.type === 'zoom') map.setLevel(Math.min(14, Math.max(1, map.getLevel() + (m.by < 0 ? -1 : 1))), { animate: true });
    else if (m.type === 'me' && state.me) { if (map.getLevel() > 5) map.setLevel(5, { anchor: at(state.me) }); map.panTo(at(state.me)); }
  }
  window.addEventListener('message', command); // iOS·iframe
  document.addEventListener('message', command); // Android

  // 목록 보기로 숨었다 돌아오거나 키보드로 크기가 바뀌면 보던 자리로
  window.addEventListener('resize', function () {
    if (!map || !el.clientWidth) return;
    var c = view;
    map.relayout();
    if (c) map.setCenter(c);
    apply();
    draw();
  });

  function start() {
    map = new kakao.maps.Map(el, { center: new kakao.maps.LatLng(37.5665, 126.978), level: 8 }); // 맞출 곳이 없을 때만 보이는 서울 시청
    kakao.maps.event.addListener(map, 'idle', function () { if (el.clientWidth) view = map.getCenter(); draw(); });
    kakao.maps.event.addListener(map, 'click', function () { if (state && state.selected) post({ type: 'select', id: null }); });
    // 지도 그림이 실제로 왔을 때만 준비된 것으로 본다 — 끊긴 채 빈 바탕을 보이지 않게
    kakao.maps.event.addListener(map, 'tilesloaded', paint);
    post({ type: 'map' });
    apply();
  }
  var sdk = document.createElement('script');
  sdk.onerror = function () { post({ type: 'failed' }); }; // 끊김, 틀린 키·등록하지 않은 도메인(401)
  sdk.onload = function () {
    if (window.kakao && kakao.maps && kakao.maps.load) kakao.maps.load(start); else post({ type: 'failed' });
  };
  sdk.src = document.body.getAttribute('data-sdk');
  document.head.appendChild(sdk);
})();
`;

/** 지도 페이지. 바뀌는 값은 빌드에 든 JavaScript 키와 색 토큰뿐이다 */
export function mapPage(key: string, c: { bg: string; accent: string; onAccent: string; text: string }): string {
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="referrer" content="origin">
<style>
html,body,#map{margin:0;width:100%;height:100%;overflow:hidden;background:${c.bg}}
.pin{display:flex;align-items:flex-start;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:0;background:none;-webkit-tap-highlight-color:transparent;cursor:pointer}
.pin span{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:32px;height:32px;margin-top:5px;border:2px solid ${c.accent};border-radius:50% 50% 0 50%;background:${c.bg};color:${c.accent};transform:rotate(45deg)}
.pin b{font:700 13px/16px sans-serif;transform:rotate(-45deg)}
.pin .dot{width:8px;height:8px;border-radius:50%;background:${c.accent}}
.pin.on span{border-color:${c.bg};background:${c.accent};color:${c.onAccent}}
.pin.on .dot{background:${c.onAccent}}
.pin:focus-visible{outline:2px solid ${c.bg}}
.me{box-sizing:border-box;width:24px;height:24px;border:6px solid ${c.bg};border-radius:50%;background:${c.text};pointer-events:none}
</style></head>
<body data-sdk="https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&amp;autoload=false"><div id="map"></div>
<script>${SCRIPT}</script></body></html>`;
}
