import { create } from 'zustand';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { updateMatchTeamCount } from '../../attendance/services/attendanceService';
import { isActiveTeam, onTeamSwitch, useTeamStore } from '../../team/stores/teamStore';
import { resolveCapacity } from '../../attendance/utils/capacity';
import { SKILL_BUCKET_ORDER, shuffle, splitTeams } from '../utils/splitTeams';
import { fetchAssignments, groupLabelsFor, saveAssignments, updateAssignment } from '../services/assignmentService';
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
  moveMember: (matchId: string, teamMemberId: string) => Promise<void>;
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
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '팀분배를 불러오지 못했습니다.', loaded: true });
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
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '팀분배에 실패했습니다.', loading: false });
    }
  },
  moveMember: async (matchId, teamMemberId) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    const match = useAttendanceStore.getState().matches.find((m) => m.id === matchId);
    const labels = groupLabelsFor(match?.team_count ?? 2);
    const current = get().assignments.find((a) => a.match_id === matchId && a.team_member_id === teamMemberId);
    const currentIndex = current ? labels.indexOf(current.group_label) : -1;
    const nextLabel = labels[(currentIndex + 1) % labels.length];
    try {
      await updateAssignment(matchId, teamMemberId, nextLabel);
      if (isActiveTeam(teamId)) await get().loadAssignments();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '조정에 실패했습니다.' });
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
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '팀 추가에 실패했습니다.' });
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
      for (const a of membersInLastGroup) {
        await updateAssignment(matchId, a.team_member_id, prevLabel);
      }
      await updateMatchTeamCount(matchId, match.team_count - 1);
      if (isActiveTeam(teamId)) await useAttendanceStore.getState().loadMatches();
      if (isActiveTeam(teamId)) await get().loadAssignments();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '팀 삭제에 실패했습니다.', loading: false });
    }
  },
}));

// 이전 팀 편성이 새 팀 화면에 남지 않게
onTeamSwitch(() => useAssignmentStore.setState({ assignments: [], loaded: false, loading: false, error: null }));
