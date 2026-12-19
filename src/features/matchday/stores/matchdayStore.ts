// src/features/matchday/stores/matchdayStore.ts
// 매치데이에 띄운 경기 하나의 기록(체크인·득점·쿼터·MVP) + 팀 누적 기록.
// 서버에 기록 테이블이 없으면(마이그레이션 전) available=false 로 두고 기기 안에서만 기록한다 — 화면은 그대로 동작.
import { create } from 'zustand';
import { useTeamStore } from '../../team/stores/teamStore';
import {
  RecordsUnavailableError,
  castMvpVote,
  deleteGoal,
  fetchMatchRecords,
  fetchMemberRecords,
  insertGoal,
  saveQuarter,
  setCheckin,
  type CheckinRow,
  type GoalRow,
  type MemberRecord,
  type MvpVoteRow,
  type QuarterRow,
} from '../services/matchdayService';
import type { NewGoal } from '../utils/matchday';

interface State {
  teamId: string | null;
  matchId: string | null;
  goals: GoalRow[];
  quarters: QuarterRow[];
  mvpVotes: MvpVoteRow[];
  checkins: CheckinRow[];
  memberRecords: MemberRecord[];
  /** null = 아직 모름, false = 서버에 기록 테이블 없음 (기기 안에서만 기록) */
  available: boolean | null;
  error: string | null;
  load: (matchId: string) => Promise<void>;
  addGoal: (goal: NewGoal & { quarter: number }) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;
  endQuarter: (quarter: number, scores: Record<string, number>) => Promise<void>;
  toggleCheckin: (teamMemberId: string) => Promise<void>;
  voteMvp: (candidateId: string) => Promise<void>;
}

const EMPTY = { matchId: null, goals: [], quarters: [], mvpVotes: [], checkins: [], memberRecords: [], available: null, error: null };

const team = () => useTeamStore.getState().activeTeam;
const now = () => new Date().toISOString();
let localSeq = 0;
// PostgrestError 는 버전에 따라 Error 가 아닌 평범한 객체라 message 만 본다
const messageOf = (err: unknown, fallback: string) => (err as { message?: string } | null)?.message || fallback;

