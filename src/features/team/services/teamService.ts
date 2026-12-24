import { changedRows } from '../../../lib/changedRows';
import { supabase } from '../../../lib/supabase';
import type { Database } from '../../../types/database';
import type { Sport } from '../../../lib/sport';

type TeamMemberRow = Database['public']['Tables']['team_members']['Row'];
type TeamRow = Database['public']['Tables']['teams']['Row'];

export interface TeamMembership {
  membershipId: string;
  role: TeamMemberRow['role'];
  team: TeamRow;
}

export async function fetchMyMemberships(): Promise<TeamMembership[]> {
  // RLS(team_members_select)는 "내 팀의 모든 멤버"를 보여주므로 반드시 내 user_id로 거른다.
  // 거르지 않으면 가장 먼저 가입한 사람(보통 팀장)의 행이 내 멤버십으로 잡혀 일반 멤버가 팀장으로 보인다.
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return [];
  const { data: memberships, error } = await supabase
    .from('team_members')
    .select('*')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true });
  if (error) throw error;
  if (!memberships || memberships.length === 0) return [];

  const teamIds = memberships.map((m) => m.team_id);
  const { data: teams, error: teamsError } = await supabase.from('teams').select('*').in('id', teamIds);
  if (teamsError) throw teamsError;

  const teamsById = new Map((teams ?? []).map((t) => [t.id, t]));
  return memberships
    .map((m) => {
      const team = teamsById.get(m.team_id);
      if (!team) return null;
      return { membershipId: m.id, role: m.role, team };
    })
    .filter((m): m is TeamMembership => m !== null);
}

export async function createTeam(name: string, sport: Sport) {
  const { data, error } = await supabase.rpc('create_team', { p_name: name, p_sport: sport });
  if (error) throw error;
  return data;
}

export async function joinTeamByInvite(inviteCode: string) {
  const { data, error } = await supabase.rpc('join_team_by_invite', { p_invite_code: inviteCode });
  // 가입하는 사이 팀장이 계정을 지워 팀이 삭제되면 FK 오류(23503)
  if (error?.code === '23503') throw new Error('방금 삭제된 팀이에요. 초대한 분에게 확인해주세요.');
  if (error) throw error;
  if (!data) throw new Error('초대코드가 올바르지 않아요. 다시 확인해주세요.');
  return data;
}

export interface TeamMemberWithProfile {
  id: string;
  userId: string;
  role: TeamMemberRow['role'];
  skillTag: TeamMemberRow['skill_tag'];
  /** team_members.position (자유 텍스트, 비어 있을 수 있음) */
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

export async function fetchTeamMembers(teamId: string): Promise<TeamMemberWithProfile[]> {
  const { data: members, error } = await supabase.from('team_members').select('*').eq('team_id', teamId);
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
      skillTag: m.skill_tag,
      position: m.position ?? null,
      displayName: profile?.display_name ?? '멤버',
      avatarUrl: profile?.avatar_url ?? null,
    };
  });
}

export async function updateMemberSkillTag(teamMemberId: string, skillTag: TeamMemberRow['skill_tag']) {
  await changedRows(supabase.from('team_members').update({ skill_tag: skillTag }).eq('id', teamMemberId).select('id'));
}

export async function updateMemberRole(teamMemberId: string, role: TeamMemberRow['role']) {
  await changedRows(supabase.from('team_members').update({ role }).eq('id', teamMemberId).select('id'));
}

export async function removeMember(teamMemberId: string) {
  await changedRows(supabase.from('team_members').delete().eq('id', teamMemberId).select('id'));
}
