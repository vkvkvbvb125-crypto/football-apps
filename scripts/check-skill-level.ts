// 실력 레벨 설계안 점검: node scripts/check-skill-level.ts   (--print 를 붙이면 문서에 넣는 표를 찍는다)
// 문서(docs/skill-level/design.md)의 예시 숫자가 이 계산과 같은지, 출시 앱이 이 기능을 부르지 않는지도 본다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shuffle, splitTeams } from '../src/features/assignment/utils/splitTeams.ts';
import { balanceTeams, gapOf, levelOf, skillScore, teamAverages, type Placed, type Player, type SkillInput } from '../src/features/skill/skillLevel.ts';
import { SAMPLE, TEAM_POINTS, resultOf, rosterOf } from './skill-preview/sample.ts';

const near = (a: number, b: number, why: string) => assert.ok(Math.abs(a - b) < 1e-6, `${why}: ${a} ≠ ${b}`);
const empty: SkillInput = { self: null, captain: null, peers: [], matches: [] };
const five = (value: number, daysAgo = 1) => Array.from({ length: 5 }, () => ({ value, daysAgo }));
const played = (n: number, points = 0, result: 'win' | null = null, daysAgo = 1) => Array.from({ length: n }, () => ({ daysAgo, points, result }));
const of = (p: Partial<SkillInput>, points = 1) => skillScore({ ...empty, ...p }, points);

// 기준값: 팀장 > 본인 > 3
assert.deepEqual([of({}).next, of({ self: 2 }).next, of({ self: 2, captain: 4 }).next], [3, 2, 4]);
// 최소 자료: 4명·4경기까지는 아무것도 움직이지 않는다
assert.equal(of({ self: 2, peers: five(5).slice(1), matches: played(4, 9, 'win') }).next, 2);
assert.equal(of({ self: 2, peers: five(5).slice(1) }).peer, null);
// 5명이면 절반만 믿는다: 2 + 0.5 × 0.5 × 3 = 2.75, 한 번에는 0.3
near(of({ self: 2, peers: five(5) }).target, 2.75, '5명');
near(of({ self: 2, peers: five(5) }).next, 2.3, '한 번 0.3');
near(of({ self: 2, now: 2.7, peers: five(5) }).next, 2.8, '목표를 넘지 않음');
near(of({ captain: 2, peers: five(5) }).target, 2.45, '팀장이 정하면 평가 몫 30%');
// 오래된 자료
assert.equal(of({ self: 2, peers: five(5, 181), matches: played(20, 9, 'win', 181) }).next, 2);
assert.deepEqual([of({ matches: played(9, 0, null, 91) }).record, of({ matches: played(10, 0, null, 91) }).record], [null, 0]);
// 담합: 다섯 중 둘이 1점을 줘도 가운데 값은 그대로
assert.equal(of({ self: 4, peers: [...five(4).slice(2), ...five(1).slice(3)] }).next, 4);
// 득점은 올리기만 하고 골키퍼는 보지 않는다. 기록만으로는 최대 0.3
assert.equal(of({ captain: 3, matches: played(10, 0) }).next, 3);
assert.equal(of({ captain: 3, goalkeeper: true, matches: played(10, 9) }).next, 3);
assert.ok(of({ captain: 3, matches: played(40, 9, 'win') }).target <= 3.3 + 1e-9);
// 고정, 1~5 범위
assert.equal(of({ captain: 3, now: 3.2, locked: true, peers: five(5) }).next, 3.2);
assert.equal(of({ captain: 5, peers: five(5), matches: played(20, 9, 'win') }).next, 5);