export const useMatchdayStore = create<State>((set, get) => {
  /** 요청을 시작한 팀·경기가 아직 화면에 떠 있는지 — 팀 전환 뒤 늦게 온 응답이 새 화면을 덮지 않게 */
  const still = (teamId: string, matchId: string) => team()?.team.id === teamId && get().matchId === matchId;

  /** 서버 쓰기. 테이블이 없으면 로컬 반영만 하고 available=false. 그 밖의 실패는 되돌리고 error */
  const write = async (teamId: string, matchId: string, apply: () => void, revert: () => void, request: () => Promise<unknown>) => {
    apply();
    if (get().available === false) return;
    try {
      await request();
    } catch (err) {
      if (!still(teamId, matchId)) return;
      if (err instanceof RecordsUnavailableError) set({ available: false });
      else {
        revert();
        set({ error: messageOf(err, '기록을 저장하지 못했어요.') });
      }
    }
  };

  return {
    teamId: null,
    ...EMPTY,

    load: async (matchId) => {
      const teamId = team()?.team.id;
      if (!teamId) return;
      if (get().matchId !== matchId) set({ ...EMPTY, teamId, matchId });
      try {
        const [records, memberRecords] = await Promise.all([fetchMatchRecords(matchId), fetchMemberRecords(teamId)]);
        if (still(teamId, matchId)) set({ ...records, memberRecords, available: true, error: null });
      } catch (err) {
        if (!still(teamId, matchId)) return;
        if (err instanceof RecordsUnavailableError) set({ available: false, error: null });
        else set({ error: messageOf(err, '기록을 불러오지 못했어요.') });
      }
    },

    addGoal: async (g) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const row: GoalRow = {
        id: `local-${++localSeq}`,
        match_id: matchId,
        team_id: t.team.id,
        quarter: g.quarter,
        side: g.side,
        scorer_id: g.scorerId,
        assist_id: g.assistId,
        created_by: t.membershipId,
        created_at: now(),
      };
      const replace = (from: string, to: GoalRow | null) =>
        set((s) => ({ goals: s.goals.flatMap((x) => (x.id === from ? (to ? [to] : []) : [x])) }));
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ goals: [...s.goals, row], error: null })),
        () => replace(row.id, null),
        async () => {
          const saved = await insertGoal({
            match_id: matchId, team_id: t.team.id, quarter: g.quarter, side: g.side,
            scorer_id: g.scorerId, assist_id: g.assistId, created_by: t.membershipId,
          });
          if (!still(t.team.id, matchId)) return;
          // 저장 중에 되돌리기를 눌렀으면 서버 행도 지운다
          if (!get().goals.some((x) => x.id === row.id)) await deleteGoal(saved.id);
          else replace(row.id, saved); // 서버 id 로 바꿔야 되돌리기(삭제)가 된다
        }
      );
    },

    removeGoal: async (goalId) => {
      const t = team();
      const matchId = get().matchId;
      const goal = get().goals.find((x) => x.id === goalId);
      if (!t || !matchId || !goal) return;
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ goals: s.goals.filter((x) => x.id !== goalId) })),
        () => set((s) => ({ goals: [...s.goals, goal].sort((a, b) => a.created_at.localeCompare(b.created_at)) })),
        () => (goalId.startsWith('local-') ? Promise.resolve() : deleteGoal(goalId))
      );
    },

    endQuarter: async (quarter, scores) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const row: QuarterRow = { match_id: matchId, team_id: t.team.id, quarter, scores, ended_at: now() };
      await write(
        t.team.id,
        matchId,
        () => set((s) => ({ quarters: [...s.quarters.filter((q) => q.quarter !== quarter), row] })),
        () => set((s) => ({ quarters: s.quarters.filter((q) => q.quarter !== quarter) })),
        () => saveQuarter({ match_id: matchId, team_id: t.team.id, quarter, scores })
      );
    },

    toggleCheckin: async (teamMemberId) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId) return;
      const was = get().checkins.find((c) => c.team_member_id === teamMemberId);
      const row: CheckinRow = { match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId, checked_in_at: now() };
      const without = () => set((s) => ({ checkins: s.checkins.filter((c) => c.team_member_id !== teamMemberId) }));
      const withRow = (r: CheckinRow) => set((s) => ({ checkins: [...s.checkins.filter((c) => c.team_member_id !== teamMemberId), r] }));
      await write(
        t.team.id,
        matchId,
        () => (was ? without() : withRow(row)),
        () => (was ? withRow(was) : without()),
        () => setCheckin({ match_id: matchId, team_id: t.team.id, team_member_id: teamMemberId }, !was)
      );
    },

    voteMvp: async (candidateId) => {
      const t = team();
      const matchId = get().matchId;
      if (!t || !matchId || candidateId === t.membershipId) return;
      const prev = get().mvpVotes.find((v) => v.voter_id === t.membershipId);
      const row: MvpVoteRow = { match_id: matchId, team_id: t.team.id, voter_id: t.membershipId, candidate_id: candidateId, updated_at: now() };
      const put = (r: MvpVoteRow | undefined) =>
        set((s) => ({ mvpVotes: [...s.mvpVotes.filter((v) => v.voter_id !== t.membershipId), ...(r ? [r] : [])] }));
      await write(
        t.team.id,
        matchId,
        () => put(row),
        () => put(prev),
        () => castMvpVote({ match_id: matchId, team_id: t.team.id, voter_id: t.membershipId, candidate_id: candidateId })
      );
    },
  };
});

// 활성 팀이 바뀌면 이전 팀 경기 기록을 비운다 (attendanceStore 와 같은 방식)
useTeamStore.subscribe((s) => {
  const id = s.activeTeam?.team.id ?? null;
  if (useMatchdayStore.getState().teamId !== id) useMatchdayStore.setState({ teamId: id, ...EMPTY });
});
