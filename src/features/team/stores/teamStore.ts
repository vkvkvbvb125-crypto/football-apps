import { errorText } from '../../../lib/useLock';
import { create } from 'zustand';
import { notifyPromotion } from '../../notifications/services/pushService';
import {
  createTeam as createTeamRequest,
  fetchMyMemberships,
  fetchRemovalImpact,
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
import { keepScheduleIf } from '../../../lib/savedSchedule';
import type { SkillTag } from '../../../types/database';
import type { Sport } from '../../../lib/sport';

interface TeamState {
  memberships: TeamMembership[];
  activeTeam: TeamMembership | null;
  members: TeamMemberWithProfile[];
  /** 멤버 목록을 불러오지 못했다 */
  membersFailed: boolean;
  loaded: boolean;
  /** 팀 목록을 불러오지 못했다 — 팀이 없는 것과 구분한다 (시안 71) */
  membershipsFailed: boolean;
  loading: boolean;
  error: string | null;
  loadMemberships: () => Promise<void>;
  loadMembers: () => Promise<void>;
  /** 내보내면 함께 지워지는 납부 기록 수. 아직 끝나지 않은 몫이 있으면 던진다 */
  checkRemoval: (teamMemberId: string) => Promise<number>;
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
export const isActiveTeam = (teamId: string | undefined): boolean => !!teamId && useTeamStore.getState().activeTeam?.team.id === teamId;
/** 활성 팀이 바뀌는 순간 부른다 — 이전 팀 자료를 비우는 곳 */
export const onTeamSwitch = (clear: () => void) => useTeamStore.subscribe((s, prev) => { if (s.activeTeam?.team.id !== prev.activeTeam?.team.id) clear(); });
/** 지금 보는 팀의 팀장인가 — 팀장만 받는 자료(계좌 등)를 묻기 전과 응답을 쓰기 전에 본다 */
export const isTeamAdmin = (teamId: string | undefined) => isActiveTeam(teamId) && useTeamStore.getState().activeTeam!.role === 'admin';
/** 보던 팀은 그대로인데 내 역할만 바뀌는 순간 부른다 */
export const onRoleChange = (fn: () => void) => useTeamStore.subscribe((s, prev) => { if (s.activeTeam && isSameTeam(s.activeTeam, prev.activeTeam) && s.activeTeam.role !== prev.activeTeam!.role) fn(); });
/** 다른 기기에서 팀장이 팀원으로 바뀌거나(removed=false) 내보내졌을 때(true) 부른다. 팀을 직접 바꾼 것·로그아웃은 아니다 */
export const onAccessLost = (fn: (teamName: string, removed: boolean) => void) => useTeamStore.subscribe((s, prev) => {
  const was = prev.activeTeam;
  if (!was || !s.loaded || s.memberships === prev.memberships) return;
  const now = s.memberships.find((m) => isSameTeam(m, was));
  if (!now || (was.role === 'admin' && now.role !== 'admin')) fn(was.team.name, !now);
});
const isSameTeam = (a: TeamMembership, b: TeamMembership | null) => a.team.id === b?.team.id;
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

async function readMembers(recheck: boolean): Promise<void> {
  const { getState: get, setState: set } = useTeamStore;
  const activeTeam = get().activeTeam;
  if (!activeTeam) return;
  try {
    const { team, role, membershipId } = activeTeam;
    const members = await fetchTeamMembers(team.id, role === 'admin');
    if (!isActiveTeam(team.id) || get().activeTeam?.role !== role) return; // 역할이 바뀌었으면 새 역할로 부른 조회가 따로 온다
    // 명단의 내 역할이 다르면(내보내졌으면 없으면) 다른 기기에서 바뀐 것 — 내 역할부터 다시 읽는다
    const mine = members.find((m) => m.id === membershipId)?.role;
    if (mine !== role && recheck) return get().loadMemberships();
    set({ members, membersFailed: false });
  } catch {
    if (isActiveTeam(activeTeam.team.id)) set({ membersFailed: true }); // 이미 보던 목록은 그대로 둔다
  }
}

export const useTeamStore = create<TeamState>((set, get) => ({
  memberships: [],
  activeTeam: null,
  members: [],
  membersFailed: false,
  membershipsFailed: false,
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
      set({ memberships, activeTeam: current ?? memberships[0] ?? null, loaded: true, membershipsFailed: false });
      void keepScheduleIf((s) => memberships.some((m) => m.team.id === s.teamId && m.membershipId === s.membershipId)); // 나간 팀의 일정은 기기에서도 지운다
      void readMembers(false); // 방금 읽은 역할이니 명단과 달라도 되묻지 않는다
    } catch (err) {
      if (seq === membershipSeq) set({ error: errorText(err, '팀 정보를 불러오지 못했습니다.'), loaded: true, membershipsFailed: true });
    } finally {
      if (seq === membershipSeq) set({ loading: false });
    }
  },
  loadMembers: () => readMembers(true),
  checkRemoval: async (teamMemberId) => {
    guardLastAdmin(teamMemberId);
    const { open, past } = await fetchRemovalImpact(teamMemberId);
    if (open > 0) throw new Error(`진행 중인 정산 ${open}건에 이 멤버의 납부 기록이 있어요. 지금 내보내면 그 기록이 사라져요. 정산을 먼저 완료한 뒤 내보내 주세요.`);
    return past;
  },
  createTeam: async (name, sport) => {
    set({ loading: true, error: null });
    try {
      await createTeamRequest(name, sport);
      await get().loadMemberships();
    } catch (err) {
      set({ error: errorText(err, '팀 생성에 실패했습니다.'), loading: false });
    }
  },
  joinTeam: async (inviteCode) => {
    set({ loading: true, error: null });
    try {
      await joinTeamByInviteRequest(inviteCode);
      await get().loadMemberships();
    } catch (err) {
      set({
        error: errorText(err, '팀 가입에 실패했습니다. 초대코드를 확인하세요.'),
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
    await get().checkRemoval(teamMemberId); // 확인 창을 띄운 사이 새 정산이 생겼을 수 있다. 서버가 막아 주지는 않는다 (docs/server-approval/03)
    await removeMemberRequest(teamMemberId).catch(lastAdminError);
    // 내보낸 멤버의 참석 투표가 cascade 로 지워지며 생긴 대기자 승격 알림을 서버에 부탁한다 (실패는 다음 호출이 수거)
    if (teamId) notifyPromotion({ teamId }).catch(() => {});
    set((s) => ({ members: s.members.filter((m) => m.id !== teamMemberId) }));
  },
  reset: () => {
    membershipSeq++;
    set({ memberships: [], activeTeam: null, members: [], membersFailed: false, membershipsFailed: false, loaded: false, loading: false, error: null });
  },
}));

// 새 팀 멤버를 함께 넣은 경우가 아니면 이전 팀 멤버를 바로 비운다
useTeamStore.subscribe((s, prev) => {
  if (s.activeTeam?.team.id !== prev.activeTeam?.team.id && s.members === prev.members && (s.members.length > 0 || s.membersFailed)) useTeamStore.setState({ members: [], membersFailed: false });
});

// 팀장만 보는 실력은 팀원이 되는 순간 지운다 (초대 코드는 팀 목록을 다시 읽을 때 빠져서 온다)
onRoleChange(() => {
  const { activeTeam, members } = useTeamStore.getState();
  if (activeTeam?.role !== 'admin' && members.some((m) => m.skillTag)) useTeamStore.setState({ members: members.map((m) => ({ ...m, skillTag: null })) });
});
