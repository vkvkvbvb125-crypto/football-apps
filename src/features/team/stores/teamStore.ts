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
  updateTeamName as updateTeamNameRequest,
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
  /** 멤버 목록을 불러오지 못했다 */
  membersFailed: boolean;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadMemberships: () => Promise<void>;
  loadMembers: () => Promise<void>;
  createTeam: (name: string, sport: Sport) => Promise<void>;
  joinTeam: (inviteCode: string) => Promise<void>;
  updateHomeLocation: (location: TeamHomeLocation) => Promise<void>;
  renameTeam: (teamId: string, name: string) => Promise<void>;
  updateMemberSkillTag: (teamMemberId: string, skillTag: SkillTag | null) => Promise<void>;
  setMemberRole: (teamMemberId: string, role: 'admin' | 'member') => Promise<void>;
  removeMember: (teamMemberId: string) => Promise<void>;
  reset: () => void;
}

// 팀 자료 store 공통 — 요청을 시작한 팀이 아직 활성 팀일 때만 결과(자료·오류·로딩 해제)를 쓴다
export const isActiveTeam = (teamId: string | undefined) => !!teamId && useTeamStore.getState().activeTeam?.team.id === teamId;
/** 활성 팀이 바뀌는 순간 부른다 — 이전 팀 자료를 비우는 곳 */
export const onTeamSwitch = (clear: () => void) => useTeamStore.subscribe((s, prev) => { if (s.activeTeam?.team.id !== prev.activeTeam?.team.id) clear(); });
// 마지막에 부른 내 팀 목록 조회만 쓴다 — 로그아웃(reset) 뒤 늦게 온 이전 사용자의 팀이 되살아나지 않게
let membershipSeq = 0;

// 마지막 팀장 보호 — 앱에서 먼저 막고, 다른 팀장이 동시에 빠진 경우는 서버 트리거가 LAST_ADMIN:<팀이름> 으로 막는다
const lastAdminMessage = '마지막 팀장은 내보내거나 팀원으로 바꿀 수 없어요. 먼저 다른 팀장을 지정해 주세요.';
const guardLastAdmin = (teamMemberId: string) => {
  const admins = useTeamStore.getState().members.filter((m) => m.role === 'admin');
  if (admins.length <= 1 && admins[0]?.id === teamMemberId) throw new Error(lastAdminMessage);
};
const lastAdminError = (err: unknown): never => {
  throw String((err as { message?: string })?.message).startsWith('LAST_ADMIN:') ? new Error(lastAdminMessage) : err;
};
/** 저장한 값을 화면에 바로 반영한다. 그 사이 팀이 바뀌었어도 해당 팀 줄만 바뀐다 */
const patchTeam = (teamId: string, patch: Partial<TeamMembership['team']>) =>
  useTeamStore.setState((s) => {
    const next = (m: TeamMembership) => (m.team.id === teamId ? { ...m, team: { ...m.team, ...patch } } : m);
    return { memberships: s.memberships.map(next), activeTeam: s.activeTeam && next(s.activeTeam) };
  });
const patchMember = (id: string, patch: Partial<TeamMemberWithProfile>) => useTeamStore.setState((s) => ({ members: s.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

export const useTeamStore = create<TeamState>((set, get) => ({
  memberships: [],
  activeTeam: null,
  members: [],
  membersFailed: false,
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
      if (isActiveTeam(activeTeam.team.id)) set({ members, membersFailed: false });
    } catch {
      if (isActiveTeam(activeTeam.team.id)) set({ membersFailed: true }); // 이미 보던 목록은 그대로 둔다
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
  // 아래 쓰기들은 실패하면 던진다 — 화면이 useLock·errorText 로 알린다. 성공하면 다시 읽기를 기다리지 않고 바로 화면에 반영한다
  updateHomeLocation: async (location) => {
    const teamId = get().activeTeam?.team.id;
    if (!teamId) return;
    await updateTeamHomeLocationRequest(teamId, location);
    patchTeam(teamId, { home_place_name: location.placeName, home_address: location.address, home_latitude: location.latitude, home_longitude: location.longitude });
  },
  renameTeam: async (teamId, name) => {
    await updateTeamNameRequest(teamId, name);
    patchTeam(teamId, { name });
  },
  updateMemberSkillTag: async (teamMemberId, skillTag) => {
    await updateMemberSkillTagRequest(teamMemberId, skillTag);
    patchMember(teamMemberId, { skillTag });
  },
  setMemberRole: async (teamMemberId, role) => {
    if (role === 'member') guardLastAdmin(teamMemberId);
    await updateMemberRoleRequest(teamMemberId, role).catch(lastAdminError);
    patchMember(teamMemberId, { role });
  },
  removeMember: async (teamMemberId) => {
    const teamId = get().activeTeam?.team.id;
    guardLastAdmin(teamMemberId);
    await removeMemberRequest(teamMemberId).catch(lastAdminError);
    // 내보낸 멤버의 참석 투표가 cascade 로 지워지며 생긴 대기자 승격 알림을 서버에 부탁한다 (실패는 다음 호출이 수거)
    if (teamId) notifyPromotion({ teamId }).catch(() => {});
    set((s) => ({ members: s.members.filter((m) => m.id !== teamMemberId) }));
  },
  reset: () => {
    membershipSeq++;
    set({ memberships: [], activeTeam: null, members: [], membersFailed: false, loaded: false, loading: false, error: null });
  },
}));

// 새 팀 멤버를 함께 넣은 경우가 아니면 이전 팀 멤버를 바로 비운다
useTeamStore.subscribe((s, prev) => {
  if (s.activeTeam?.team.id !== prev.activeTeam?.team.id && s.members === prev.members && (s.members.length > 0 || s.membersFailed)) useTeamStore.setState({ members: [], membersFailed: false });
});
