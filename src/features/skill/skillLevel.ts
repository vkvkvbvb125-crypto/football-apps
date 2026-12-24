// 실력 레벨 계산과 균형 팀 나누기 — 설계안(docs/skill-level/design.md)의 순수 함수.
// 첫 출시가 쓰는 것은 본인·팀장 레벨(scoreOf)과 균형 나누기(balanceTeams)뿐. 평가·경기 기록을 넣는 skillScore 는 아직 앱이 부르지 않는다.
// 점검: node scripts/check-skill-level.ts
import { isKeeper } from '../../lib/sport.ts';
import type { TeamMemberWithProfile } from '../team/services/teamService';
import { shuffle, splitTeams } from '../assignment/utils/splitTeams.ts';

export const LEVELS = [
  { name: '시작', about: '규칙과 자리를 배우는 중이에요' },
  { name: '적응', about: '짧은 패스를 주고받고, 알려 준 자리를 지켜요' },
  { name: '기본', about: '스스로 자리를 잡고 패스로 경기를 풀어요' },
  { name: '주도', about: '압박을 받아도 공을 지키고 기회를 만들어요' },
  { name: '에이스', about: '어느 자리에서나 경기 흐름을 바꿔요' },
] as const;

export const RULES = {
  /** 본인 신고도 팀장 결정도 없을 때 */
  fallback: 3,
  /** 자료가 다 찼을 때의 몫. 나머지는 기준값 몫이다 */
  peerShare: { captain: 0.3, self: 0.5 },
  recordShare: 0.2,
  /** 이만큼 모여야 반영하고, full 이면 제 몫을 다 쓴다 (답한 사람 수 · 최근 정도를 곱한 경기 수) */
  min: 5,
  full: 10,
  /** 경기 기록이 기준값에서 벗어날 수 있는 폭 */
  recordRange: 1.5,
  /** 한 달에 한 번, 한 번에 움직이는 최대 폭 */
  maxStep: 0.3,
  /** 팀 평균 차이가 이 이하면 비슷한 것으로 본다 */
  even: 0.2,
} as const;

