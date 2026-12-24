// src/features/matchday/utils/matchday.ts
// 매치데이 순수 로직 — 단계 판정(경기 전 → 당일 → 종료 후), 보여 줄 경기 고르기, 두 번 탭 득점 기록, 점수·MVP 집계.
// 점검: node scripts/check-matchday.ts

export type MatchdayPhase = 'pre' | 'day' | 'post';

export interface MatchLike {
  id: string;
  match_date: string;
  status: 'open' | 'locked' | 'completed';
}

const HOUR = 3600_000;
/** 팀장이 종료를 안 눌러도 시작 후 이만큼 지나면 종료 후 단계로 본다 */
export const AUTO_END_MS = 4 * HOUR;
/** 종료 후 단계(MVP·리포트·정산)를 매치데이에 계속 보여 주는 기간 (경기 시작 기준) */
export const POST_KEEP_MS = 36 * HOUR;

const kstDay = (t: number) => new Date(t + 9 * HOUR).toISOString().slice(0, 10);

/**
 * 경기가 끝났는가 = 팀장이 종료를 눌렀거나 시작 후 AUTO_END_MS 가 지남.
 * '종료 후' 단계·MVP 투표·종료 처리 버튼이 모두 이 하나를 본다.
 * 서버 RLS 도 같은 기준: supabase/migrations/20261221000200_matchday_records.sql match_is_over (4시간)
 */
export function isMatchOver(match: MatchLike, now: number): boolean {
  return match.status === 'completed' || now >= Date.parse(match.match_date) + AUTO_END_MS;
}

/**
 * 정산할 수 있는 경기인가 = 시작했거나, 시작 전이라도 팀장이 끝냈다고 서버에 저장됐다.
 * 정산 만들기·85·86 과 '정산할 경기' 목록이 모두 이 하나를 본다. 서버(create_settlement)는 시각을 보지 않는다.
 */
export const canSettle = (m: Pick<MatchLike, 'match_date' | 'status'>, now: number) => m.status === 'completed' || now >= Date.parse(m.match_date);
/** canSettle 과 같은 조건을 서버에 물을 때 (PostgREST or) — 둘은 함께 바꾼다 */
export const canSettleQuery = (now: number) => `status.eq.completed,match_date.lte.${new Date(now).toISOString()}`;

/** 경기 하나의 단계. 당일 = 한국시간으로 경기 날짜와 같은 날(또는 시작 시각이 지남). */
export function matchdayPhase(match: MatchLike, now: number): MatchdayPhase {
  if (isMatchOver(match, now)) return 'post';
  const start = Date.parse(match.match_date);
  if (now >= start || kstDay(now) === kstDay(start)) return 'day';
  return 'pre';
}

/**
 * 지금 매치데이에 띄울 경기.
 * 1) 당일 진행 경기 → 2) 끝난 지 얼마 안 된 경기(가장 최근) → 3) 다음 경기 → 없으면 null
 */
export function pickMatchdayMatch<M extends MatchLike>(matches: M[], now: number): M | null {
  const sorted = [...matches].sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date));
  const day = sorted.find((m) => matchdayPhase(m, now) === 'day');
  if (day) return day;
  const recent = sorted.filter((m) => matchdayPhase(m, now) === 'post' && now - Date.parse(m.match_date) <= POST_KEEP_MS);
  if (recent.length > 0) return recent[recent.length - 1];
  return sorted.find((m) => matchdayPhase(m, now) === 'pre') ?? null;
}

/** 매치데이에서 열 수 있는 경기 — 아직 안 끝났거나 끝난 지 얼마 안 됐다 */
export const canOpenMatchday = (m: MatchLike, now: number) => !isMatchOver(m, now) || now - Date.parse(m.match_date) <= POST_KEEP_MS;

/** 준비 화면(편성)을 먼저 보여 줄 만큼 가까운가 — 오늘·내일. 그보다 멀면 '오늘은 경기가 없어요' */
export const isNear = (m: MatchLike, now: number) => kstDay(now + 24 * HOUR) >= kstDay(Date.parse(m.match_date));

// ─── 득점 ───────────────────────────────────────

/** 대외전 편 — 경기 기록 표(match_records)의 group_label 과 같은 값 */
export const US = 'US';
export const OPP = 'OPP';

export interface GoalLike {
  side: string;
  quarter: number;
}

/** 득점 기록에 쓰는 편: 자체전은 팀 분배 라벨, 대외전은 우리(US)와 상대(OPP) */
export function goalSides(match: { team_count: number; match_type?: 'intra' | 'external' }): string[] {
  if (match.match_type === 'external') return [US, OPP];
  return Array.from({ length: Math.max(2, match.team_count) }, (_, i) => String.fromCharCode(65 + i));
}

