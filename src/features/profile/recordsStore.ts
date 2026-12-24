import { create } from 'zustand';
import { sportOf } from '../../lib/sport';
import { afterId, readAll, readAllIn } from '../../lib/readAll';
import { supabase } from '../../lib/supabase';
import { isMissingTable } from '../matchday/services/matchdayService';
import { useTeamStore } from '../team/stores/teamStore';
import { myRecords, type MyRecords, type RecordGame, type RecordMatch } from './records';

async function fetchPast(teamIds: string[]): Promise<{ matches: RecordMatch[]; games: RecordGame[] | null }> {
  const now = new Date().toISOString();
  const rows = await readAll((after, size) => afterId(supabase.from('matches').select('*', { count: 'exact' }).in('team_id', teamIds).lt('match_date', now), after).order('id').limit(size));
  const ids = rows.map((m) => m.id);
  const [votes, games] = await Promise.all([
    readAllIn(ids, (some, after, size) => afterId(supabase.from('attendance_votes').select('id, match_id, team_member_id, status, updated_at', { count: 'exact' }).in('match_id', some).eq('status', 'attend'), after).order('id').limit(size)),
    readAllIn(ids, (some, after, size) => afterId(supabase.from('match_games').select('id, match_id, match_game_scores(group_label, score), match_goals(scorer_member_id, assist_member_id, is_own_goal)', { count: 'exact' }).in('match_id', some), after).order('id').limit(size))
      .catch((err) => { if (isMissingTable(err)) return null; throw err; }),
  ]);
  return {
    matches: rows.map((m) => ({ ...m, match_date: new Date(m.match_date).toISOString(), votes: votes.filter((v) => v.match_id === m.id) })),
    games: games && games.map((g) => ({ match_id: g.match_id, scores: g.match_game_scores, goals: g.match_goals })),
  };
}

interface RecordsState {
  /** 어느 멤버십들의 기록인지 — 계정이나 팀 구성이 바뀌면 이전 숫자를 보여 주지 않는다 */
  key: string;
  data: MyRecords | null;
  failed: boolean;
  load: () => Promise<void>;
}
let seq = 0;
export const useRecordsStore = create<RecordsState>((set, get) => ({
  key: '',
  data: null,
  failed: false,
  load: async () => {
    const { memberships } = useTeamStore.getState();
    const key = memberships.map((m) => m.membershipId).join();
    if (!key) return;
    const mine = ++seq;
    if (get().key !== key) set({ key, data: null, failed: false });
    try {
      const { matches, games } = await fetchPast(memberships.map((m) => m.team.id));
      const teams = memberships.map((m) => ({ teamId: m.team.id, membershipId: m.membershipId, capacity: sportOf(m.team).capacity, joinedAt: m.joinedAt && new Date(m.joinedAt).toISOString() }));
      if (mine === seq) set({ data: myRecords(teams, matches, games), failed: false });
    } catch {
      if (mine === seq) set({ failed: true }); // 이미 보던 숫자는 둔다
    }
  },
}));

// 로그아웃·계정 전환 때 늦게 온 이전 사람의 기록도 버린다
useTeamStore.subscribe((s, prev) => {
  if (s.memberships !== prev.memberships && s.memberships.map((m) => m.membershipId).join() !== useRecordsStore.getState().key) {
    seq++;
    useRecordsStore.setState({ key: '', data: null, failed: false });
  }
});
