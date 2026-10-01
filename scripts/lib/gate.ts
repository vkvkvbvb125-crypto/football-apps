/*
  scripts/lib/gate.ts — **검사의 끝을 위치에서 떼어낸다.**

  ── 왜 이게 있나 ──────────────────────────────────────────────────
  2026-10-01에 **같은 실수를 하루에 두 번** 했다: 새 단언 블록을 검사 파일의
  **게이트 뒤에** 붙였다(`usererror.check` · `deeplink.check`).

      const ok = (c, m) => { if (!c) fails.push(m); };
      …
      if (fails.length) { print; process.exit(1); }   ← 여기서 끝난다
      …새로 붙인 블록…                                  ← **돌긴 도는데 아무도 안 본다**
      console.log('ok');

  단언은 **돌았다.** `fails`에 쌓이기까지 했다. 그런데 **그 배열을 다시 보는 사람이
  없어서** 「ok」가 찍혔다. 변이 시험이 두 번 다 잡았지만, 변이를 안 돌렸으면 그냥
  통과했을 것이다.

  ⚠ **처방을 글로 적었더니 두 번째에 또 당했다.** 1차 뒤 서랍에 「게이트 앞에 둬라」를
    적었는데, 다른 파일을 고칠 때 그 글을 다시 읽지 않았다 —
    **서랍은 내가 찾아볼 때만 작동한다.** 그래서 기계로 옮긴다.

  ── 무엇을 바꾸나 ─────────────────────────────────────────────────
  판정을 **`process.on('exit')`로 옮긴다.** 그러면 블록을 어디에 붙이든
  **파일이 끝난 뒤에** 본다 — 「게이트 뒤」라는 자리 자체가 없어진다.

      atEnd(() => {
        if (fails.length) { …출력… ; process.exitCode = 1; return; }
        console.log('deeplink ok');
      });

  ⚠ `process.exit()`를 쓰지 마라. exit 핸들러 안에서는 **`process.exitCode`**다.
  ⚠ 이미 다른 이유로 죽는 중이면(예외가 났다) 건드리지 않는다 — 그 코드가 진실이다.

  ── 단언이 **한 번도 안 돈 검사**를 잡는다 ───────────────────────
  이 저장소가 반복해 만난 모양이 하나 더 있다: 단언이 **빈 목록을 도는 루프 안**에
  있어서 한 번도 실행되지 않고 통과하는 것(「0건이 깨끗함으로 읽힌다」).
  그래서 **몇 번 단언했는지**를 센다. `checks.mjs`가 0이면 FAIL로 끊는다.

  ⚠ 세는 자리가 둘이다. `assert.*`는 `scripts/lib/countassert.mjs`가 바깥에서 감싸 세고,
    `ok()` 꼴은 **그 함수 안에서 `bump()`를 부른다.** 둘 다 같은 전역을 올린다.
*/

interface Counter {
  n: number;
}

function counter(): Counter | undefined {
  return (globalThis as { __checked?: Counter }).__checked;
}

/** 단언 하나를 셌다고 알린다. `ok()` 꼴 헬퍼 안에서 부른다. */
export function bump(): void {
  const c = counter();
  if (c) c.n += 1;
}

/**
 * 파일이 끝난 뒤에 판정한다.
 *
 * ⚠ **위치를 신경 쓰지 않아도 된다.** 그게 이 함수의 전부다 —
 *   `atEnd` 뒤에 단언을 더 붙여도 그 결과를 같이 본다.
 */
export function atEnd(judge: () => void): void {
  process.on('exit', () => {
    /* 예외로 죽는 중이면 그 코드가 진실이다 — 덮지 않는다 */
    if (process.exitCode !== undefined && process.exitCode !== 0) return;
    judge();
  });
}
