import { changedRows } from '../../../lib/changedRows';
import { afterId, readAll } from '../../../lib/readAll';
import { supabase } from '../../../lib/supabase';
import type { Database } from '../../../types/database';
import type { Sport } from '../../../lib/sport';

type TeamMemberRow = Database['public']['Tables']['team_members']['Row'];
type TeamRow = Database['public']['Tables']['teams']['Row'];

export interface TeamMembership {
  membershipId: string;
  role: TeamMemberRow['role'];
  /** 이 팀에 들어온 시각 */
  joinedAt?: string;
  team: Team;
}
/** 초대 코드는 팀장일 때만 들어 있다 */
export type Team = Omit<TeamRow, 'invite_code'> & { invite_code?: string };

// '*' 로 묻지 않는다 — 초대 코드(teams.invite_code)와 실력(team_members.skill_tag·skill_level)은 팀장만 받는다
const TEAM_COLUMNS = 'id, name, sport, home_place_name, home_address, home_latitude, home_longitude, created_by, created_at';
const MEMBER_COLUMNS = 'id, team_id, user_id, role, position, joined_at';
/** 서버가 칸 읽기를 막았다 — docs/server-approval/04 를 적용한 뒤에는 팀장 전용 함수로 받는다 */
const denied = (error: { code?: string } | null) => error?.code === '42501';
/** 서버에 그 함수가 아직 없다 */
const missing = (error: { code?: string } | null) => error?.code === 'PGRST202';

/** 내가 팀장인 팀들의 초대 코드. 못 읽어도 팀 화면은 열려야 하므로 던지지 않는다 */
async function fetchInviteCodes(teamIds: string[]): Promise<Map<string, string>> {
  if (teamIds.length === 0) return new Map();
  const { data, error } = await supabase.from('teams').select('id, invite_code').in('id', teamIds);
  if (!denied(error)) return new Map((data ?? []).map((t) => [t.id, t.invite_code]));
  const { data: codes } = await supabase.rpc('team_invite_codes');
  return new Map((codes ?? []).map((t) => [t.team_id, t.invite_code]));
}

