// 내 기록 계산 (시안 87·89) — 화면 두 곳이 같은 숫자를 쓴다. 점검: node scripts/check-my-records.ts
// 기준
//  · 내가 속한 모든 팀을 더한다.
//  · 끝난 경기만 센다(팀장이 종료했거나 시작 후 4시간). 취소한 경기는 서버에서 지워지므로 들어오지 않는다.
//  · 참여 = 정원 안 '참석'. 대기로 끝난 경기는 참여가 아니다.
//  · 득점·도움은 참여한 경기에서 내 이름으로 남은 것만. 자책골은 빼고, 기록을 저장할 수 없는 서버면 null(0 이 아니다).
//  · 달은 한국 시간으로 나눈다.
import { resolveCapacity, type VoteLike } from '../attendance/utils/capacity.ts';
import { goalSides, isMatchOver } from '../matchday/utils/matchday.ts';
import { kstFormat } from '../../lib/kst.ts';

export interface RecordMatch {
  id: string;
  team_id: string;
  match_date: string;
  status: 'open' | 'locked' | 'completed';
  location: string | null;
  team_count: number;
  match_type?: 'intra' | 'external';
  opponent_name?: string | null;
  capacity?: number | null;
  votes: VoteLike[];
}
export interface RecordGame {
  match_id: string;
  scores: { group_label: string; score: number }[];
  goals: { scorer_member_id: string | null; assist_member_id: string | null; is_own_goal: boolean }[];
}
export interface MyTeam { teamId: string; membershipId: string; capacity: number; joinedAt?: string }
export interface MyRecords {
  played: number;
  goals: number | null;
  assists: number | null;
  /** 이번 달 끝난 경기(내가 팀에 들어온 뒤)와 그중 내가 참여한 경기 */
  month: { played: number; total: number };
  /** 이번 달까지 여섯 달, 오래된 달부터 */
  months: { label: string; played: number }[];
  /** 최근 참여한 경기부터. score 는 두 편으로 나눠 점수를 남긴 경기에만 있다 */
  recent: { match: RecordMatch; score: string | null }[];
}

const monthOf = (iso: string) => kstFormat(new Date(iso)).slice(0, 7);

export function myRecords(teams: MyTeam[], matches: RecordMatch[], games: RecordGame[] | null, now = Date.now()): MyRecords {
  const teamOf = new Map(teams.map((t) => [t.teamId, t]));
  const over = matches.filter((m) => teamOf.has(m.team_id) && isMatchOver(m, now));
  const mine = over
    .filter((m) => {
      const t = teamOf.get(m.team_id)!;
      return resolveCapacity(m.votes, m.capacity ?? t.capacity, 0).confirmed.includes(t.membershipId);
    })
    .sort((a, b) => Date.parse(b.match_date) - Date.parse(a.match_date));

  const count = (key: 'scorer_member_id' | 'assist_member_id') =>
    games && mine.reduce((sum, m) => {
      const me = teamOf.get(m.team_id)!.membershipId;
      return sum + games.filter((g) => g.match_id === m.id).flatMap((g) => g.goals).filter((g) => !g.is_own_goal && g[key] === me).length;
    }, 0);

  const [y, mo] = kstFormat(new Date(now)).split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, mo - 6 + i, 1)).toISOString().slice(0, 7));
  const inMonth = (list: RecordMatch[], key: string) => list.filter((m) => monthOf(m.match_date) === key).length;

  return {
    played: mine.length,
    goals: count('scorer_member_id'),
    assists: count('assist_member_id'),
    month: { played: inMonth(mine, months[5]), total: inMonth(over.filter((m) => mine.includes(m) || m.match_date >= (teamOf.get(m.team_id)!.joinedAt ?? '')), months[5]) },
    months: months.map((key) => ({ label: `${Number(key.slice(5))}월`, played: inMonth(mine, key) })),
    recent: mine.map((match) => ({ match, score: scoreOf(match, games) })),
  };
}

function scoreOf(m: RecordMatch, games: RecordGame[] | null): string | null {
  const scores = (games ?? []).filter((g) => g.match_id === m.id).flatMap((g) => g.scores);
  const sides = goalSides(m);
  if (scores.length === 0 || sides.length !== 2) return null;
  return sides.map((s) => scores.filter((x) => x.group_label === s).reduce((n, x) => n + x.score, 0)).join(' : ');
}
