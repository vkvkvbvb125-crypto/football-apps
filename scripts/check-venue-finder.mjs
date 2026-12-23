// 구장 찾기 점검: node scripts/check-venue-finder.mjs   (Node 22.15+/24, 타입 스트리핑)
// 거리 계산·거리순 정렬(좌표 없는 구장은 거리 숨김·뒤로)·실내 판별, 그리고 날씨 요청 묶기(지역·경기 시각당 1회, 진행 중 중복 없음, 예보 범위 밖 요청 없음).
// supabase 는 호출 횟수만 세는 가짜로 바꾼다 (네트워크 미접속).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const invokes = [];
globalThis.__fakeSupabase = {
  functions: {
    invoke: (name, { body }) => {
      invokes.push({ name, body });
      return new Promise((r) => setTimeout(() => r({ data: { available: true, range: 'short', sky: '1', precipitationType: '0', temperature: '5', precipitationChance: '10' }, error: null }), 10));
    },
  },
};
registerHooks({
  resolve(spec, ctx, next) {
    if (/\/lib\/supabase$/.test(spec)) return { url: 'data:text/javascript,export const supabase = globalThis.__fakeSupabase;', shortCircuit: true };
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) return next(spec + '.ts', ctx);
    return next(spec, ctx);
  },
});

const { validCoords, distanceKm, formatKm, distanceLabel, sortByDistance, isIndoorPlace, weatherRegion, isForecastRange, weatherKey, resolveLocation, fitToBox } = await import('../src/features/attendance/utils/venueFinder.ts');
const { fetchRegionWeather } = await import('../src/features/attendance/services/weatherService.ts');

// ── 거리 ──
const cityHall = { latitude: 37.5663, longitude: 126.9779 }; // 서울시청
const gangnam = { latitude: 37.4979, longitude: 127.0276 }; // 강남역
const d = distanceKm(cityHall, gangnam);
assert.ok(d > 8.5 && d < 9.0, `시청-강남역 약 8.8km 여야 함: ${d}`);
assert.equal(distanceKm(cityHall, cityHall), 0);
assert.equal(formatKm(0.84), '0.8km');
assert.equal(formatKm(8.79), '8.8km');
assert.equal(formatKm(12.4), '12km');

// ── 거리순 정렬 ──
const places = [
  { id: 'far', ...gangnam },
  { id: 'near', latitude: 37.567, longitude: 126.978 },
  { id: 'mid', latitude: 37.55, longitude: 126.99 },
];
const sorted = sortByDistance(places, cityHall);
assert.deepEqual(sorted.map((p) => p.id), ['near', 'mid', 'far']);
assert.ok(sorted.every((p, i) => i === 0 || p.distanceKm >= sorted[i - 1].distanceKm));
const noLoc = sortByDistance(places, null);
assert.deepEqual(noLoc.map((p) => p.id), ['far', 'near', 'mid'], '위치 없으면 원래 순서');
assert.ok(noLoc.every((p) => p.distanceKm === null));
assert.deepEqual(places.map((p) => p.id), ['far', 'near', 'mid'], '원본 배열은 건드리지 않음');

// ── 좌표 없는 구장: 거리 계산·표시 안 함, 정렬은 유효 구장 전부 뒤(무효끼리는 원래 순서) ──
const BAD = { zero: { latitude: 0, longitude: 0 }, missing: {}, nulls: { latitude: null, longitude: null }, nan: { latitude: NaN, longitude: 127 }, inf: { latitude: 37.5, longitude: Infinity }, str: { latitude: '37.5', longitude: '127' } };
for (const [name, c] of Object.entries(BAD)) {
  assert.equal(validCoords(c), null, `무효 좌표: ${name}`);
  assert.equal(distanceKm(cityHall, c), null, `무효 좌표는 거리 계산 안 함: ${name}`);
  assert.equal(distanceKm(c, cityHall), null, `내 위치가 무효여도 거리 없음: ${name}`);
}
assert.equal(validCoords(null), null);
assert.equal(validCoords(undefined), null);
assert.deepEqual(validCoords({ latitude: 0, longitude: 127 }), { latitude: 0, longitude: 127 }, '한쪽만 0 이면 유효');
assert.deepEqual(validCoords(cityHall), cityHall);
for (const km of [null, undefined, NaN, Infinity]) assert.equal(distanceLabel(km), null, `거리 숨김: ${km}`);
assert.equal(distanceLabel(0.84), '0.8km');
const mixed = [
  { id: 'zero', ...BAD.zero },
  { id: 'far', ...gangnam },
  { id: 'missing' },
  { id: 'near', latitude: 37.567, longitude: 126.978 },
  { id: 'nan', ...BAD.nan },
  { id: 'nulls', ...BAD.nulls },
];
const mixedSorted = sortByDistance(mixed, cityHall);
assert.deepEqual(mixedSorted.map((p) => p.id), ['near', 'far', 'zero', 'missing', 'nan', 'nulls'], '무효 좌표 구장은 뒤로, 무효끼리는 원래 순서');
const labels = Object.fromEntries(mixedSorted.map((p) => [p.id, distanceLabel(p.distanceKm)]));
assert.deepEqual(labels, { near: '0.1km', far: '8.8km', zero: null, missing: null, nan: null, nulls: null }, '0m·NaN km·수천 km 대신 거리 숨김');
assert.ok(mixedSorted.every((p) => p.distanceKm === null || (Number.isFinite(p.distanceKm) && p.distanceKm < 100)));
// 내 위치가 (0,0)·NaN 이면 위치 없음과 같게: 원래 순서, 거리 없음
for (const from of [BAD.zero, BAD.nan]) {
  const r = sortByDistance(mixed, from);
  assert.deepEqual(r.map((p) => p.id), mixed.map((p) => p.id));
  assert.ok(r.every((p) => p.distanceKm === null));
}

