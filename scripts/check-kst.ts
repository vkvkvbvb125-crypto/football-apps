// KST 변환 자체 점검: node scripts/check-kst.ts  (Node 22.6+ 타입 스트리핑)
// 기기 시간대와 무관해야 하므로 TZ를 바꿔서도 돌려볼 것: TZ=America/New_York node scripts/check-kst.ts
import assert from 'node:assert/strict';
import { dayKey, kstDate, kstFormat } from '../src/lib/kst.ts';

// 달력에서 고른 로컬 자정 → 그 날짜 그대로 (toISOString은 KST에서 전날이 됐음)
assert.equal(dayKey(new Date(2026, 11, 18)), '2026-12-18');
// KST 20:00 = UTC 11:00
assert.equal(kstDate('2026-12-18', '20:00').toISOString(), '2026-12-18T11:00:00.000Z');
// KST 08:00 = 전날 UTC 23:00 (날짜 경계)
assert.equal(kstDate('2026-12-18', '08:00').toISOString(), '2026-12-17T23:00:00.000Z');
// 왕복
assert.equal(kstFormat(new Date('2026-12-17T23:00:00Z')), '2026-12-18 08:00');
assert.equal(kstFormat(kstDate('2027-01-01', '00:30')), '2027-01-01 00:30');
console.log('kst ok');
