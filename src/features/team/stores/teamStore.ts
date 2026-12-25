import { errorText } from '../../../lib/useLock';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { notifyPromotion } from '../../notifications/services/pushService';
import {
  createTeam as createTeamRequest,
  fetchMyMemberships,
  fetchRemovalImpact,
  fetchTeamMembers,
  joinTeamByInvite as joinTeamByInviteRequest,
  removeMember as removeMemberRequest,
  updateMemberLevel as updateMemberLevelRequest,
  updateMemberPosition as updateMemberPositionRequest,
  updateMemberRole as updateMemberRoleRequest,
  updateMemberSkillTag as updateMemberSkillTagRequest,
  updateTeamHomeLocation as updateTeamHomeLocationRequest,
  updateTeamName as updateTeamNameRequest,
  type TeamHomeLocation,
  type TeamMembership,
  type TeamMemberWithProfile,
} from '../services/teamService';
import { keepScheduleIf } from '../../../lib/savedSchedule';
import { useAuthStore } from '../../auth/stores/authStore';
import { clearInvite } from './pendingInviteStore';
import type { SkillTag } from '../../../types/database';
import { sportOf, type Sport } from '../../../lib/sport';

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
  /**
   * 팀을 만들고 그 팀으로 들어간다. 팀은 만들었는데 활동 지역을 저장하지 못했으면 false. 실패하면 던진다.
   * 앞서 답을 못 받았고 그사이 생긴 내 팀이 있으면 MaybeMadeError — 사용자가 고른 팀 id 나 'new'(새로 만들기)를 picked 로 다시 부른다.
   */
  createTeam: (name: string, sport: Sport, region?: TeamHomeLocation, picked?: string) => Promise<boolean>;
  /** 초대 코드로 들어가고 그 팀을 연다. 이미 들어가 있던 팀이면 true. 실패하면 던진다 */
  joinTeam: (inviteCode: string) => Promise<boolean>;
  /** 내 팀 가운데 다른 팀을 연다 */
  openTeam: (teamId: string) => void;
  updateHomeLocation: (location: TeamHomeLocation) => Promise<void>;
  renameTeam: (teamId: string, name: string) => Promise<void>;
  updateMemberSkillTag: (teamMemberId: string, skillTag: SkillTag | null) => Promise<void>;
  updateMemberLevel: (teamMemberId: string, level: number | null) => Promise<void>;
  setKeeper: (teamMemberId: string, on: boolean) => Promise<void>;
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
/** 마지막으로 연 팀 — 다시 켜도 그 팀부터. 내 팀 목록에 있을 때만 쓰므로 다른 계정에는 영향이 없다 */
const LAST_KEY = 'kickday.team';
let last: Promise<string | null> | null = null;
const lastTeam = () => (last ??= AsyncStorage.getItem(LAST_KEY).catch(() => null));
const forgetLast = () => {
  last = Promise.resolve(null);
  void AsyncStorage.removeItem(LAST_KEY).catch(() => {}); // 지우지 못하면 로그아웃된 채 다시 켜거나 다른 계정으로 로그인할 때 다시 지운다
};
const remember = (teamId: string) => {
  last = Promise.resolve(teamId);
  void AsyncStorage.setItem(LAST_KEY, teamId).catch(() => {});
};
/** 답을 못 받은 팀 만들기 — 이미 만들어졌을 수 있어, 다시 누르면 먼저 확인한다. known 은 방금 만든 팀이 아닌 것이 확실한 내 팀 */
let unsure: { known: string[] } | null = null;
/** 마지막으로 보여 준 후보 */
let shown: TeamMembership['team'][] = [];
/** 방금 만든 팀일 수도 있는 팀들. 서버에 요청 번호가 없어(docs/server-approval/07) 앱은 다른 기기에서 만든 팀과 가릴 수 없다 — 사용자에게 묻는다 */
export class MaybeMadeError extends Error {
  made: TeamMembership['team'][];
  constructor(made: TeamMembership['team'][]) {
    super('그사이 만들어진 팀이 있어요');
    this.made = made;
  }
}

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

