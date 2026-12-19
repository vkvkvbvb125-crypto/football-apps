// 대관비 → 1인당 금액·예약 링크 검증 점검: node scripts/check-booking-split.ts  (Node 22.6+ 타입 스트리핑)
import assert from 'node:assert/strict';
import { isHttpUrl, splitAmount } from '../src/features/settlement/utils/split.ts';

// 대관비 ÷ 참석 인원, 10원 단위 올림 + 차액
assert.deepEqual(splitAmount(120000, 12), { perPerson: 10000, surplus: 0 });
assert.deepEqual(splitAmount(100000, 12), { perPerson: 8340, surplus: 80 }); // 8333.3 → 8340, 8340*12-100000
assert.deepEqual(splitAmount(100001, 1), { perPerson: 100010, surplus: 9 });
assert.deepEqual(splitAmount(0, 5), { perPerson: 0, surplus: 0 });
// 참석 0명: 나누지 않는다
assert.deepEqual(splitAmount(120000, 0), { perPerson: 0, surplus: 0 });
// 차액은 언제나 0 이상, 인원 수 × 10원 미만
for (const [t, n] of [[99999, 7], [55555, 13], [1, 22]]) {
  const { perPerson, surplus } = splitAmount(t, n);
  assert.ok(surplus >= 0 && surplus < n * 10 && perPerson % 10 === 0);
}

assert.ok(isHttpUrl('https://www.iamground.kr/futsal/detail/123'));
assert.ok(isHttpUrl(' http://booking.example.com '));
for (const bad of ['javascript:alert(1)', 'intent://x', 'ftp://a.com', 'https://', 'https://localhost', 'www.a.com', 'https://a.com/x y', '']) {
  assert.equal(isHttpUrl(bad), false, bad);
}
console.log('check-booking-split OK');