// ── 팀 나누기 비교 ── 난수를 고정해 늘 같은 숫자
let seed = 7;
Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const current = (ps: Player[], labels: string[]): Placed => {
  const tag = (p: Player) => (levelOf(p.score) >= 4 ? '상' : levelOf(p.score) === 3 ? '중' : '하');
  const of = (t: string) => shuffle(ps.filter((p) => tag(p) === t).map((p) => p.id));
  return splitTeams({ 상: of('상'), 중: of('중'), 하: of('하'), 미지정: [] }, labels);
};
const TIMES = 2000;
const f1 = (n: number) => n.toFixed(1), f2 = (n: number) => n.toFixed(2);
const compare = ([10, 11, 15] as const).map((n) => {
  const ps = rosterOf(n);
  const labels = n === 15 ? ['A', 'B', 'C'] : ['A', 'B'];
  const keepers = new Set(ps.filter((p) => p.goalkeeper).map((p) => p.id));
  const run = (how: typeof current) => {
    let gap = 0, most = 0, sum = 0, first = 0, apart = 0;
    const kinds = new Set<string>();
    for (let i = 0; i < TIMES; i++) {
      const placed = how(ps, labels);
      const t = teamAverages(ps, placed, labels);
      const g = gapOf(t), counts = t.map((x) => x.count);
      assert.equal(new Set(placed.map((x) => x.teamMemberId)).size, n);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
      gap += g / TIMES; most = Math.max(most, g); sum += (Math.max(...t.map((x) => x.total)) - Math.min(...t.map((x) => x.total))) / TIMES;
      if (t.slice(1).every((x) => t[0].average > x.average + 1e-9)) first++;
      if (new Set(placed.filter((x) => keepers.has(x.teamMemberId)).map((x) => x.groupLabel)).size === keepers.size) apart++;
      kinds.add(placed.map((x) => x.teamMemberId + x.groupLabel).sort().join());
    }
    return { gap, most, sum, first: Math.round((first / TIMES) * 100), apart: Math.round((apart / TIMES) * 100), kinds: kinds.size, one: teamAverages(ps, how(ps, labels), labels) };
  };
  return { n, labels, before: run(current), after: run(balanceTeams) };
});
for (const c of compare) {
  assert.ok(c.after.most <= 0.2 + 1e-9, `${c.n}명: 새 방식 최대 차이 ${c.after.most}`);
  assert.ok(c.after.gap < c.before.gap && c.after.apart === 100 && c.after.kinds > 20);
}

const signed = (n: number) => (n > 0.0049 ? '+' : n < -0.0049 ? '−' : '') + f2(Math.abs(n));
const rows = [
  ...SAMPLE.map((p) => { const r = resultOf(p.id); return `| ${p.name} | ${p.note} | ${f1(r.base)} (${p.captain ? '팀장' : p.self ? '본인' : '기본값'}) | ${r.peer === null ? `${r.answers}명, 안 씀` : `${f1(r.peer)} (${r.answers}명) → ${signed(r.peerMove)}`} | ${r.record === null ? `${f1(r.games)}경기, 안 씀` : `${signed(r.record)} (${f1(r.games)}경기) → ${signed(r.recordMove)}`} | ${f2(r.target)} | **${f1(r.next)}** · 레벨 ${r.level} |`; }),
  ...compare.flatMap((c) => ([['지금', c.before], ['새 방식', c.after]] as const).map(([k, r]) => `| ${c.n}명, ${c.labels.length}팀 | ${k} | ${f2(r.gap)} | ${f2(r.most)} | ${f1(r.sum)} | ${r.first}% | ${r.apart}% | ${r.kinds.toLocaleString('ko')} |`)),
  ...compare.flatMap((c) => ([['지금', c.before], ['새 방식', c.after]] as const).map(([k, r]) => `| ${c.n}명 | ${k} | ${r.one.map((t) => `${t.label} ${f1(t.total)} (${t.count}명, 평균 ${f2(t.average)})`).join(' · ')} | ${f1(Math.max(...r.one.map((t) => t.total)) - Math.min(...r.one.map((t) => t.total)))} | ${f2(gapOf(r.one))} |`)),
];
// 이서준이 목표까지 가는 길
const path3: number[] = [5];
for (let i = 0; i < 6; i++) path3.push(skillScore({ ...SAMPLE[2], now: path3.at(-1) }, TEAM_POINTS).next);
rows.push(path3.map(f1).join(' → '));

const root = path.resolve(import.meta.dirname, '..');
if (process.argv.includes('--print')) console.log(rows.join('\n'));
else {
  const doc = fs.readFileSync(path.join(root, 'docs/skill-level/design.md'), 'utf8');
  for (const r of rows) assert.ok(doc.includes(r), `문서의 숫자가 계산과 다르다. 이 줄이 있어야 한다:\n${r}`);
}

// 출시 앱에서 보이지 않는다: 이 폴더 밖의 앱 코드가 부르지 않는다
const files = (fs.readdirSync(path.join(root, 'src'), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/^features[\\/]skill[\\/]/.test(f)).map((f) => `src/${f}`);
for (const f of [...files, 'App.tsx', 'index.ts']) assert.ok(!/features\/skill\/|\/skill\/|skill-preview/.test(fs.readFileSync(path.join(root, f), 'utf8')), `${f} 가 시안을 부른다`);
console.log('skill level ok');
