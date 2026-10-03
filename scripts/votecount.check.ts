/*
  집계가 **나간 사람의 투표**를 세지 않는가.

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  2026-09-19에 **같은 화면에 한 경기의 숫자가 둘**로 나왔다. Demo FC의 9/25
  예정 경기에서 kdtest3가 팀을 나간 뒤:

      홈 카드      참석 1 / 정원 12명 · 참석 1 · 미정 0 · 불참 0
      명단 시트    전체 1 · 참석 0 · 불참 0 · 미투표 1

  참석 명단(`rosterMembers`)은 **예정이면 현재 멤버만** 돌도록 고쳐져 있었는데,
  `resolveCapacity`를 부르는 세 자리는 `match.votes`를 **원본 그대로** 넘겼다.
  소프트 삭제로 바꿀 때 명단만 고치고 집계를 안 따라 고친 것이다.

  ⚠ **둘 다 그럴듯해서 눈으로는 안 갈린다.** 「참석 1」과 「참석 0」이 한 화면에
    같이 떠 있어야 보인다. 실제로 그 스크린샷을 찍고서야 알았다.

  ⚠ **오류가 안 난다.** 나간 사람이 없는 팀에서는 두 값이 같다 — 시험 계정으로
    만든 팀에서는 영원히 안 보인다.

  ── 이 검사가 보는 것 ─────────────────────────────────────────────
  `resolveCapacity(` 의 **첫 인자**가 `countableVotes(`로 시작하는가.
  아니면 FAIL — 원본 votes를 넘긴 것이다.

  ⚠ 못 보는 것: `countableVotes`에 **틀린 activeIds**를 넘기는 것. 그건 타입이
    같아서 여기서 못 가른다. 집합의 출처는 `members`(team_members_active 뷰)여야
    하고, 그건 `memberview.check.ts`가 다른 각도에서 붙든다.
*/
import { code } from './lib/anchor';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

const walk = (d: string, out: string[] = []): string[] => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) {
      if (!p.includes('__tests__')) walk(p, out);
    } else if (/\.tsx?$/.test(n)) out.push(p);
  }
  return out;
};

const files = walk('src');
assert.ok(files.length > 50, `src를 못 훑었다(${files.length}개) — 경로가 바뀌었나`);

const bad: string[] = [];
let calls = 0;

for (const file of files) {
  /* 정의 파일 자신은 건너뛴다 — 거기 있는 것은 호출이 아니라 선언이다 */
  if (file.endsWith(`utils${sep}capacity.ts`)) continue;
  const src = code(file);

  for (let at = src.indexOf('resolveCapacity('); at !== -1; at = src.indexOf('resolveCapacity(', at + 1)) {
    /* import 줄의 이름은 호출이 아니다 */
    const lineStart = src.lastIndexOf('\n', at) + 1;
    const line = src.slice(lineStart, src.indexOf('\n', at));
    if (/^\s*import\s/.test(line)) continue;

    calls += 1;
    /* 여는 괄호 뒤의 첫 토큰. 줄바꿈·공백을 건너뛴다 */
    const rest = src.slice(at + 'resolveCapacity('.length).replace(/^[\s\r\n]+/, '');
    if (!rest.startsWith('countableVotes(')) {
      const lineNo = src.slice(0, at).split('\n').length;
      bad.push(`${file.split(sep).join('/')}:${lineNo}  첫 인자가 «${rest.slice(0, 40).split('\n')[0]}»`);
    }
  }
}

assert.ok(calls >= 3, `resolveCapacity 호출을 ${calls}개밖에 못 찾았다 — 이름이 바뀌었으면 이 검사도 고쳐라`);
assert.deepEqual(
  bad,
  [],
  `resolveCapacity에 원본 votes를 넘기는 곳이 있다 — 나간 사람의 투표가 집계에 섞여 ` +
    `같은 경기에 홈과 명단 시트가 **다른 숫자**를 낸다. ` +
    `countableVotes(match, activeIds)로 감싸라:\n  ${bad.join('\n  ')}`
);

/*
  ── ② 「`resolveCapacity`를 **안 부르는** 자리」 ─────────────────────────
  ①은 「부르는 곧」만 본다. 2026-10-03에 나온 결함은 그 밖에 있었다 —
  명단 시트가 `resolveCapacity`를 **안 부르고** 제가 `members.filter(attend).length`를
  세서 정원과 나란히 적었다:

      명단 시트   참석 7 / 정원 6명      ← 날것
      경기 카드   참석 6 · 정원 6명      ← 상한

  투표는 정원을 넘겨도 받는다(초과분은 대기로 파생된다). 그래서 날것 수는
  정원보다 클 수 있고, 그걸 정원 옆에 적으면 한 앱이 같은 수를 둘로 말한다.

  ── 보는 것 ────────────────────────────────────────────────────────
  한 줄에 「참석 {X}」과 「정원」이 같이 있는 자리를 전수로 세고,
    (ᵃ) 목록이 기준과 **정확히** 같은가 — 새 자리가 생기면 여기서 멈춘다
    (ᵇ) 그 X를 **그 파일 안에서** `filter(attend).length`로 선언하는가 → FAIL

  ⚠ 못 보는 것: 「참석」이 아닌 말로 쓰거나 두 줄로 나누면 안 걸린다.
    기준 목록이 「지우면 FAIL」 쪽을 맡고, 새 모양은 사람이 찾아 여기 넣는다.
*/
const SHOWN = /참석\s*\{([A-Za-z_$][\w$]*)\}.*정원/g;
const shown: string[] = [];
const selfCounted: string[] = [];

