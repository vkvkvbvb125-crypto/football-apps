// 대기 순번·팀 분배 점검: node scripts/check-queue-teams.ts  (Node 22.6+ 타입 스트리핑)
import assert from 'node:assert/strict';
import { resolveCapacity } from '../src/features/attendance/utils/capacity.ts';
import { splitTeams } from '../src/features/assignment/utils/splitTeams.ts';
import { pickTimerMatch } from '../src/features/assignment/utils/timerMatch.ts';

const t = (min: number) => new Date(Date.UTC(2026, 11, 18, 10, min)).toISOString();

// 정원 2: 먼저 참석한 둘이 확정, 셋째는 대기 1번
const votes = [
  { team_member_id: 'c', status: 'attend' as const, updated_at: t(3) },
  { team_member_id: 'a', status: 'attend' as const, updated_at: t(1) },
  { team_member_id: 'b', status: 'attend' as const, updated_at: t(2) },
];
let cap = resolveCapacity(votes, 2, 5, 'c');
assert.deepEqual(cap.confirmed, ['a', 'b']);
assert.deepEqual(cap.waitlist, ['c']);
assert.equal(cap.myWaitPosition, 1);

// 같은 시각이면 배열 순서와 무관하게 id 순 (기기마다 같은 순번)
const tie = [
  { team_member_id: 'y', status: 'attend' as const, updated_at: t(1) },
  { team_member_id: 'x', status: 'attend' as const, updated_at: t(1) },
];
assert.deepEqual(resolveCapacity(tie, 1, 2).confirmed, ['x']);
assert.deepEqual(resolveCapacity([...tie].reverse(), 1, 2).confirmed, ['x']);

// 팀 분배: 버킷이 바뀌어도 번호를 이어 가서 인원 차가 1 이하
const teams = splitTeams({ 상: ['1', '2', '3'], 중: ['4', '5', '6'], 하: ['7'], 미지정: [] }, ['A', 'B']);
const count = (l: string) => teams.filter((x) => x.groupLabel === l).length;
assert.equal(count('A'), 4);
assert.equal(count('B'), 3);
const three = splitTeams({ 상: ['1'], 중: ['2'], 하: ['3'], 미지정: ['4', '5'] }, ['A', 'B', 'C']);
assert.deepEqual(['A', 'B', 'C'].map((l) => three.filter((x) => x.groupLabel === l).length), [2, 2, 1]);
// 타이머 기준 경기: 경기 시작 1시간 뒤(다음 경기와의 중간을 넘겨도) 진행 중인 경기 유지
{
  const h = 3600_000, t0 = Date.UTC(2026, 11, 19, 11);
  const ms = [{ id: 'next', match_date: new Date(t0 + 2 * h).toISOString() }, { id: 'now', match_date: new Date(t0).toISOString() }];
  assert.equal(pickTimerMatch(ms, t0 + 1.5 * h)?.id, 'now');
  assert.equal(pickTimerMatch(ms, t0 + 3.5 * h)?.id, 'next');
  assert.equal(pickTimerMatch(ms, t0 + 9 * h)?.id, 'next'); // 다 지나면 마지막 경기
  assert.equal(pickTimerMatch([], t0), null);
}
console.log('queue/teams ok');
