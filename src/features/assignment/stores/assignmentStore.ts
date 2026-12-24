import { errorText } from '../../../lib/useLock';
import { create } from 'zustand';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { updateMatchTeamCount } from '../../attendance/services/attendanceService';
import { isActiveTeam, onTeamSwitch, useTeamStore } from '../../team/stores/teamStore';
import { resolveCapacity } from '../../attendance/utils/capacity';
import { SKILL_BUCKET_ORDER, shuffle, splitTeams } from '../utils/splitTeams';
import { fetchAssignments, groupLabelsFor, placeMembers, saveAssignments } from '../services/assignmentService';
import type { Database } from '../../../types/database';
import { sportOf } from '../../../lib/sport';

type AssignmentRow = Database['public']['Tables']['team_assignments']['Row'];

interface AssignmentState {
  assignments: AssignmentRow[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadAssignments: () => Promise<void>;
  randomize: (matchId: string) => Promise<void>;
  /** 선수를 그 팀으로 옮긴다. 두 명을 함께 주면 자리를 맞바꾼다 */
  place: (matchId: string, moves: { teamMemberId: string; groupLabel: string }[]) => Promise<void>;
  addGroup: (matchId: string) => Promise<void>;
  removeLastGroup: (matchId: string) => Promise<void>;
}

export const useAssignmentStore = create<AssignmentState>((set, get) => ({
  assignments: [],
  loaded: false,
  loading: false,
  error: null,
  loadAssignments: async () => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    const matchIds = useAttendanceStore.getState().matches.map((m) => m.id);
    set({ loading: true, error: null });
    try {
      const assignments = await fetchAssignments(matchIds);
      if (isActiveTeam(teamId)) set({ assignments, loaded: true });
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '팀 편성을 불러오지 못했어요.'), loaded: true });
    } finally {
      if (isActiveTeam(teamId)) set({ loading: false });
    }
  },
  randomize: async (matchId) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    const match = useAttendanceStore.getState().matches.find((m) => m.id === matchId);
    const members = useTeamStore.getState().members;
    // 정원을 넘겨 대기 중인 사람은 팀에 넣지 않는다 (일정·홈과 같은 정원 규칙)
    const attendeeIds = match
      ? resolveCapacity(match.votes, match.capacity ?? sportOf(useTeamStore.getState().activeTeam?.team).capacity, members.length).confirmed
      : [];

    const buckets: Record<(typeof SKILL_BUCKET_ORDER)[number], string[]> = {
      상: [],
      중: [],
      하: [],
      미지정: [],
    };
    attendeeIds.forEach((teamMemberId) => {
      const skillTag = members.find((m) => m.id === teamMemberId)?.skillTag;
      buckets[skillTag ?? '미지정'].push(teamMemberId);
    });
    SKILL_BUCKET_ORDER.forEach((key) => {
      buckets[key] = shuffle(buckets[key]);
    });

    const assignments = splitTeams(buckets, groupLabelsFor(match?.team_count ?? 2));

    set({ loading: true, error: null });
    try {
      await saveAssignments(matchId, assignments);
      if (isActiveTeam(teamId)) await get().loadAssignments();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '팀을 나누지 못했어요. 다시 시도해 주세요.'), loading: false });
    }
  },
  place: async (matchId, moves) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    set({ error: null });
    try {
      await placeMembers(matchId, moves);
      if (isActiveTeam(teamId)) await get().loadAssignments();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '선수를 옮기지 못했어요. 다시 시도해 주세요.') });
    }
  },
  addGroup: async (matchId) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    const match = useAttendanceStore.getState().matches.find((m) => m.id === matchId);
    if (!match || match.team_count >= 5) return;
    try {
      await updateMatchTeamCount(matchId, match.team_count + 1);
      if (isActiveTeam(teamId)) await useAttendanceStore.getState().loadMatches();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '팀을 늘리지 못했어요. 다시 시도해 주세요.') });
    }
  },
  removeLastGroup: async (matchId) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    const match = useAttendanceStore.getState().matches.find((m) => m.id === matchId);
    if (!match || match.team_count <= 2) return;
    const labels = groupLabelsFor(match.team_count);
    const lastLabel = labels[labels.length - 1];
    const prevLabel = labels[labels.length - 2];
    const membersInLastGroup = get().assignments.filter(
      (a) => a.match_id === matchId && a.group_label === lastLabel
    );

    set({ loading: true, error: null });
    try {
      if (membersInLastGroup.length > 0) await placeMembers(matchId, membersInLastGroup.map((a) => ({ teamMemberId: a.team_member_id, groupLabel: prevLabel })));
      await updateMatchTeamCount(matchId, match.team_count - 1);
      if (isActiveTeam(teamId)) await useAttendanceStore.getState().loadMatches();
      if (isActiveTeam(teamId)) await get().loadAssignments();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: errorText(err, '팀을 줄이지 못했어요. 다시 시도해 주세요.'), loading: false });
    }
  },
}));

// 이전 팀 편성이 새 팀 화면에 남지 않게
onTeamSwitch(() => useAssignmentStore.setState({ assignments: [], loaded: false, loading: false, error: null }));