for (const file of files) {
  const src = code(file);
  const rel = file.split(sep).join('/');
  for (const hit of src.matchAll(SHOWN)) {
    const id = hit[1];
    shown.push(`${rel}  참석 {${id}}`);
    /* 세미콜론까지만 본다 — 다음 문장으로 번지면 엉뙡 걸 잡는다 */
    const decl = new RegExp(String.raw`\b(?:const|let)\s+` + id + String.raw`\s*=([^;]{0,300})`, 'g');
    for (const d of src.matchAll(decl)) {
      if (d[1].includes("'attend'") && d[1].includes('.length')) {
        selfCounted.push(`${rel}  const ${id} = …filter(attend).length`);
      }
    }
  }
}

const SHOWN_BASE = [
  'src/features/attendance/components/RosterSheet.tsx  참석 {confirmedCount}',
  'src/features/home/screens/HomeScreen.tsx  참석 {attendCount}',
];
assert.deepEqual(
  shown.sort(),
  SHOWN_BASE,
  `「참석 N / 정원 M」을 그리는 자리가 바뀜다. 새 자리라면 그 수가 ` +
    `resolveCapacity에서 왔는지 확인하고 위 목록에 더해라`
);
assert.deepEqual(
  selfCounted,
  [],
  '정원 옆에 적는 참석 수를 그 화면이 **직접 세고 있다.** 투표는 정원을 넘겨도 ' +
    '받으므로 「참석 7 / 정원 6」이 나온다. resolveCapacity의 attendCount를 써라:\n  ' +
    selfCounted.join('\n  ')
);

/* 명단 시트는 받아만 쓴다 — 제가 세기 시작하면 다시 갈린다 */
const sheet = code('src/features/attendance/components/RosterSheet.tsx');
assert.match(
  sheet,
  /confirmedCount: number;/,
  'RosterSheet이 confirmedCount를 prop으로 안 받는다 — 시트가 제 수를 세면 경기 카드와 갈린다'
);

/*
  ── ③ 「대기 1명」이 **누구인지** 말하나 ─────────────────────────────
  ①②를 고친 뒤에도 남아 있었다. 바닥은 「참석 6 / 정원 6명 · 대기 1명」인데
  참석 탭의 **일곱 줄이 전부 초록 「참석」**이었다 — 그 한 명이 누구인지
  이 화면에서 알 수가 없었다.

  ⚠ **돈이 아니라 운영이 걸린다.** 총무가 이 명단을 보고 조를 짜면 일곱이
    뛰는 줄 안다. 숫자는 맞는데 **명단이 거짓말을 한다.**

  보는 것: 시트가 수가 아니라 **명단**(`waitingIds`)을 받고, 줄을 그릴 때
  그 안에 있으면 「대기 N번」을 적는가.
*/
assert.match(
  sheet,
  /waitingIds: readonly string\[\];/,
  'RosterSheet이 대기자 명단을 prop으로 안 받는다 — 수만 받으면 누가 대기인지 못 그린다'
);
assert.match(
  sheet,
  /waitingIds\.indexOf\(m\.id\) \+ 1/,
  '줄마다 대기 순번을 안 낸다 — 「참석」이라고 찍고 정원에서 밀린 사람이 확정처럼 보인다'
);
assert.match(
  sheet,
  /waitPos > 0 \? `대기 \$\{waitPos\}번` : LABEL\[m\.status\]/,
  '대기 줄에 「대기 N번」을 안 적는다'
);
/* 두 부모 다 명단을 넘긴다 — 한쪽만 이으면 같은 시트가 화면마다 다르게 말한다 */
for (const f of [
  'src/features/attendance/screens/AttendanceScreen.tsx',
  'src/features/home/screens/HomeScreen.tsx',
]) {
  assert.match(code(f), /waitingIds=\{/, `${f}가 waitingIds를 안 넘긴다`);
}

console.log(
  `votecount ✓ resolveCapacity 호출 ${calls}곳 전부 countableVotes를 거치고, ` +
    `「참석/정원」을 그리는 ${shown.length}곳 전부 상한값이다`
);