/** 방금 만들거나 들어간 팀을 연다. 목록을 못 읽으면 연결된 뒤 다시 읽을 때 이 팀이 열린다 */
async function enter(teamId: string) {
  remember(teamId);
  clearInvite(); // 다 쓴 초대. 팀을 열기 전에 지워야 앱에 들어서자마자 참여 화면이 또 뜨지 않는다
  await useTeamStore.getState().loadMemberships();
  useTeamStore.getState().openTeam(teamId);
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
      const [memberships, wanted] = await Promise.all([fetchMyMemberships(), lastTeam()]);
      if (seq !== membershipSeq) return;
      const current = memberships.find((m) => isActiveTeam(m.team.id)); // 다시 읽어도 보던 팀 그대로
      set({ memberships, activeTeam: current ?? memberships.find((m) => m.team.id === wanted) ?? memberships[0] ?? null, loaded: true, membershipsFailed: false });
      if (wanted && !memberships.some((m) => m.team.id === wanted) && (await lastTeam()) === wanted) forgetLast(); // 앞사람의 것이거나 나간 팀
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
  createTeam: async (name, sport, region, picked) => {
    // 내가 만든 팀 가운데 그 전부터 있던 것을 뺀 나머지. 초대로 들어간 팀은 만든 사람이 달라 빠진다
    const made = async () => {
      const me = useAuthStore.getState().session?.user.id;
      return (await fetchMyMemberships()).filter((m) => m.role === 'admin' && m.team.created_by === me && !unsure?.known.includes(m.team.id)).map((m) => m.team);
    };
    const lost = new Error('연결이 끊겨 팀이 만들어졌는지 확인하지 못했어요. 연결되면 다시 눌러 주세요. 두 번 만들어지지 않게 먼저 확인할게요');
    if (picked && picked !== 'new') {
      const saved = !region || !!shown.find((t) => t.id === picked)?.home_place_name || (await updateTeamHomeLocationRequest(picked, region).then(() => true, () => false)); // 이미 정한 지역은 덮지 않는다
      unsure = null;
      await enter(picked);
      return saved;
    }
    if (unsure && picked !== 'new') {
      const found = await made().catch(() => { throw lost; });
      if (found.length) throw new MaybeMadeError((shown = found));
    }
    // 목록을 못 읽었으면 '그 전부터 있던 팀'을 모른다 — 비워 두면 답을 못 받았을 때 내 팀을 모두 보여 준다
    const known = [...(unsure?.known ?? (get().loaded && !get().membershipsFailed ? get().memberships.map((m) => m.team.id) : [])), ...(picked === 'new' ? shown.map((t) => t.id) : [])];
    let id: string;
    try {
      id = await createTeamRequest(name, sport);
    } catch (err) {
      const { code, message = '' } = err as { code?: string; message?: string };
      if (code || /[가-힣]/.test(message)) throw err; // 서버가 거절했거나 보내지 않았다 — 만들어지지 않았다
      unsure = { known };
      const found = await made().catch(() => []);
      throw found.length ? new MaybeMadeError((shown = found)) : lost;
    }
    unsure = null;
    const saved = !region || (await updateTeamHomeLocationRequest(id, region).then(() => true, () => false));
    await enter(id);
    return saved;
  },
  joinTeam: async (inviteCode) => {
    const id = await joinTeamByInviteRequest(inviteCode);
    const already = get().memberships.some((m) => m.team.id === id);
    await enter(id);
    return already;
  },
  openTeam: (teamId) => {
    const next = get().memberships.find((m) => m.team.id === teamId);
    if (!next || isActiveTeam(teamId)) return;
    remember(teamId);
    set({ activeTeam: next });
    void readMembers(true);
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
  updateMemberLevel: async (teamMemberId, captain) => {
    await updateMemberLevelRequest(teamMemberId, captain);
    const level = get().members.find((m) => m.id === teamMemberId)?.level;
    if (level) patchMember(teamMemberId, { level: { ...level, captain } }); // 그사이 팀원이 됐으면 비워진 채로 둔다
  },
  setKeeper: async (teamMemberId, on) => {
    const position = on ? sportOf(get().activeTeam?.team).keeper : null;
    await updateMemberPositionRequest(teamMemberId, position);
    patchMember(teamMemberId, { position });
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
    unsure = null;
    forgetLast(); // 나간 사람이 보던 팀을 기기에 남기지 않는다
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
  if (activeTeam?.role !== 'admin' && members.some((m) => m.skillTag || m.level)) useTeamStore.setState({ members: members.map((m) => ({ ...m, skillTag: null, level: undefined })) });
});
