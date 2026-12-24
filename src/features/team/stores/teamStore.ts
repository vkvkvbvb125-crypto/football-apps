import { create } from 'zustand';
import { notifyPromotion } from '../../notifications/services/pushService';
import {
  createTeam as createTeamRequest,
  fetchMyMemberships,
  fetchTeamMembers,
  joinTeamByInvite as joinTeamByInviteRequest,
  removeMember as removeMemberRequest,
  updateMemberRole as updateMemberRoleRequest,
  updateMemberSkillTag as updateMemberSkillTagRequest,
  updateTeamHomeLocation as updateTeamHomeLocationRequest,
  type TeamHomeLocation,
  type TeamMembership,
  type TeamMemberWithProfile,
} from '../services/teamService';
import type { SkillTag } from '../../../types/database';
import type { Sport } from '../../../lib/sport';

interface TeamState {
  memberships: TeamMembership[];
  activeTeam: TeamMembership | null;
  members: TeamMemberWithProfile[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadMemberships: () => Promise<void>;
  loadMembers: () => Promise<void>;
  createTeam: (name: string, sport: Sport) => Promise<void>;
  joinTeam: (inviteCode: string) => Promise<void>;
  updateHomeLocation: (location: TeamHomeLocation) => Promise<void>;
  updateMemberSkillTag: (teamMemberId: string, skillTag: SkillTag | null) => Promise<void>;
  promoteToAdmin: (teamMemberId: string) => Promise<void>;
  removeMember: (teamMemberId: string) => Promise<void>;
  reset: () => void;
}

// 팀 자료 store 공통 — 요청을 시작한 팀이 아직 활성 팀일 때만 결과(자료·오류·로딩 해제)를 쓴다
export const isActiveTeam = (teamId: string | undefined) => !!teamId && useTeamStore.getState().activeTeam?.team.id === teamId;
/** 활성 팀이 바뀌는 순간 부른다 — 이전 팀 자료를 비우는 곳 */
export const onTeamSwitch = (clear: () => void) => useTeamStore.subscribe((s, prev) => { if (s.activeTeam?.team.id !== prev.activeTeam?.team.id) clear(); });
// 마지막에 부른 내 팀 목록 조회만 쓴다 — 로그아웃(reset) 뒤 늦게 온 이전 사용자의 팀이 되살아나지 않게
let membershipSeq = 0;

const lastAdminMessage = '마지막 총무는 내보낼 수 없어요. 먼저 다른 총무를 임명해주세요.';

export const useTeamStore = create<TeamState>((set, get) => ({
  memberships: [],
  activeTeam: null,
  members: [],
  loaded: false,
  loading: false,
  error: null,
  loadMemberships: async () => {
    const seq = ++membershipSeq;
    set({ loading: true, error: null });
    try {
      const memberships = await fetchMyMemberships();
      if (seq !== membershipSeq) return;
      const current = memberships.find((m) => isActiveTeam(m.team.id)); // 다시 읽어도 보던 팀 그대로
      set({ memberships, activeTeam: current ?? memberships[0] ?? null, loaded: true });
      get().loadMembers();
    } catch (err) {
      if (seq === membershipSeq) set({ error: err instanceof Error ? err.message : '팀 정보를 불러오지 못했습니다.', loaded: true });
    } finally {
      if (seq === membershipSeq) set({ loading: false });
    }
  },
  loadMembers: async () => {
    const activeTeam = get().activeTeam;
    if (!activeTeam) return;
    try {
      const members = await fetchTeamMembers(activeTeam.team.id);
      if (isActiveTeam(activeTeam.team.id)) set({ members });
    } catch {
      // 멤버 목록은 부가 정보라 실패해도 조용히 무시
    }
  },
  createTeam: async (name, sport) => {
    set({ loading: true, error: null });
    try {
      await createTeamRequest(name, sport);
      await get().loadMemberships();
    } catch (err) {
      set({ error: err instanceof Error ? err.message : '팀 생성에 실패했습니다.', loading: false });
    }
  },
  joinTeam: async (inviteCode) => {
    set({ loading: true, error: null });
    try {
      await joinTeamByInviteRequest(inviteCode);
      await get().loadMemberships();
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : '팀 가입에 실패했습니다. 초대코드를 확인하세요.',
        loading: false,
      });
    }
  },
  updateHomeLocation: async (location) => {
    const activeTeam = get().activeTeam;
    if (!activeTeam) return;
    set({ loading: true, error: null });
    try {
      await updateTeamHomeLocationRequest(activeTeam.team.id, location);
      await get().loadMemberships();
    } catch (err) {
      set({ error: err instanceof Error ? err.message : '대표 지역 설정에 실패했습니다.', loading: false });
    }
  },
  updateMemberSkillTag: async (teamMemberId, skillTag) => {
    const teamId = get().activeTeam?.team.id;
    try {
      await updateMemberSkillTagRequest(teamMemberId, skillTag);
      if (isActiveTeam(teamId)) await get().loadMembers();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '실력태그 변경에 실패했습니다.' });
    }
  },
  promoteToAdmin: async (teamMemberId) => {
    const teamId = get().activeTeam?.team.id;
    try {
      await updateMemberRoleRequest(teamMemberId, 'admin');
      if (isActiveTeam(teamId)) await get().loadMembers();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '총무 임명에 실패했습니다.' });
    }
  },
  removeMember: async (teamMemberId) => {
    const teamId = get().activeTeam?.team.id;
    const target = get().members.find((m) => m.id === teamMemberId);
    const adminCount = get().members.filter((m) => m.role === 'admin').length;
    if (target?.role === 'admin' && adminCount <= 1) {
      set({ error: lastAdminMessage });
      return;
    }
    try {
      await removeMemberRequest(teamMemberId);
      // 내보낸 멤버의 참석 투표가 cascade 로 지워지며 생긴 대기자 승격 알림을 서버에 부탁한다 (실패는 다음 호출이 수거)
      if (teamId) notifyPromotion({ teamId }).catch(() => {});
      if (isActiveTeam(teamId)) await get().loadMembers();
    } catch (err) {
      if (!isActiveTeam(teamId)) return;
      // 다른 총무가 동시에 빠진 경우 서버 트리거가 LAST_ADMIN:<팀이름> 으로 막는다
      const message = err instanceof Error ? err.message : '';
      set({ error: message.startsWith('LAST_ADMIN:') ? lastAdminMessage : message || '멤버 내보내기에 실패했습니다.' });
    }
  },
  reset: () => {
    membershipSeq++;
    set({ memberships: [], activeTeam: null, members: [], loaded: false, loading: false, error: null });
  },
}));

// 새 팀 멤버를 함께 넣은 경우가 아니면 이전 팀 멤버를 바로 비운다
useTeamStore.subscribe((s, prev) => {
  if (s.activeTeam?.team.id !== prev.activeTeam?.team.id && s.members === prev.members && s.members.length > 0) useTeamStore.setState({ members: [] });
});