// ── 실내 판별 ──
assert.equal(isIndoorPlace({ name: '마포 실내풋살장', category: '풋살장' }), true);
assert.equal(isIndoorPlace({ name: '구민체육센터', category: '체육관' }), true);
assert.equal(isIndoorPlace({ name: '한강 풋살파크', category: '풋살장' }), false);

// ── 날씨 지역 묶기 ──
assert.deepEqual(weatherRegion({ latitude: 37.5663, longitude: 126.9779 }), { latitude: 37.55, longitude: 127 });
const soon = new Date(Date.now() + 2 * 86_400_000).toISOString();
assert.equal(isForecastRange(soon), true);
assert.equal(isForecastRange(new Date(Date.now() + 11 * 86_400_000).toISOString()), false);

// 같은 지역(근처 좌표 여러 개)·같은 경기 시각 → 동시에 여러 번 불러도 요청 1회
const nearby = [cityHall, { latitude: 37.567, longitude: 126.979 }, { latitude: 37.56, longitude: 126.99 }];
const all = await Promise.all([...nearby, ...nearby].map((c) => fetchRegionWeather(c, soon)));
assert.equal(invokes.length, 1, `같은 지역은 1회만 요청: ${invokes.length}`);
assert.ok(all.every((w) => w.available));
assert.deepEqual([invokes[0].body.latitude, invokes[0].body.longitude], [37.55, 127], '반올림된 지역 좌표로 요청');
// 끝난 뒤 다시 불러도 캐시 → 추가 요청 없음
await fetchRegionWeather(cityHall, soon);
assert.equal(invokes.length, 1);
// 다른 지역은 따로 1회
await Promise.all([fetchRegionWeather(gangnam, soon), fetchRegionWeather(gangnam, soon)]);
assert.equal(invokes.length, 2);
// 예보 범위 밖 날짜는 요청하지 않음
const far = await fetchRegionWeather({ latitude: 35.1, longitude: 129.0 }, new Date(Date.now() + 20 * 86_400_000).toISOString());
assert.equal(far.available, false);
assert.equal(invokes.length, 2);

// ── 구장별 날씨 매칭 키 (내 위치 날씨를 구장에 붙이지 않음, 늦은 응답은 자기 지역 키에만) ──
const busan = { latitude: 35.1796, longitude: 129.0756 };
assert.equal(weatherKey(busan, soon), `35.2|129.1|${soon}`);
assert.notEqual(weatherKey(busan, soon), weatherKey(cityHall, soon), '다른 지역은 다른 키');
assert.equal(weatherKey(cityHall, soon), weatherKey({ latitude: 37.567, longitude: 126.979 }, soon), '같은 지역은 같은 키');
assert.notEqual(weatherKey(cityHall, soon), weatherKey(cityHall, 'other-iso'), '경기 시각이 다르면 다른 키');
for (const bad of [null, undefined, {}, { latitude: NaN, longitude: 127 }, { latitude: 0, longitude: 0 }]) {
  assert.equal(weatherKey(bad, soon), null, `좌표 없으면 날씨 없음: ${JSON.stringify(bad)}`);
}
// 서울(내 위치)에서 부산을 검색: 서울 응답이 늦게 와도 부산 구장 키로는 조회되지 않는다
const byKey = {};
byKey[weatherKey(busan, soon)] = 'busan-weather';
byKey[weatherKey(cityHall, soon)] = 'seoul-weather'; // 이전 검색의 늦은 응답
assert.equal(byKey[weatherKey(busan, soon)], 'busan-weather');