export interface SkillInput {
  self: number | null;
  /** 팀장이 직접 고른 레벨 */
  captain: number | null;
  /** 지금 쓰는 점수. 없으면 기준값 */
  now?: number | null;
  /** 팀장이 고정함 */
  locked?: boolean;
  goalkeeper?: boolean;
  /** 답한 사람마다 가장 최근 답 하나 */
  peers: { daysAgo: number; value: number }[];
  /** 정원 안에서 참석한 끝난 경기. points = 득점 + 도움, result 는 두 팀 자체전에만 있다 */
  matches: { daysAgo: number; points: number; result: 'win' | 'draw' | 'loss' | null }[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round1 = (v: number) => Math.round(v * 10 + 1e-9) / 10;
/** 최근 90일은 그대로, 180일까지 절반, 그 뒤는 쓰지 않는다 */
const freshness = (daysAgo: number) => (daysAgo <= 90 ? 1 : daysAgo <= 180 ? 0.5 : 0);
const trust = (n: number) => (n < RULES.min ? 0 : Math.min(1, n / RULES.full));

export const levelOf = (score: number) => clamp(Math.round(score), 1, 5);

/** teamPoints = 팀 필드 선수의 한 경기 평균 득점+도움 */
export function skillScore(p: SkillInput, teamPoints: number) {
  const base = p.captain ?? p.self ?? RULES.fallback;
  const now = p.now ?? base;

  const answers = p.peers.filter((a) => a.daysAgo <= 180).map((a) => a.value).sort((a, b) => a - b);
  const mid = answers.length / 2;
  const peerTrust = trust(answers.length);
  const peer = peerTrust ? (answers[Math.ceil(mid) - 1] + answers[Math.floor(mid)]) / 2 : null;

  const sum = (pick: (m: SkillInput['matches'][number]) => number) => p.matches.reduce((n, m) => n + pick(m) * freshness(m.daysAgo), 0);
  const games = sum(() => 1);
  const recordTrust = trust(games);
  // 득점은 올리기만 한다. 골키퍼는 보지 않는다
  const goal = p.goalkeeper || !teamPoints || !games ? 0 : clamp((sum((m) => m.points) / games / teamPoints - 1) / 2, 0, 1);
  // 승률은 '5승 5패'를 미리 섞어 적은 경기에 크게 흔들리지 않게 한다
  const decided = sum((m) => (m.result ? 1 : 0));
  const win = clamp(4 * ((sum((m) => (m.result === 'win' ? 1 : m.result === 'draw' ? 0.5 : 0)) + 5) / (decided + 10) - 0.5), -1, 1);
  const record = recordTrust ? clamp(goal + win, -RULES.recordRange, RULES.recordRange) : null;

  const peerMove = peer === null ? 0 : RULES.peerShare[p.captain === null ? 'self' : 'captain'] * peerTrust * (peer - base);
  const recordMove = record === null ? 0 : RULES.recordShare * recordTrust * record;
  const target = clamp(base + peerMove + recordMove, 1, 5);
  const next = p.locked ? now : round1(now + clamp(target - now, -RULES.maxStep, RULES.maxStep));
  return { base, now, games, answers: answers.length, peer, goal, win, record, peerMove, recordMove, target, next, level: levelOf(next) };
}

export interface Player { id: string; score: number; goalkeeper?: boolean }
type Rated = Pick<TeamMemberWithProfile, 'id' | 'skillTag' | 'level' | 'position'>;
/** 예전 상·중·하를 다섯 단계로 (docs/server-approval/12 가 옮기는 값과 같다) */
const TAG_SCORE = { 상: 4, 중: 3, 하: 2 } as const;
/** 팀장이 정한 레벨 > 본인이 고른 레벨. 아무도 고르지 않았으면 null */
export const scoreOf = (m: Rated | undefined) => m?.level?.captain ?? m?.level?.self ?? (m?.skillTag ? TAG_SCORE[m.skillTag] : null);
export const playerOf = (id: string, members: Rated[]): Player => {
  const m = members.find((x) => x.id === id);
  return { id, score: scoreOf(m) ?? RULES.fallback, goalkeeper: isKeeper(m?.position) };
};
export type Placed = { teamMemberId: string; groupLabel: string }[];

export function teamAverages(players: Player[], placed: Placed, labels: string[]) {
  const score = new Map(players.map((p) => [p.id, p.score]));
  return labels.map((g) => {
    const team = placed.filter((x) => x.groupLabel === g);
    const total = team.reduce((n, x) => n + score.get(x.teamMemberId)!, 0);
    return { label: g, count: team.length, total: round1(total), average: team.length ? total / team.length : 0 };
  });
}
export const gapOf = (teams: { average: number }[]) => Math.max(...teams.map((t) => t.average)) - Math.min(...teams.map((t) => t.average));

/** 지금의 splitTeams 로 나눈 뒤, 평균이 비슷해질 때까지 두 명씩 맞바꾼다. 인원은 바뀌지 않고 골키퍼는 골키퍼끼리만 바꾼다 */
export function balanceTeams(players: Player[], labels: string[]): Placed {
  const ids = (list: Player[]) => shuffle(list).sort((a, b) => levelOf(b.score) - levelOf(a.score)).map((p) => p.id);
  const placed = splitTeams({ 상: ids(players.filter((p) => p.goalkeeper)), 중: ids(players.filter((p) => !p.goalkeeper)), 하: [], 미지정: [] }, shuffle(labels)); // 첫 편이 늘 센 사람부터 받지 않게 편 순서도 섞는다
  const keeper = new Set(players.filter((p) => p.goalkeeper).map((p) => p.id));
  const swap = (i: number, j: number) => ([placed[i].groupLabel, placed[j].groupLabel] = [placed[j].groupLabel, placed[i].groupLabel]);
  const uneven = () => { const t = teamAverages(players, placed, labels).map((x) => x.average); return t.reduce((n, a) => n + t.reduce((m, b) => m + (a - b) ** 2, 0), 0); };
  // ponytail: 한 번에 가장 좋은 맞바꾸기 하나씩(최대 55명) — 늘 최선은 아니다. 모자라면 여러 번 섞어 가장 고른 것을 고른다
  const even = () => gapOf(teamAverages(players, placed, labels)) <= RULES.even + 1e-9;
  while (!even()) {
    let best = { cost: uneven() - 1e-9, i: -1, j: -1 };
    const enough: [number, number][] = []; // 바꾸면 충분히 비슷해지는 짝 — 하나를 아무렇게나 골라 '다시 섞기'마다 다른 편이 나오게
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
      if (placed[i].groupLabel === placed[j].groupLabel || keeper.has(placed[i].teamMemberId) !== keeper.has(placed[j].teamMemberId)) continue;
      swap(i, j);
      const cost = uneven();
      if (cost < best.cost) best = { cost, i, j };
      if (even()) enough.push([i, j]);
      swap(i, j);
    }
    if (enough.length) { swap(...shuffle(enough)[0]); break; }
    if (best.i < 0) break;
    swap(best.i, best.j);
  }
  return placed;
}
