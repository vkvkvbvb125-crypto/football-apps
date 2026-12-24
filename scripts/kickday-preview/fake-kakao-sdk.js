// 점검용 가짜 카카오 지도 SDK — 진짜 지도가 아니다. 캡처에 쓰지 않는다. check-venue-map.mjs 와 motion.mjs 만 부른다.
// 앱이 쓰는 함수만 카카오 문서(apis.map.kakao.com/web/documentation)의 이름·인자대로 흉내 낸다. 불린 일은 fakeMap.calls 에 남는다.
(function () {
  var on = {}, calls = [];
  function fire(name) { (on[name] || []).forEach(function (f) { f(); }); }
  function later(name) { setTimeout(function () { fire(name); }, 0); }
  function LatLng(lat, lng) { this.lat = lat; this.lng = lng; }
  function Bounds() { this.p = []; }
  Bounds.prototype.extend = function (c) { this.p.push(c); };
  function Map(el, o) { this.el = el; this.c = o.center; this.l = o.level; this.overlays = []; window.fakeMap = this; this.calls = calls; later('tilesloaded'); }
  Map.prototype = {
    step: function () { return Math.pow(2, this.l - 1) * 2.7e-6; }, // 픽셀 하나의 위경도
    getLevel: function () { return this.l; },
    getCenter: function () { return this.c; },
    setLevel: function (l) { calls.push(['setLevel', l]); this.l = l; this.moved(); },
    setCenter: function (c) { calls.push(['setCenter', c.lat, c.lng]); this.c = c; this.moved(); },
    panTo: function (c) { calls.push(['panTo', c.lat, c.lng]); this.c = c; this.moved(); },
    setBounds: function (b) {
      var a = b.p.map(function (c) { return c.lat; }), o = b.p.map(function (c) { return c.lng; });
      var min = Math.min, max = Math.max, h = max.apply(0, a) - min.apply(0, a), w = max.apply(0, o) - min.apply(0, o);
      calls.push(['setBounds', b.p.length]);
      this.c = new LatLng(min.apply(0, a) + h / 2, min.apply(0, o) + w / 2);
      for (this.l = 1; this.l < 14 && (h / this.step() > this.el.clientHeight - 96 || w / this.step() > this.el.clientWidth - 104); this.l++);
      this.moved();
    },
    relayout: function () { calls.push(['relayout']); },
    getProjection: function () {
      var m = this;
      return { containerPointFromCoords: function (c) { return { x: m.el.clientWidth / 2 + (c.lng - m.c.lng) / m.step(), y: m.el.clientHeight / 2 - (c.lat - m.c.lat) / m.step() }; } };
    },
    moved: function () { this.overlays.forEach(function (o) { o.place(); }); later('idle'); later('tilesloaded'); }
  };
  function CustomOverlay(o) { this.o = o; this.setMap(o.map); }
  CustomOverlay.prototype.setMap = function (map) {
    if (this.box) this.box.remove();
    if (this.map) this.map.overlays.splice(this.map.overlays.indexOf(this), 1);
    this.map = map;
    if (!map) return;
    this.box = document.createElement('div');
    this.box.appendChild(this.o.content);
    map.el.appendChild(this.box);
    map.overlays.push(this);
    this.place();
  };
  CustomOverlay.prototype.place = function () {
    var p = this.map.getProjection().containerPointFromCoords(this.o.position);
    this.box.style.cssText = 'position:absolute;left:' + p.x + 'px;top:' + p.y + 'px;z-index:' + this.o.zIndex + ';transform:translate(-50%,' + -100 * this.o.yAnchor + '%)';
  };
  window.kakao = { maps: { load: function (f) { setTimeout(f, 0); }, LatLng: LatLng, LatLngBounds: Bounds, Map: Map, CustomOverlay: CustomOverlay, event: { addListener: function (_m, name, f) { (on[name] = on[name] || []).push(f); } } } };
  window.fakeFire = fire;
})();
