// 구장 찾기 점검: node scripts/check-venue-finder.mjs   (Node 22.15+/24, 타입 스트리핑)
// 거리 계산·거리순 정렬·실내 판별, 그리고 날씨 요청 묶기(지역·경기 시각당 1회, 진행 중 중복 없음, 예보 범위 밖 요청 없음).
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

const { distanceKm, formatKm, sortByDistance, isIndoorPlace, weatherRegion, isForecastRange } = await import('../src/features/attendance/utils/venueFinder.ts');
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

console.log('venue-finder OK');