// ── 위치 확인: 권한 거부 vs GPS 일시 실패 ──
const fakeLoc = (o) => {
  const calls = { request: 0, gps: 0 };
  return {
    calls,
    getForegroundPermissionsAsync: async () => o.perm,
    requestForegroundPermissionsAsync: async () => (calls.request++, o.afterRequest ?? o.perm),
    hasServicesEnabledAsync: async () => o.services ?? true,
    getCurrentPositionAsync: () => (calls.gps++, o.gps ?? Promise.resolve({ coords: cityHall })),
  };
};
const G = { granted: true, canAskAgain: true };
let api = fakeLoc({ perm: G });
assert.deepEqual(await resolveLocation(api, { ask: true }), { kind: 'ok', coords: cityHall });
// 다시 물을 수 있으면 ask 일 때만 요청 창
api = fakeLoc({ perm: { granted: false, canAskAgain: true }, afterRequest: G });
assert.equal((await resolveLocation(api, { ask: false })).kind, 'denied');
assert.equal(api.calls.request, 0, '설정 복귀 재확인(ask=false)에서는 요청 창을 띄우지 않음');
assert.equal((await resolveLocation(api, { ask: true })).kind, 'ok');
// 다시 묻지 않음 → 설정 열기 안내
api = fakeLoc({ perm: { granted: false, canAskAgain: false } });
assert.deepEqual(await resolveLocation(api, { ask: true }), { kind: 'denied', canAskAgain: false });
assert.equal(api.calls.request, 0);
// 위치 서비스 꺼짐 / GPS 오류 / 타임아웃 → unavailable(재시도), denied 아님
assert.deepEqual(await resolveLocation(fakeLoc({ perm: G, services: false }), { ask: true }), { kind: 'unavailable', servicesOff: true });
assert.deepEqual(await resolveLocation(fakeLoc({ perm: G, gps: Promise.reject(new Error('x')) }), { ask: true }), { kind: 'unavailable', servicesOff: false });
assert.deepEqual(await resolveLocation(fakeLoc({ perm: G, gps: new Promise(() => {}) }), { ask: true, timeoutMs: 20 }), { kind: 'unavailable', servicesOff: false });
// 권한 확인 자체 실패도 일시 실패로
assert.equal((await resolveLocation({ ...fakeLoc({ perm: G }), getForegroundPermissionsAsync: async () => { throw new Error('x'); } }, { ask: true })).kind, 'unavailable');
// 이전 좌표가 있어도 권한은 매번 다시 확인: 회수됐으면 denied, 유지면 GPS 재호출 없이 그 좌표
api = fakeLoc({ perm: { granted: false, canAskAgain: false } });
assert.equal((await resolveLocation(api, { ask: true, cached: gangnam })).kind, 'denied');
api = fakeLoc({ perm: G });
assert.deepEqual(await resolveLocation(api, { ask: true, cached: gangnam }), { kind: 'ok', coords: gangnam });
assert.equal(api.calls.gps, 0);

// ── 지도 좌표 변환: 모든 점이 여백 안, 북쪽이 위·동쪽이 오른쪽, 무효 좌표는 null ──
{
  const pts = [cityHall, gangnam, { latitude: 37.5445, longitude: 127.0557 }, { latitude: 0, longitude: 0 }];
  const proj = fitToBox(pts, 390, 600, 40);
  for (const p of pts.slice(0, 3)) {
    const { x, y } = proj(p);
    assert.ok(x >= 40 - 1e-6 && x <= 350 + 1e-6 && y >= 40 - 1e-6 && y <= 560 + 1e-6, `상자 밖: ${x},${y}`);
  }
  assert.ok(proj(cityHall).y < proj(gangnam).y, '북쪽(시청)이 위');
  assert.ok(proj(cityHall).x < proj(gangnam).x, '동쪽(강남)이 오른쪽');
  assert.equal(proj({ latitude: 0, longitude: 0 }), null);
  assert.deepEqual(fitToBox([cityHall], 100, 100, 10)(cityHall), { x: 50, y: 50 });
  assert.equal(fitToBox([], 100, 100, 10)(cityHall), null);
}

console.log('venue-finder OK');
