// 활동 지역 뽑기 점검: node scripts/check-region.ts
import assert from 'node:assert/strict';
import { regionOf, regionsFrom, teamRegion } from '../src/features/team/utils/region.ts';

assert.equal(regionOf('서울 송파구 올림픽로 25'), '서울 송파구');
assert.equal(regionOf('서울특별시 성동구'), '서울 성동구');
assert.equal(regionOf('경기 성남시 분당구 판교로 1'), '경기 성남시 분당구');
assert.equal(regionOf('경기도 하남시 미사대로 1'), '경기 하남시');
assert.equal(regionOf('강원특별자치도 양구군 양구읍'), '강원 양구군');
assert.equal(regionOf('세종특별자치시 한누리대로 1'), '세종');
for (const bad of [null, '', '잠실 풋살파크', '서울', '서울 어딘가']) assert.equal(regionOf(bad), null, String(bad));

const p = (address: string | null, latitude: number | null = 37, longitude: number | null = 127) => ({ address, latitude, longitude });
const found = [p('서울 성동구 왕십리로 1'), p('서울 성동구 고산자로 2', 1), p('경기 하남시 미사로 1'), p(null), p('부산 중구 1', null)];
assert.deepEqual(regionsFrom(found, '성동').map((r) => r.name), ['서울 성동구']);
assert.equal(regionsFrom(found)[0].latitude, 37, '같은 지역은 처음 것 하나');
assert.deepEqual(regionsFrom(found, '한강공원').map((r) => r.name), ['서울 성동구', '경기 하남시'], '이름이 맞는 곳이 없으면 찾은 곳의 지역 모두');
assert.deepEqual(regionsFrom(found, '서울특별시 성동구').map((r) => r.name), ['서울 성동구']);
assert.equal(teamRegion({ home_place_name: '잠실 풋살파크', home_address: '서울 송파구 올림픽로 25' }), '서울 송파구');
assert.equal(teamRegion({ home_place_name: '잠실 풋살파크', home_address: null }), '잠실 풋살파크');
console.log('check-region OK');
