import { create } from 'zustand';
import { sportOf } from '../../lib/sport';
import { supabase } from '../../lib/supabase';
import { isMissingTable } from '../matchday/services/matchdayService';
import { useTeamStore } from '../team/stores/teamStore';
import { myRecords, type MyRecords, type RecordGame, type RecordMatch } from './records';

const CHUNK = 40; // 경기 40개씩 — 주소가 너무 길어지거나 한 번에 받는 줄 수(1000)를 넘지 않게
const chunks = <T,>(list: T[]) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

async function fetchPast(teamIds: string[]): Promise<{ matches: RecordMatch[]; games: RecordGame[] | null }> {
  const { data, error } = await supabase.from('matches').select('*').in('team_id', teamIds).lt('match_date', new Date().toISOString()).order('match_date', { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  const parts = await Promise.all(chunks(rows.map((m) => m.id)).map(async (ids) => {
    const [votes, games] = await Promise.all([
      supabase.from('attendance_votes').select('match_id, team_member_id, status, updated_at').in('match_id', ids).eq('status', 'attend'),
      supabase.from('match_games').select('match_id, match_game_scores(group_label, score), match_goals(scorer_member_id, assist_member_id, is_own_goal)').in('match_id', ids),
    ]);
    if (votes.error) throw votes.error;
    if (games.error && !isMissingTable(games.error)) throw games.error;
    return { votes: votes.data ?? [], games: games.error ? null : (games.data ?? []) };
  }));
  const votes = parts.flatMap((p) => p.votes);
  return {
    matches: rows.map((m) => ({ ...m, match_date: new Date(m.match_date).toISOString(), votes: votes.filter((v) => v.match_id === m.id) })),
    games: parts.some((p) => !p.games) ? null : parts.flatMap((p) => p.games!).map((g) => ({ match_id: g.match_id, scores: g.match_game_scores, goals: g.match_goals })),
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
