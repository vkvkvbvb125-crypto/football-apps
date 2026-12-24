// 지금 진행 중인 경기 — 다른 화면을 보고 있어도 홈과 경기 상세에서 매치데이로 돌아갈 수 있게.
import { useAttendanceStore } from '../attendance/stores/attendanceStore';
import { useTeamStore } from '../team/stores/teamStore';
import { clockKey, useTimerStore } from '../timer/timerStore';
import { useMatchdayStore } from './stores/matchdayStore';
import { currentQuarter, goalSides, matchdayPhase, pickMatchdayMatch, scoreBySide, scoreLine, sideLabel } from './utils/matchday';

/** 시작 시각이 지났거나 이 기기에서 이미 기록을 시작한 오늘 경기. 점수는 읽어 둔 것이 있을 때만 */
export function useLiveMatch() {
  const matches = useAttendanceStore((s) => s.matches);
  const teamId = useTeamStore((s) => s.activeTeam?.team.id);
  const clocks = useTimerStore((s) => s.clocks);
  const rec = useMatchdayStore();
  const now = Date.now();
  const match = pickMatchdayMatch(matches, now);
  if (!match || !teamId || matchdayPhase(match, now) !== 'day') return null;
  const mine = rec.matchId === match.id;
  const began = mine && (rec.goals.length > 0 || rec.quarters.length > 0);
  if (now < Date.parse(match.match_date) && !began && !clocks[clockKey(teamId, match.id)]) return null;
  const sides = goalSides(match);
  const score = scoreBySide(rec.goals, sides, rec.unlisted);
  return {
    match,
    line: mine && rec.available !== null
      ? `${scoreLine(sides.map((s) => ({ label: sideLabel(s, match.match_type === 'external', match.opponent_name), score: score[s] ?? 0 })))} · ${currentQuarter(rec.quarters)}쿼터`
      : null,
  };
}
