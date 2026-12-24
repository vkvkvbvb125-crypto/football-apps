// 코트 위 자리 (가로 %, 세로 %) — 5명은 시안 pitch() 좌표 그대로, 나머지는 같은 모양으로 골문부터 줄을 세운다.
// 점검: node scripts/check-queue-teams.ts
/** 한 팀이 코트에 설 수 있는 최대 인원. 넘으면 이름표가 겹쳐 목록으로 보여 준다 */
export const PITCH_MAX = 8;
const ROWS: Record<number, number[]> = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [1, 2, 1], 5: [1, 2, 2], 6: [1, 3, 2], 7: [1, 3, 3], 8: [1, 4, 3] };
/** 골문 줄·가운데 줄·중앙선 쪽 줄의 가로 자리 */
const X = [{ 1: [50] }, { 1: [50], 2: [25, 75], 3: [22, 50, 78], 4: [16, 39, 61, 84] }, { 1: [50], 2: [37, 63], 3: [24, 50, 76] }] as Record<number, number[]>[];

/** 골키퍼를 골대 앞 자리로 — pitchSlots 의 골문 자리는 위(0)에서는 맨 앞, 아래(1)에서는 맨 뒤다. 골키퍼가 여럿이면 한 명만 */
export function keeperToGoal(ids: string[], isKeeper: (id: string) => boolean, half: 0 | 1): string[] {
  const keeper = ids.find(isKeeper);
  if (!keeper) return ids;
  const rest = ids.filter((id) => id !== keeper);
  return half ? [...rest, keeper] : [keeper, ...rest];
}

/** half 0 = 위(A팀), 1 = 아래(B팀 — 중앙선 쪽 선수부터). roomy = 어느 한 팀이 6명 이상이라 코트를 늘린 상태 */
export function pitchSlots(count: number, half: 0 | 1, roomy: boolean): [number, number][] {
  const ys = roomy ? [14, 27, 40] : [15, 25, 38];
  const low = roomy ? [86, 73, 60] : [83, 73, 61];
  const rows = (ROWS[count] ?? []).map((n, r) => X[r][n].map((x): [number, number] => [x, half ? low[r] : ys[r]]));
  return (half ? rows.reverse() : rows).flat();
}
