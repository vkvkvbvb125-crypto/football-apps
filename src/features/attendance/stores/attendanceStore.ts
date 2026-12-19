import { create } from 'zustand';
import type { AttendanceStatus } from '../../../types/database';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { notifyPromotion, notifyTeam } from '../../notifications/services/pushService';
import { promotedByVoteChange } from '../utils/capacity';
import { sportOf } from '../../../lib/sport';
import {
  castVote as castVoteRequest,
  createMatch as createMatchRequest,
  deleteMatch as deleteMatchRequest,
  fetchMatches,
  updateMatch as updateMatchRequest,
  updateMatchStatus as updateMatchStatusRequest,
  type CreateMatchInput,
  type MatchWithVotes,
  type UpdateMatchInput,
} from '../services/attendanceService';
import type { MatchStatus } from '../../../types/database';

interface AttendanceState {
  /** matches 가 어느 팀 것인지 — 활성 팀이 바뀌면 비운다 */
  teamId: string | null;
  matches: MatchWithVotes[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadMatches: () => Promise<void>;
  /** 만든 경기 id 들 (실패하면 빈 배열, 오류는 error 에) */
  createMatch: (input: Omit<CreateMatchInput, 'teamId' | 'createdBy'>) => Promise<string[]>;
  /** 반복 생성 등 여러 경기를 한 번에 만들 때 — 알림은 한 번만 보낸다 */
  createMatches: (inputs: Omit<CreateMatchInput, 'teamId' | 'createdBy'>[]) => Promise<string[]>;
  updateMatch: (matchId: string, input: UpdateMatchInput) => Promise<void>;
  updateMatchStatus: (matchId: string, status: MatchStatus) => Promise<void>;
  deleteMatch: (matchId: string) => Promise<void>;
  vote: (matchId: string, status: AttendanceStatus) => Promise<void>;
}

// 요청을 보낸 팀이 아직 활성 팀인지 — 팀을 바꾼 뒤 늦게 온 이전 팀 응답(일정·오류·로딩 해제)이 새 팀 화면을 덮지 않게
// (settlementStore.isActiveTeam 과 같은 방식)
// 성공 뒤 다시 불러오기도 요청을 시작한 팀이 아직 활성 팀일 때만 — 아니면 새 팀 조회를 한 번 더 하거나 새 팀 로딩·오류를 건드리게 된다 (M-4)
const isActiveTeam = (teamId: string | undefined) => !!teamId && useTeamStore.getState().activeTeam?.team.id === teamId;

export const useAttendanceStore = create<AttendanceState>((set, get) => ({
  teamId: null,
  matches: [],
  loaded: false,
  loading: false,
  error: null,
  loadMatches: async () => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    if (!teamId) return;
    // 응답 사이 활성 팀이 바뀌었으면 이전 팀 결과(일정·오류·로딩 해제)를 새 팀 화면에 쓰지 않는다
    const stillActive = () => isActiveTeam(teamId);
    set({ loading: true, error: null });
    try {
      const matches = await fetchMatches(teamId);
      // 활성 팀 경기만 쓴다
      if (stillActive()) set({ teamId, matches: matches.filter((m) => m.team_id === teamId), loaded: true });
    } catch (err) {
      if (stillActive()) set({ error: err instanceof Error ? err.message : '일정을 불러오지 못했습니다.', loaded: true });
    } finally {
      if (stillActive()) set({ loading: false });
    }
  },
  createMatch: async (input) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return [];
    set({ loading: true, error: null });
    try {
      const id = await createMatchRequest({ ...input, teamId: activeTeam.team.id, createdBy: activeTeam.membershipId });
      if (isActiveTeam(activeTeam.team.id)) await get().loadMatches();

      const matchDate = new Date(input.matchDate);
      const dateLabel = matchDate.toLocaleString('ko-KR', {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const myUserId = useAuthStore.getState().session?.user.id;
      notifyTeam(
        activeTeam.team.id,
        `${activeTeam.team.name} 새 경기`,
        `${dateLabel}${input.location ? ` · ${input.location}` : ''}에 경기가 등록됐어요`,
        myUserId,
        undefined,
        'Attendance'
      ).catch(() => {
        // 알림 전송 실패는 조용히 무시 (경기 생성 자체는 이미 성공)
      });
      return [id];
    } catch (err) {
      // 생성 대기 중 다른 팀으로 바꿨으면 이전 팀 실패를 새 팀 화면(오류·로딩)에 쓰지 않는다
      if (isActiveTeam(activeTeam.team.id)) set({ error: err instanceof Error ? err.message : '경기 생성에 실패했습니다.', loading: false });
      return [];
    }
  },
  createMatches: async (inputs) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam || inputs.length === 0) return [];
    set({ loading: true, error: null });
    const ids: string[] = [];
    try {
      for (const input of inputs) {
        ids.push(await createMatchRequest({ ...input, teamId: activeTeam.team.id, createdBy: activeTeam.membershipId }));
      }
      if (isActiveTeam(activeTeam.team.id)) await get().loadMatches();

      const first = inputs[0];
      const dateLabel = new Date(first.matchDate).toLocaleString('ko-KR', { month: 'long', day: 'numeric' });
      const myUserId = useAuthStore.getState().session?.user.id;
      notifyTeam(
        activeTeam.team.id,
        `${activeTeam.team.name} 새 경기 ${inputs.length}건`,
        `${dateLabel}부터 매주 경기가 등록됐어요`,
        myUserId,
        undefined,
        'Attendance'
      ).catch(() => {
        // 알림 전송 실패는 조용히 무시 (경기 생성 자체는 이미 성공)
      });
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: err instanceof Error ? err.message : '경기 생성에 실패했습니다.', loading: false });
    }
    return ids; // 중간에 실패해도 이미 만든 경기 id 는 돌려준다
  },
  updateMatch: async (matchId, input) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    set({ loading: true, error: null });
    try {
      await updateMatchRequest(matchId, input);
      if (isActiveTeam(teamId)) await get().loadMatches();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '경기 수정에 실패했습니다.', loading: false });
    }
  },
  updateMatchStatus: async (matchId, status) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    try {
      await updateMatchStatusRequest(matchId, status);
      if (isActiveTeam(teamId)) await get().loadMatches();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '경기 상태 변경에 실패했습니다.' });
    }
  },
  deleteMatch: async (matchId) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    set({ loading: true, error: null });
    try {
      await deleteMatchRequest(matchId);
      if (isActiveTeam(teamId)) await get().loadMatches();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '경기 취소에 실패했습니다.', loading: false });
    }
  },
  vote: async (matchId, status) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    const match = get().matches.find((m) => m.id === matchId);
    const current = match?.votes.find((v) => v.team_member_id === activeTeam.membershipId)?.status;
    if (current === status) return; // 같은 버튼을 다시 눌러도 대기 순번이 바뀌지 않게
    // 내가 빠지면서 정원 안으로 들어오는 대기자 (투표 전 목록 기준으로 계산)
    const promoted = match
      ? promotedByVoteChange(match.votes, match.capacity ?? sportOf(activeTeam.team).capacity, activeTeam.membershipId, status)
      : [];
    try {
      await castVoteRequest(matchId, activeTeam.membershipId, status);
      notifyPromotion(matchId, promoted).catch(() => {
        // 알림 실패는 조용히 무시 (투표 자체는 이미 성공)
      });
      if (isActiveTeam(activeTeam.team.id)) await get().loadMatches();
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: err instanceof Error ? err.message : '투표에 실패했습니다.' });
    }
  },
}));

// 활성 팀이 바뀌는 순간 이전 팀 일정을 비운다 — 새 팀 조회가 늦거나 실패해도 이전 팀 경기가 새 팀 화면(예약 시트 등)에 남지 않게
useTeamStore.subscribe((s) => {
  const id = s.activeTeam?.team.id ?? null;
  if (useAttendanceStore.getState().teamId !== id) {
    useAttendanceStore.setState({ teamId: id, matches: [], loaded: false, loading: false, error: null });
  }
});
