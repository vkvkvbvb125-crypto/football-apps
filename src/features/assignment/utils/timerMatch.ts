// 경기운영 타이머가 기준으로 삼을 경기 (scripts/check-queue-teams.ts 로 점검)
const MATCH_GRACE_MS = 3 * 60 * 60 * 1000;

/** 시작 후 3시간까지는 진행 중인 경기로 고정 → 그다음 예정 경기 → 없으면 마지막 경기 */
export function pickTimerMatch<T extends { match_date: string }>(matches: T[], now: number): T | null {
  const byDate = [...matches].sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime());
  return byDate.find((m) => new Date(m.match_date).getTime() >= now - MATCH_GRACE_MS) ?? byDate[byDate.length - 1] ?? null;
}
