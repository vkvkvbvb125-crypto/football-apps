// src/lib/useCountUp.ts
// **숫자가 바뀐 것을 굴려서 보여준다 — 처음 도착한 값은 안 센다.**
//
// ── 기준 ──────────────────────────────────────────────────────────
// 이 저장소가 움직임에 세운 기준은 「무엇이 바뀌었는지 보여주는가」다.
// 그런데 **네트워크에서 처음 도착한 숫자는 바뀐 게 아니다.** 0에서 32,000으로
// 세어 올라가면 그건 변화가 아니라 **로딩을 덮는 장식**이고, 총무는 그걸
// 「느리다」로 읽는다 — 경기 전에 급하게 쓰는 사람이다.
//
//     화면이 떠 있는 동안 값이 바뀌었다   → 센다 (몫 제외 · 실시간 도착)
//     화면을 새로 열었다                  → 안 센다
//     다시 읽었는데 값이 같다             → 안 센다
//
// 세 갈래를 여기서 가르지 않는다 — `useChangeSignal`이 이미 그 일을 한다.
// ⚠ **`needsArm: false`**다. 사람이 누른 것만이 아니라 **저절로 바뀐 값**도 세야 한다
//   (실시간으로 도착한 정산 금액 같은 것). 투표 알약은 반대로 `true`를 쓴다.
//
// ── 네이티브 드라이버를 못 쓴다 ───────────────────────────────────
// ⚠ **글자 내용은 네이티브로 못 바꾼다.** `Animated.Value`에 listener를 달아
//   setState로 끌어올려야 하므로 **JS 스레드**에서 돈다. 화면당 서넛이면 괜찮지만
//   공짜가 아니다 — 목록 안에서 수십 개에 걸지 마라.
import { useRef, useState } from 'react';
import { Animated } from 'react-native';
import { motion } from '../theme';
import { useReduceMotion } from './useReduceMotion';
import { useChangeSignal } from './useChangeSignal';

/**
 * @param value 보여줄 수. 바뀌면 이전 값에서 굴러간다.
 * @returns 지금 그릴 수 (굴러가는 동안은 중간값)
 */
export function useCountUp(value: number): number {
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(value);
  const anim = useRef(new Animated.Value(value)).current;

  useChangeSignal(
    value,
    (prev, next) => {
      if (!Number.isFinite(prev) || !Number.isFinite(next) || reduceMotion) {
        setShown(next);
        return;
      }
      anim.setValue(prev);
      const id = anim.addListener((e) => setShown(e.value));
      Animated.timing(anim, {
        toValue: next,
        duration: motion.count,
        /* ⚠ 글자라 네이티브로 못 돌린다. 위 머리말 참고 */
        useNativeDriver: false,
      }).start(() => {
        anim.removeListener(id);
        /* 끝값을 못 박는다 — listener의 마지막 값이 소수점으로 남을 수 있다 */
        setShown(next);
      });
    },
    { needsArm: false }
  );

  return shown;
}
