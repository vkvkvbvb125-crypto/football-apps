import { afterId, readAllIn } from '../../../lib/readAll';
import { supabase } from '../../../lib/supabase';
import type { Database } from '../../../types/database';

type AssignmentRow = Database['public']['Tables']['team_assignments']['Row'];

export async function fetchAssignments(matchIds: string[]): Promise<AssignmentRow[]> {
  return readAllIn(matchIds, (ids, after, size) => afterId(supabase.from('team_assignments').select('*', { count: 'exact' }).in('match_id', ids), after).order('id').limit(size));
}

export async function saveAssignments(
  matchId: string,
  assignments: { teamMemberId: string; groupLabel: string }[]
) {
  if (assignments.length === 0) return;
  await placeMembers(matchId, assignments);
  // 새 편성에 없는 사람(참석을 취소한 사람)만 뺀다 — 먼저 다 지우면 저장이 끊겼을 때 편성이 통째로 사라진다
  const { error } = await supabase.from('team_assignments').delete().eq('match_id', matchId).not('team_member_id', 'in', `(${assignments.map((a) => a.teamMemberId).join()})`);
  if (error) throw error;
}

/** 여러 명을 한 요청으로 옮긴다 — 자리를 맞바꿀 때 한 명만 옮겨지는 일이 없게 */
export async function placeMembers(matchId: string, assignments: { teamMemberId: string; groupLabel: string }[]) {
  const { error } = await supabase
    .from('team_assignments')
    .upsert(
      assignments.map((a) => ({ match_id: matchId, team_member_id: a.teamMemberId, group_label: a.groupLabel })),
      { onConflict: 'match_id,team_member_id' }
    );
  if (error) throw error;
}

export function groupLabelsFor(teamCount: number): string[] {
  return Array.from({ length: teamCount }, (_, i) => String.fromCharCode(65 + i));
}
