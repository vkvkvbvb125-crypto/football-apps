/*
  scripts/readsource.check.ts — **검사는 소스를 `code()`로만 읽는다.**

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  2026-10-02에 `celebrate.check`가 `pointerEvents="none"`을 JSX에서 지워도 통과했다.
  그 파일 **머리말이 자기가 지키는 규칙을 그대로 적어 뒀고**, 검사가 그 문장을 읽었다.

  그 자리만 고치면 다음 검사가 또 당한다. 당시 `const strip = …`이 **스물여덟 벌**
  복사돼 있었고 `readFileSync`를 그냥 부르는 자리가 **190곳**이었다 —
  서랍 「판정이 닿지 않는 범위」의 네 번째 축(**처방이 한 자리에만**)이 그대로다.

  그래서 **읽는 자리 자체**를 바꿨다. `anchor.ts`의 `code()`가 돌려주는 것은 이미
  주석이 걷힌 소스다. 이 검사는 **그 통로를 우회하는 길을 막는다.**

  ⚠ 옮기고 나서 한 번에 드러난 것들(복사본 스물여덟 벌이 **다 같이** 갖고 있던 결함):
      ⑴ `{\s*\/\*…\*\/\s*\}`를 **먼저** 돌리면 JSX 주석이 아닌 「`{` 다음 줄의 블록
         주석」을 만났을 때 **다음 `*​/}`까지 코드를 삼킨다.** HomeScreen에서
         `<RefreshControl`이 통째로 사라졌다.
      ⑵ 줄 주석을 `^\s*\/\/`로 지우면 `\s`가 **앞 줄바꿈까지** 먹어 줄 번호가 밀린다.
    한 곳에 모으니 **한 번 고쳐서 스물일곱 개 검사가 같이 나았다.**

  ⚠ 주석을 **보는 것이 의도**인 검사가 있다(근거 주석이 지워지지 않았는가).
    그런 자리는 `raw()`라고 **따로 적는다** — 눈에 띄는 것이 요점이다.
*/
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { code } from './lib/anchor';

const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const files = readdirSync(DIR).filter((f) => f.endsWith('.check.ts'));
assert.ok(files.length > 50, `검사를 못 훑었다(${files.length}개) — 경로가 바뀌었나`);

/* ── ① 통로를 우회하지 않는다 ── */
const direct: string[] = [];
let withCode = 0;

for (const f of files) {
  const src = code(join(DIR, f));
  if (/(?<![\w.])readFileSync\(/.test(src)) direct.push(f);
  if (/(?<![\w.])code\(/.test(src)) withCode += 1;
}

assert.deepEqual(
  direct,
  [],
  `검사가 readFileSync를 직접 부른다 — anchor.ts의 code()를 써라(주석이 걷힌 소스를 돌려준다). ` +
    `주석까지 봐야 하면 raw()라고 적어라:\n  ${direct.join('\n  ')}`
);

/*
  ── ② 「아무도 안 읽어서」 통과하는 것을 막는다 ──
  ⚠ 기준선을 숫자로 적지 않는다. 검사가 늘면 숫자도 늘어야 하는데 그걸 사람이
    기억해야 하면 **또 낡는다**(motion.check가 두 번 낡았다). 전체 대비 비율로 둔다 —
    검사를 더 만들어도 안 낡고, 소스 읽기를 통째로 걷어내면 바로 걸린다.
*/
assert.ok(
  withCode > files.length / 2,
  `code()로 소스를 읽는 검사가 ${withCode}/${files.length}곳뿐이다 — 읽는 통로가 딴 데로 샜나`
);

console.log(`readsource ✓ 검사 ${files.length}개가 전부 code()/raw()로만 읽는다 (code 사용 ${withCode}곳)`);
