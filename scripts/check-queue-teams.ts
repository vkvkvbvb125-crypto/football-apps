// 대기 순번·팀 분배 점검: node scripts/check-queue-teams.ts  (Node 22.6+ 타입 스트리핑)
import assert from 'node:assert/strict';
import { resolveCapacity } from '../src/features/attendance/utils/capacity.ts';
import { splitTeams } from '../src/features/assignment/utils/splitTeams.ts';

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
console.log('queue/teams ok');

// 코트 자리: 이름표(가로 48·세로 56)가 겹치지 않고 코트 안에 있다. 5명은 시안 좌표 그대로
{
  const { PITCH_MAX, pitchSlots } = await import('../src/features/assignment/utils/pitchSlots.ts');
  assert.deepEqual([...pitchSlots(5, 0, false), ...pitchSlots(5, 1, false)], [[50, 15], [25, 25], [75, 25], [37, 38], [63, 38], [37, 61], [63, 61], [25, 73], [75, 73], [50, 83]]);
  for (let a = 0; a <= PITCH_MAX; a++) for (let b = 0; b <= PITCH_MAX; b++) {
    const roomy = Math.max(a, b) > 5;
    const [w, h] = [288, roomy ? 464 : 368];
    const at = [...pitchSlots(a, 0, roomy), ...pitchSlots(b, 1, roomy)].map(([x, y]) => [(x / 100) * w, (y / 100) * h]);
    assert.equal(at.length, a + b);
    at.forEach(([x, y], i) => {
      assert.ok(x >= 24 && x <= w - 24 && y >= 28 && y <= h - 28, `${a}:${b} 밖으로`);
      at.slice(i + 1).forEach(([u, v]) => assert.ok(Math.abs(x - u) >= 48 || Math.abs(y - v) >= 36, `${a}:${b} 겹침 ${x},${y} ${u},${v}`));
    });
  }
  console.log('pitch slots ok');
}
