// 설계 문서 예시·미리보기에만 쓰는 가상의 팀원. 앱에는 들어가지 않는다.
import { skillScore, type Player, type SkillInput } from '../../src/features/skill/skillLevel.ts';

type Result = 'win' | 'draw' | 'loss' | null;
const peers = (...values: number[]) => values.map((value, i) => ({ value, daysAgo: 5 + i * 7 }));
/** 'WWDL' 처럼 한 글자가 한 경기(1주 간격). 득점+도움은 앞 경기부터 하나씩 나눠 담는다 */
const games = (results: string, points = 0, from = 5) =>
  [...results].map((r, i, all) => ({ daysAgo: from + i * 7, points: Math.floor(points / all.length) + (i < points % all.length ? 1 : 0), result: ({ W: 'win', D: 'draw', L: 'loss' } as Record<string, Result>)[r] ?? null }));

/** 팀 필드 선수의 한 경기 평균 득점+도움 */
export const TEAM_POINTS = 0.8;
export const SAMPLE: (SkillInput & { id: string; name: string; note: string })[] = [
  { id: 'm1', name: '김범준', note: '팀장이 고정', self: 3, captain: 3, locked: true, peers: peers(4, 4, 4, 3, 4, 4), matches: games('WWLWDLWW', 6) },
  { id: 'm2', name: '김민준', note: '골키퍼', self: 3, captain: 4, goalkeeper: true, peers: peers(4, 4, 5, 4, 5, 4), matches: games('LWLLWLDL') },
  { id: 'm3', name: '이서준', note: '본인 신고가 높음', self: 5, captain: null, peers: peers(3, 3, 4, 3, 2, 3, 3, 4, 3, 3), matches: games('LWLLDLWLLL', 6) },
  { id: 'm4', name: '최예준', note: '골이 많은 공격수', self: 3, captain: 3, peers: peers(4, 4, 3, 5, 4, 4, 4, 3), matches: games('WWLWWDWLWW', 20) },
  { id: 'm5', name: '강하준', note: '골 없는 수비수', self: 3, captain: null, peers: peers(4, 4, 3, 4, 5, 4), matches: games('WWLWLWDW') },
  { id: 'm6', name: '조현우', note: '오래 쉰 사람', self: null, captain: 4, peers: [], matches: [...games('WWL', 4, 100), ...games('WWWLWW', 9, 200)] },
  { id: 'm7', name: '박도윤', note: '자료가 적음', self: 2, captain: null, peers: peers(3, 3), matches: games('WL', 1) },
  { id: 'm8', name: '정지우', note: '기록만 있음', self: 2, captain: 2, peers: peers(2, 3), matches: games('LWDLWL', 3) },
  { id: 'm9', name: '윤서진', note: '아무것도 없음', self: null, captain: null, peers: [], matches: [] },
  { id: 'm10', name: '한승우', note: '골키퍼, 신고만', self: 2, captain: null, goalkeeper: true, peers: [], matches: games('L') },
];
export const resultOf = (id: string) => skillScore(SAMPLE.find((p) => p.id === id)!, TEAM_POINTS);

const roster: Player[] = SAMPLE.map((p) => ({ id: p.id, score: resultOf(p.id).next, goalkeeper: p.goalkeeper }));
const more: [string, number][] = [['임준우', 4.3], ['한도현', 3.6], ['오건우', 2.4], ['서우진', 1.0], ['남궁민', 3.2]];
export const EXTRA = more.map(([name, score], i) => ({ id: `m${11 + i}`, name, score }));
/** 문서의 비교 명단: 10명(두 팀) · 11명(홀수) · 15명(세 팀) */
export const rosterOf = (n: 10 | 11 | 15): Player[] => [...roster, ...EXTRA.slice(0, n - 10).map(({ id, score }) => ({ id, score }))];
