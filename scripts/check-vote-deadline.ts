// 기본 투표 마감 점검: node scripts/check-vote-deadline.ts
import assert from 'node:assert/strict';
import { kstDate, kstFormat } from '../src/lib/kst.ts';
import { voteDeadline } from '../src/features/attendance/utils/voteDeadline.ts';

const now = kstDate('2026-12-24', '10:00').getTime();
const at = (day: string, days: number, kept?: string) => kstFormat(voteDeadline(kstDate(day, '20:00'), days, now, kept));

assert.equal(at('2026-12-26', 1), '2026-12-25 23:59');
assert.equal(at('2026-12-25', 1), '2026-12-24 23:59'); // 내일 경기: 오늘 밤까지
assert.equal(at('2026-12-24', 1), '2026-12-24 20:00', '당일 경기는 경기 시작까지');
assert.equal(at('2026-12-25', 2), '2026-12-25 20:00', '2일 전이 지났으면 경기 시작까지');
// 수정: 이미 닫힌 투표의 마감은 그대로
assert.equal(at('2026-12-24', 1, kstDate('2026-12-23', '23:59').toISOString()), '2026-12-23 23:59');
console.log('vote deadline ok');