export async function fetchMyMemberships(): Promise<TeamMembership[]> {
  // RLS(team_members_select)는 "내 팀의 모든 멤버"를 보여주므로 반드시 내 user_id로 거른다.
  // 거르지 않으면 가장 먼저 가입한 사람(보통 팀장)의 행이 내 멤버십으로 잡혀 일반 멤버가 팀장으로 보인다.
  const { data: auth, error: authError } = await supabase.auth.getSession();
  if (authError) throw authError; // 연결이 끊겨 로그인을 확인 못 한 것을 '팀 없음'으로 알지 않게
  const userId = auth.session?.user.id;
  if (!userId) return [];
  const { data: memberships, error } = await supabase
    .from('team_members')
    .select(MEMBER_COLUMNS)
    .eq('user_id', userId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  if (!memberships || memberships.length === 0) return [];

  const teamIds = memberships.map((m) => m.team_id);
  const codesAsked = fetchInviteCodes(memberships.filter((m) => m.role === 'admin').map((m) => m.team_id));
  let { data: teams, error: teamsError } = await supabase.from('teams').select(TEAM_COLUMNS).in('id', teamIds);
  // 종목 칸(20261219000300)이 아직 없는 서버
  if (teamsError?.code === '42703') ({ data: teams, error: teamsError } = await supabase.from('teams').select(TEAM_COLUMNS.replace(' sport,', '') as typeof TEAM_COLUMNS).in('id', teamIds));
  if (teamsError) throw teamsError;
  const codes = await codesAsked;

  const teamsById = new Map((teams ?? []).map((t) => [t.id, t]));
  return memberships
    .map((m): TeamMembership | null => {
      const team = teamsById.get(m.team_id);
      if (!team) return null;
      return { membershipId: m.id, role: m.role, joinedAt: m.joined_at, team: { ...team, invite_code: codes.get(team.id) } };
    })
    .filter((m): m is TeamMembership => m !== null);
}

/** 만든 팀의 번호. 팀과 팀장 자리는 서버 함수 하나(한 트랜잭션)가 함께 만든다 — 팀장 없는 팀은 남지 않는다 */
export async function createTeam(name: string, sport: Sport): Promise<string> {
  let { data, error } = await supabase.rpc('create_team', { p_name: name, p_sport: sport });
  // 종목(20261219000300)이 아직 없는 서버 — 풋살은 종목 없이 만들고, 축구는 풋살로 바꿔 만들지 않고 알린다
  if (missing(error)) {
    if (sport !== 'futsal') throw new Error('아직 축구팀은 만들 수 없어요. 준비되면 알려 드릴게요');
    ({ data, error } = await supabase.rpc('create_team', { p_name: name }));
  }
  if (error) throw error;
  return data!.id;
}

/** 들어간 팀의 번호. 이미 들어가 있어도 같은 답이 온다 */
export async function joinTeamByInvite(inviteCode: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_team_by_invite', { p_invite_code: inviteCode });
  // 가입하는 사이 팀장이 계정을 지워 팀이 삭제되면 FK 오류(23503)
  if (error?.code === '23503') throw new Error('방금 삭제된 팀이에요. 초대한 분에게 확인해 주세요');
  if (error) throw error;
  // 틀린 코드. 서버의 null 은 칸이 모두 빈 줄로 오기도 한다. 예전에 삭제된 팀의 코드도 서버에는 남지 않아 같은 답이다
  if (!data?.team_id) throw new Error('이 코드의 팀을 찾지 못했어요. 코드를 다시 확인해 주세요. 맞게 적었다면 삭제된 팀일 수 있으니 초대한 분에게 물어봐 주세요');
  return data.team_id;
}

export interface SkillLevels { self: number | null; captain: number | null }

export interface TeamMemberWithProfile {
  id: string;
  userId: string;
  role: TeamMemberRow['role'];
  /** 예전 상·중·하. 팀장일 때, 레벨 서버(docs/server-approval/12) 전에만 */
  skillTag: TeamMemberRow['skill_tag'];
  /** 다섯 단계 레벨 — 본인이 고른 것과 팀장이 정한 것. 팀장이고 레벨 서버가 있을 때만 */
  level?: SkillLevels;
  /** team_members.position (자유 텍스트, 비어 있을 수 있음). 골키퍼도 여기에 적는다 */
  position: string | null;
  displayName: string;
  avatarUrl: string | null;
}

export interface TeamHomeLocation {
  placeName: string;
  address: string;
  latitude: number;
  longitude: number;
}

export async function updateTeamHomeLocation(teamId: string, location: TeamHomeLocation) {
  await changedRows(
    supabase
      .from('teams')
      .update({
        home_place_name: location.placeName,
        home_address: location.address,
        home_latitude: location.latitude,
        home_longitude: location.longitude,
      })
      .eq('id', teamId)
      .select('id')
  );
}

export async function updateTeamName(teamId: string, name: string) {
  await changedRows(supabase.from('teams').update({ name }).eq('id', teamId).select('id'));
}

/** 팀원별 실력 — 팀장만 부른다. 레벨 서버가 없으면 상·중·하 */
async function fetchSkills(teamId: string): Promise<Map<string, Pick<TeamMemberWithProfile, 'skillTag' | 'level'>>> {
  const { data: levels, error: levelError } = await supabase.rpc('team_skills', { p_team_id: teamId });
  if (!missing(levelError)) {
    if (levelError) throw levelError;
    return new Map((levels ?? []).map((m) => [m.team_member_id, { skillTag: null, level: { self: m.self_level, captain: m.captain_level } }]));
  }
  const { data, error } = await supabase.from('team_members').select('id, skill_tag').eq('team_id', teamId);
  if (!denied(error)) {
    if (error) throw error;
    return new Map((data ?? []).map((m) => [m.id, { skillTag: m.skill_tag }]));
  }
  const { data: skills, error: skillError } = await supabase.rpc('team_member_skills', { p_team_id: teamId });
  if (skillError) throw skillError;
  return new Map((skills ?? []).map((m) => [m.team_member_id, { skillTag: m.skill_tag }]));
}

/** asAdmin 일 때만 실력을 함께 묻는다 */
export async function fetchTeamMembers(teamId: string, asAdmin: boolean): Promise<TeamMemberWithProfile[]> {
  const [{ data: members, error }, skills] = await Promise.all([
    supabase.from('team_members').select(MEMBER_COLUMNS).eq('team_id', teamId),
    asAdmin ? fetchSkills(teamId) : null,
  ]);
  if (error) throw error;
  if (!members || members.length === 0) return [];

  const userIds = members.map((m) => m.user_id);
  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, display_name, avatar_url') // push_token, kakao_id는 클라이언트에서 읽을 수 없음
    .in('id', userIds);
  if (profilesError) throw profilesError;

  const profilesById = new Map((profiles ?? []).map((p) => [p.id, p]));
  return members.map((m) => {
    const profile = profilesById.get(m.user_id);
    return {
      id: m.id,
      userId: m.user_id,
      role: m.role,
      skillTag: null,
      ...skills?.get(m.id),
      position: m.position ?? null,
      displayName: profile?.display_name ?? '멤버',
      avatarUrl: profile?.avatar_url ?? null,
    };
  });
}

export async function updateMemberSkillTag(teamMemberId: string, skillTag: TeamMemberRow['skill_tag']) {
  await changedRows(supabase.from('team_members').update({ skill_tag: skillTag }).eq('id', teamMemberId).select('id'));
}

/** 팀장이 레벨을 정한다. null 이면 본인이 고른 레벨로 돌아간다 */
export async function updateMemberLevel(teamMemberId: string, level: number | null) {
  const { error } = await supabase.rpc('set_member_skill', { p_member_id: teamMemberId, p_level: level });
  if (error) throw error;
}

export async function updateMemberPosition(teamMemberId: string, position: string | null) {
  await changedRows(supabase.from('team_members').update({ position }).eq('id', teamMemberId).select('id'));
}

export type MySkill = SkillLevels & { goalkeeper: boolean };
/** 이 팀에서의 내 레벨. 레벨 서버가 없으면 null — 본인 신고를 저장할 곳이 없으니 화면도 두지 않는다 */
export async function fetchMySkill(teamId: string): Promise<MySkill | null> {
  const { data, error } = await supabase.rpc('my_skill', { p_team_id: teamId });
  if (missing(error)) return null;
  if (error) throw error;
  const mine = data?.[0];
  return mine ? { self: mine.self_level, captain: mine.captain_level, goalkeeper: mine.goalkeeper } : null;
}
/** level 이 null 이면 골키퍼만 바꾼다 */
export async function saveMySkill(teamId: string, level: number | null, goalkeeper: boolean) {
  const { error } = await supabase.rpc('set_my_skill', { p_team_id: teamId, p_level: level, p_goalkeeper: goalkeeper });
  if (error) throw error;
}

export async function updateMemberRole(teamMemberId: string, role: TeamMemberRow['role']) {
  await changedRows(supabase.from('team_members').update({ role }).eq('id', teamMemberId).select('id'));
}

/**
 * 내보내면 이 사람의 정산 납부 행도 함께 지워진다(settlement_shares.team_member_id on delete cascade).
 * open = 끝나지 않은 정산에 있는 이 사람의 납부 기록(미납·확인 대기·확인 완료·면제 모두), past = 끝난 정산에 있어 함께 지워질 기록
 */
export async function fetchRemovalImpact(teamMemberId: string) {
  const rows = (await readAll((after, size) => afterId(supabase.from('settlement_shares').select('id, settlements ( status )' as '*', { count: 'exact' }).eq('team_member_id', teamMemberId), after).order('id').limit(size))) as unknown as { settlements: { status: string } | null }[];
  const past = rows.filter((r) => r.settlements?.status === 'done').length;
  return { open: rows.length - past, past }; // 상태를 모르는 것은 끝나지 않은 것으로 본다
}

export async function removeMember(teamMemberId: string) {
  await changedRows(supabase.from('team_members').delete().eq('id', teamMemberId).select('id'));
}
