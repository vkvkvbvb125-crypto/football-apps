// src/features/assignment/utils/splitTeams.ts — 팀 분배 순수 함수 (scripts/check-queue-teams.ts 로 점검)
export const SKILL_BUCKET_ORDER = ['상', '중', '하', '미지정'] as const;

export function shuffle<T>(arr: T[]): T[] {
  // Fisher–Yates (sort(() => Math.random() - 0.5)는 고르게 섞이지 않는다)
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 실력 버킷(상→중→하→미지정) 순서로 이어서 돌아가며 배정한다.
 * 버킷마다 A팀부터 다시 시작하면 A팀만 계속 한 명씩 많아진다 → 번호를 이어 붙여 인원 차를 1 이하로.
 */
export function splitTeams(
  buckets: Record<(typeof SKILL_BUCKET_ORDER)[number], string[]>,
  labels: string[]
): { teamMemberId: string; groupLabel: string }[] {
  const out: { teamMemberId: string; groupLabel: string }[] = [];
  let i = 0;
  SKILL_BUCKET_ORDER.forEach((key) => {
    buckets[key].forEach((teamMemberId) => {
      out.push({ teamMemberId, groupLabel: labels[i % labels.length] });
      i++;
    });
  });
  return out;
}
