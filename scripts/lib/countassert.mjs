/*
  scripts/lib/countassert.mjs — **단언이 몇 번 돌았는지 바깥에서 센다.**

  `checks.mjs`가 각 검사를 돌릴 때 `--import`로 먼저 집어넣는다.
  `node:assert/strict`의 기본 내보내기는 **함수 객체 하나**라 그 속성(`ok`·`equal`…)을
  감싸면 그 뒤에 import하는 쪽이 감싼 것을 본다.

  ⚠ **못 세는 것이 있다. 적어 둔다:**
    · `assert(...)`처럼 **그대로 부르는** 꼴 — 바깥에서 그 바인딩을 못 바꾼다.
      이 저장소는 전부 `assert.ok(...)` 꼴이라 지금은 문제가 없다.
    · `ok()` 같은 **지역 헬퍼** — 그쪽은 `scripts/lib/gate.ts`의 `bump()`가 센다.

  ⚠ **「0이면 FAIL」이 잡는 것과 못 잡는 것을 섞지 마라.**
    이건 「아무것도 안 봤다」를 잡는다. **「보긴 봤는데 결과를 아무도 안 읽었다」는
    못 잡는다** — 그건 `gate.ts`의 `atEnd`가 구조로 막는다. 둘은 다른 결함이다.
*/
import assert from 'node:assert/strict';

const counter = { n: 0 };
globalThis.__checked = counter;

for (const k of ['ok', 'equal', 'deepEqual', 'strictEqual', 'notEqual', 'match', 'throws', 'rejects']) {
  const orig = assert[k];
  if (typeof orig !== 'function') continue;
  assert[k] = function counted(...args) {
    counter.n += 1;
    return orig.apply(this, args);
  };
}

process.on('exit', () => {
  /* checks.mjs가 읽는 표식. stderr로 보낸다 — 검사의 본 출력과 안 섞이게 */
  process.stderr.write(`[CHECKED] ${counter.n}\n`);
});
