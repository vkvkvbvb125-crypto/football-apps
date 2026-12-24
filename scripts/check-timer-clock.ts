// 쿼터 타이머 계산 점검: node scripts/check-timer-clock.ts  — 시각을 넣어 주는 순수 함수만 본다. 타이머·소리는 켜지 않는다.
import assert from 'node:assert/strict';
import { addMinute, clockFor, formatClock, freshClock, isFresh, leftOf, parseClock, pauseClock, startClock } from '../src/features/timer/clock.ts';

const T = 1_000_000;
const c = freshClock(1, 10);
assert.deepEqual([leftOf(c, T), isFresh(c)], [600, true]);
const run = startClock(c, T);
assert.deepEqual([leftOf(run, T), leftOf(run, T + 500), leftOf(run, T + 1000), leftOf(run, T + 156_000), leftOf(run, T + 9e9)], [600, 600, 599, 444, 0], '끝나는 시각에서 계산한다');
assert.equal(startClock(run, T + 5000), run, '두 번 눌러도 다시 시작하지 않는다');
const held = pauseClock(run, T + 156_000);
assert.deepEqual(held, { quarter: 1, minutes: 10, left: 444, endAt: null });
assert.equal(leftOf(held, T + 9e9), 444, '멈춘 동안 줄지 않는다');
assert.equal(leftOf(startClock(held, T + 9e9), T + 9e9 + 4000), 440);
assert.deepEqual([leftOf(addMinute(held), T), leftOf(addMinute(run), T + 1000)], [504, 659], '1분 추가는 멈췄을 때도 갈 때도');
const over = pauseClock(run, T + 9e9);
assert.equal(startClock(over, T), over, '0초에서는 시작하지 않는다');
assert.equal(isFresh(held), false);
// 쿼터가 넘어가면 새 쿼터, 길이는 이어받는다. 같은 쿼터면 보관한 값 그대로
assert.equal(clockFor(held, 1, 10), held);
assert.deepEqual(clockFor({ ...run, minutes: 7 }, 2, 10), freshClock(2, 7), '이전 쿼터에서 가던 타이머가 다음 쿼터로 넘어가지 않는다');
assert.deepEqual(clockFor(null, 3, 12), freshClock(3, 12));
// 기기에서 읽기
assert.deepEqual(parseClock(JSON.stringify(run)), run);
for (const bad of [null, '', '{', '[]', '"x"', '{"quarter":1}', JSON.stringify({ ...run, left: null }), JSON.stringify({ ...run, endAt: 'x' }), JSON.stringify({ ...run, left: -1 })]) assert.equal(parseClock(bad), null, String(bad));
assert.deepEqual([444, 0, 600, 3725, -3].map(formatClock), ['07:24', '00:00', '10:00', '1:02:05', '00:00']);
console.log('check-timer-clock OK');