/** 화면에 쓰는 편 이름 */
export function sideLabel(side: string, external: boolean, opponentName?: string | null) {
  if (side === OPP) return opponentName || '상대';
  return external ? '우리 팀' : `${side}팀`;
}

/** 이긴 편. 비겼으면 null */
export function winnerOf(score: Record<string, number>, sides: string[]): string | null {
  const top = Math.max(...sides.map((s) => score[s] ?? 0));
  const best = sides.filter((s) => (score[s] ?? 0) === top);
  return best.length === 1 ? best[0] : null;
}

/** 골마다 그때까지의 점수 '2 : 1' (두 편일 때, 기록 순서대로) */
export function runningScores(goals: GoalLike[], [a, b]: string[]): string[] {
  let [x, y] = [0, 0];
  return goals.map((g) => (g.side === a ? x++ : g.side === b && y++, `${x} : ${y}`));
}

/** unlisted = 골 기록 없이 점수만 있는 만큼 (matchdayService.fetchMatchRecords) */
export function scoreBySide(goals: GoalLike[], sides: string[], unlisted: Record<string, number> = {}): Record<string, number> {
  const score: Record<string, number> = { ...Object.fromEntries(sides.map((s) => [s, 0])), ...unlisted };
  goals.forEach((g) => {
    score[g.side] = (score[g.side] ?? 0) + 1;
  });
  return score;
}

/** 지금 진행 중인 쿼터 = 종료 저장된 마지막 쿼터 + 1 */
export function currentQuarter(quarters: { quarter: number }[]): number {
  return quarters.reduce((max, q) => Math.max(max, q.quarter), 0) + 1;
}

/** 첫 탭으로 고른 득점자 */
export interface GoalDraft {
  scorerId: string;
  side: string;
}

export interface NewGoal {
  side: string;
  scorerId: string | null;
  assistId: string | null;
}

/**
 * 두 번 탭 득점 기록.
 * - 첫 탭: 득점자 선택 (draft)
 * - 두 번째 탭: 같은 편 다른 선수 → 그 선수 도움으로 기록 / 같은 선수 한 번 더 → 도움 없이 기록
 * - 두 번째 탭이 다른 편 선수면 득점자를 그 선수로 바꾼다 (잘못 누른 경우)
 */
export function applyTap(draft: GoalDraft | null, tap: { memberId: string; side: string }): { draft: GoalDraft | null; goal?: NewGoal } {
  if (!draft || draft.side !== tap.side) return { draft: { scorerId: tap.memberId, side: tap.side } };
  return {
    draft: null,
    goal: { side: draft.side, scorerId: draft.scorerId, assistId: tap.memberId === draft.scorerId ? null : tap.memberId },
  };
}

// ─── MVP ───────────────────────────────────────

/** 최다 득표자들 (동표면 모두). 표가 없으면 빈 배열 */
export function mvpWinners(votes: { candidate_id: string }[]): string[] {
  const count = new Map<string, number>();
  votes.forEach((v) => count.set(v.candidate_id, (count.get(v.candidate_id) ?? 0) + 1));
  const max = Math.max(0, ...count.values());
  return max === 0 ? [] : [...count].filter(([, c]) => c === max).map(([id]) => id);
}

/** 서버에 못 올린 기록 안내 한 줄. 기기 저장이 실제로 끝났을 때만 '유지된다'고 말한다 */
export function localNotice(r: { noTables: boolean; pending: number; device: 'saved' | 'saving' | 'failed' }): string {
  const kept = { saved: '이 기기에 보관했어요', saving: '이 기기에 저장하는 중이에요', failed: '아직 기기에 저장되지 않았어요' }[r.device];
  return r.noTables
    ? `서버에 아직 기록 저장 공간이 없어요. 기록 ${r.pending}건은 ${kept}. 서버가 준비되면 다시 시도해 주세요.`
    : `아직 서버에 못 올린 기록 ${r.pending}건은 ${kept}. 연결되면 자동으로 올라가요.`;
}

/** 한 줄 점수 — 'A팀 3 : 2 B팀', 세 팀부터는 'A팀 3 · B팀 2 · C팀 0' */
export const scoreLine = (sides: { label: string; score: number }[]) =>
  sides.length === 2 ? `${sides[0].label} ${sides[0].score} : ${sides[1].score} ${sides[1].label}` : sides.map((s) => `${s.label} ${s.score}`).join(' · ');
