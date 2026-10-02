/*
  scripts/motion.check.ts — **움직임의 길이가 한 곳에 있는가.**

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  2026-10-01에 애니메이션 작업을 시작하며 세어 보니 `duration:`에 숫자가 박힌 자리가
  **여덟**이었고, **거의 같은 일에 180과 190이 따로** 있었다:

      SwipeToDelete  settle 180  ·  swipeAway 190     같은 「손을 뗀 뒤」인데 다르다
      TabHeader      열기 260    ·  닫기 220
      RosterSheet    높이 220    ·  드래그 180  ·  체크 260
      Coachmark      등장 220

  아무도 틀리지 않았다. **그냥 그때그때 적었고, 그래서 화면마다 느낌이 다르다.**
  값을 `theme.ts`의 `motion`으로 옮겼고, 이 검사가 **다시 흩어지는 것**을 막는다.

  ── 이 검사가 보는 것 ─────────────────────────────────────────────
  `src/` 안에서 `duration:` 또는 `delay:` 뒤에 **숫자 리터럴**이 오면 FAIL.

  ⚠ **상수는 통과한다.** `ParticleSphere`의 `ROTATION_DURATION_MS`가 그 경우다 —
    연속 회전은 화면 전환이 아니라 계속 도는 것이라 `motion`에 둘 것이 아니다.
    막으려는 것은 **이름 없는 숫자**이지 「theme 밖의 모든 값」이 아니다.

  ⚠ `theme.ts` 자신은 예외다. 거기가 숫자가 있어야 할 자리다.

  ⚠ 이 검사는 **값이 맞는지는 안 본다.** 220이 좋은 값인지는 눈으로 볼 일이다.
    여기가 막는 것은 「같은 일에 다른 숫자가 생기는 것」뿐이다.
*/
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const NL = String.fromCharCode(10);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.tsx?$/.test(f)) out.push(p);
  }
  return out;
}

const strip = (s: string) =>
  s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const offenders: string[] = [];

for (const file of walk(root)) {
  /* theme.ts가 값을 갖는 자리다 */
  if (file.endsWith(join('src', 'theme.ts'))) continue;
  const src = strip(readFileSync(file, 'utf8'));
  const re = /\b(duration|delay)\s*:\s*(\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const line = src.slice(0, m.index).split(NL).length;
    offenders.push(`${file.replace(root, 'src')}:${line}  ${m[1]}: ${m[2]}`);
  }
}

assert.deepEqual(
  offenders,
  [],
  `움직임의 길이에 숫자를 박았다 — theme.ts의 motion을 쓰거나, 전환이 아니면 ` +
    `이름 있는 상수로 둬라(ParticleSphere의 ROTATION_DURATION_MS가 그 경우다):${NL}  ` +
    offenders.join(NL + '  ')
);

/*
  ⚠ **motion을 실제로 쓰는 자리가 있는지도 본다.** 위 단언만 두면 애니메이션을
    전부 지워도 통과한다 — 「0건」이 「깨끗함」으로 읽히는 그 모양이다.
*/
const uses = walk(root)
  .filter((f) => !f.endsWith(join('src', 'theme.ts')))
  .reduce((n, f) => n + (strip(readFileSync(f, 'utf8')).match(/duration:\s*motion\./g) ?? []).length, 0);
/*
  ⚠ **`>=`가 아니라 「정확히 몇 곳인가」다.** 처음엔 8 이상으로 뒀다가 둘이 늘어
    10으로 올렸는데, **그 뒤로 넷이 더 늘도록 아무도 안 올렸다**(2026-10-02에 15에서
    발견). `>=`는 **올리는 것을 사람이 기억해야** 성립하고, 안 올린 동안은
    「하나를 지워도 통과하는」 상태로 조용히 남는다 — 낡은 기준선은 안 잡는 단언과 같다.

    서랍에 「기준선이 낡았다」를 적는 처방을 이미 두 번 썼고 두 번 다 또 낡았다.
    그래서 **글이 아니라 기계로** 바꾼다: 숫자가 **달라지면 양쪽 다 FAIL**이다.
    늘렸으면 여기 올려라 — 한 줄이고, 그 한 줄이 「무엇이 늘었는지」를 커밋에 남긴다.
  ⚠ 이 단언이 막는 것은 개수의 변화뿐이다. 한 자리를 지우고 다른 데 하나 더
    만들면 못 잡는다 — 그건 위 리터럴 금지가 맡는다.
*/
const EXPECTED = 15;
assert.equal(
  uses,
  EXPECTED,
  `motion을 쓰는 자리가 ${uses}곳인데 적어 둔 수는 ${EXPECTED}이다 — ` +
    `늘렸으면 이 수를 올리고, 줄었으면 어디로 갔는지 확인해라`
);

console.log('motion ✓ 움직임의 길이가 theme.ts 한 곳에 있다');
