// 대기자 승격 대상 점검: node scripts/check-promotion.ts  (Node 22.6+ 타입 스트리핑)
import assert from 'node:assert/strict';
import { promotedByVoteChange } from '../src/features/attendance/utils/capacity.ts';

const at = (i: number) => `2026-12-01T10:0${i}:00Z`;
// 정원 2: a,b 확정 / c,d 대기
const votes = ['a', 'b', 'c', 'd'].map((id, i) => ({ team_member_id: id, status: 'attend' as const, updated_at: at(i) }));
assert.deepEqual(promotedByVoteChange(votes, 2, 'a', 'absent'), ['c']);        // 확정자 취소 → 대기 1번 승격
assert.deepEqual(promotedByVoteChange(votes, 2, 'b', 'undecided'), ['c']);
assert.deepEqual(promotedByVoteChange(votes, 2, 'c', 'absent'), []);           // 대기자 취소 → 승격 없음
assert.deepEqual(promotedByVoteChange(votes.slice(0, 2), 2, 'a', 'absent'), []); // 대기자 없음
const absent = [...votes.slice(0, 2), { team_member_id: 'e', status: 'absent' as const, updated_at: at(5) }];
assert.deepEqual(promotedByVoteChange(absent, 2, 'e', 'attend'), []);          // 참석으로 바꾸면 승격 없음
console.log('check-promotion OK');
