import { changedRows } from '../../../lib/changedRows';
import { afterId, readAll, readAllIn } from '../../../lib/readAll';
import { supabase } from '../../../lib/supabase';
import type { AttendanceStatus, Database } from '../../../types/database';
import { VOTE_CLOSED } from '../utils/voteDeadline';

type MatchRow = Database['public']['Tables']['matches']['Row'];
type VoteRow = Database['public']['Tables']['attendance_votes']['Row'];

export interface MatchWithVotes extends MatchRow {
  votes: VoteRow[];
}

export async function fetchMatches(teamId: string): Promise<MatchWithVotes[]> {
  const matches = await readAll((after, size) => afterId(supabase.from('matches').select('*', { count: 'exact' }).eq('team_id', teamId), after).order('id').limit(size));
  const votes = await readAllIn(matches.map((m) => m.id), (ids, after, size) => afterId(supabase.from('attendance_votes').select('*', { count: 'exact' }).in('match_id', ids), after).order('id').limit(size));
  return matches
    .sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date))
    .map((m) => ({ ...m, votes: votes.filter((v) => v.match_id === m.id) }));
}

export interface CreateMatchInput {
  teamId: string;
  matchDate: string;
  location: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  placeCategory: string | null;
  voteDeadline: string | null;
  quarterMinutes: number;
  createdBy: string;
  locationPending?: boolean;
  capacity?: number;
  /** 대외전이면 상대 팀명 필수 */
  opponentName?: string | null;
}

/** 만든 경기 id 를 돌려준다 (예약 기록을 바로 붙일 때 사용) */
export async function createMatch(input: CreateMatchInput): Promise<string> {
  const { data, error } = await supabase.from('matches').insert({
    team_id: input.teamId,
    match_date: input.matchDate,
    location: input.location || null,
    address: input.address,
    latitude: input.latitude,
    longitude: input.longitude,
    place_category: input.placeCategory,
    vote_deadline: input.voteDeadline,
    quarter_minutes: input.quarterMinutes,
    created_by: input.createdBy,
    location_pending: input.locationPending ?? false,
    capacity: input.capacity,
    // 자체전은 기본값(intra)에 맡긴다 — match_type 마이그레이션 전 서버에서도 자체전 생성은 그대로 되게
    ...(input.opponentName ? { match_type: 'external' as const, opponent_name: input.opponentName } : {}),
  }).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function castVote(matchId: string, teamMemberId: string, status: AttendanceStatus) {
  const { error, status: http } = await supabase
    .from('attendance_votes')
    .upsert({ match_id: matchId, team_member_id: teamMemberId, status }, { onConflict: 'match_id,team_member_id' });
  if (error) throw http === 403 ? new Error(VOTE_CLOSED) : error;
}

export interface UpdateMatchInput {
  matchDate: string;
  location: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  placeCategory: string | null;
  voteDeadline: string | null;
  quarterMinutes: number;
  locationPending: boolean;
  /** 유형이나 상대 팀을 바꿨을 때만 보낸다 — match_type 마이그레이션 전 서버에서도 나머지 수정은 되게 */
  matchTypeChanged: boolean;
  opponentName: string | null;
}

export async function updateMatch(matchId: string, input: UpdateMatchInput) {
  const { error } = await supabase
    .from('matches')
    .update({
      match_date: input.matchDate,
      location: input.location || null,
      address: input.address,
      latitude: input.latitude,
      longitude: input.longitude,
      place_category: input.placeCategory,
      vote_deadline: input.voteDeadline,
      quarter_minutes: input.quarterMinutes,
      location_pending: input.locationPending,
      ...(input.matchTypeChanged ? { match_type: input.opponentName ? ('external' as const) : ('intra' as const), opponent_name: input.opponentName } : {}),
    })
    .eq('id', matchId);
  if (error) throw error;
}

export type CancelledMatch = Pick<MatchRow, 'match_date' | 'location' | 'location_pending' | 'status'>;

/** 이 요청이 지운 경기의 마지막 모습. null = 지운 것이 없다(이미 취소됐거나 팀장이 아니게 됨) — 취소 알림이 두 번 가지 않게 구분한다 */
export async function deleteMatch(matchId: string): Promise<CancelledMatch | null> {
  const { data, error } = await supabase.from('matches').delete().eq('id', matchId).select('match_date, location, location_pending, status');
  if (error) throw error;
  return data?.[0] ?? null;
}

export async function updateMatchTeamCount(matchId: string, teamCount: number) {
  const { error } = await supabase.from('matches').update({ team_count: teamCount }).eq('id', matchId);
  if (error) throw error;
}

export async function updateMatchStatus(matchId: string, status: Database['public']['Tables']['matches']['Row']['status']) {
  await changedRows(supabase.from('matches').update({ status }).eq('id', matchId).select('id')); // 팀장이 아니게 됐으면 0행
}
