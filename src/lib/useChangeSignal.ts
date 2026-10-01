// src/lib/useChangeSignal.ts
// **값이 바뀐 것을 한 번 알린다 — 「처음 도착한 값」은 변화가 아니다.**
//
// ── 왜 이 훅이 있나 ────────────────────────────────────────────────
// 2026-10-01에 투표 알약에 「눌렀다는 표시」를 넣으며 나온 모양이다. 처음엔
// 「myVote가 바뀌면 튄다」로 짰는데, **목록을 처음 불러올 때도 undefined → 'attend'로
// 바뀐다.** 그러면 화면을 열 때마다 알약이 튀고, 그건 「무엇이 바뀌었는지」가 아니라
// **로딩을 덮는 장식**이다 — 이 저장소가 애니메이션에 세운 기준에 정면으로 어긋난다.
//
// ⚠ **두 번째 사용처가 생기기 전에 여기 둔다.** 이 저장소는 「한 자리만 옳고 나머지는
//   몰랐다」를 세 번 겪었다(강퇴 · skip · 정산 일곱). 다음 자리는 숫자 카운트업이고,
//   거기서 복붙하면 네 번째가 된다.
//
// ── 무엇을 가르나 ─────────────────────────────────────────────────
//     화면이 떠 있는 동안 값이 바뀌었다   → 알린다
//     화면을 새로 열었다                  → 안 알린다 (도착은 변화가 아니다)
//     다시 읽었는데 값이 같다             → 안 알린다 (Object.is로 거른다)
//
// ── `armed`가 필요한 이유 ─────────────────────────────────────────
// 투표는 **낙관적**이다(attendanceStore: makeOptimisticVote 뒤 실패 시 롤백).
// 롤백도 「값이 바뀐 것」이라 그냥 두면 **실패했는데 성공 표시가 한 번 더** 뜬다.
// 그래서 기본값은 **`needsArm: true`** — 부르는 쪽이 `arm()`을 부른 그다음 변화
// **한 번만** 소비한다. 롤백 때는 이미 비어 있어 안 뜬다.
//
// ⚠ 수동으로 알리는 쪽(사람이 눌렀다)과 저절로 바뀌는 쪽(실시간 도착)은 필요한
//   방아쇠가 다르다. 뒤쪽은 `needsArm: false`로 쓴다 — 그때 이 주석도 같이 고쳐라.
import { useEffect, useRef } from 'react';

export interface ChangeSignalOptions {
  /**
   * `true`(기본)면 `arm()`을 부른 그다음 변화만 알린다.
   * 사람이 일으킨 변화에만 반응해야 하는 자리가 이쪽이다.
   */
  needsArm?: boolean;
}

/**
 * @returns `arm` — 다음 변화 한 번을 받겠다고 표시한다. `needsArm: false`면 안 써도 된다.
 */
export function useChangeSignal<T>(
  value: T,
  onChange: (prev: T, next: T) => void,
  options: ChangeSignalOptions = {}
): () => void {
  const needsArm = options.needsArm ?? true;

  /* 처음 본 값인지와 직전 값. has가 false인 동안은 「아직 기준이 없다」는 뜻이다 */
  const seen = useRef<{ has: boolean; value: T }>({ has: false, value });
  const armed = useRef(false);

  /*
    ⚠ 콜백을 ref에 담는다. 의존성에 넣으면 부르는 쪽이 인라인 함수를 줄 때마다
      effect가 다시 돌고, 그러면 값이 안 바뀌었는데도 도는 자리가 생긴다.
      값 하나만 보고 싶은 훅이라 의존성은 value 하나다.
  */
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    const first = !seen.current.has;
    const prev = seen.current.value;
    seen.current = { has: true, value };

    if (first) return; // 도착은 변화가 아니다
    if (Object.is(prev, value)) return; // 다시 읽었는데 같다
    if (needsArm && !armed.current) return;
    armed.current = false;
    cb.current(prev, value);
  }, [value, needsArm]);

  return () => {
    armed.current = true;
  };
}
