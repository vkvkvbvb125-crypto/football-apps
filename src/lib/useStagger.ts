// src/lib/useStagger.ts
// **목록이 처음 들어올 때만, 짧게, 투명도만.**
//
// ── 왜 상한이 설계의 전부인가 ─────────────────────────────────────
// 이 앱의 목록은 전부 `ScrollView` + `map`이다(`FlatList`가 0개). 그래서 stagger는
// 쓰기 쉬운데, **이미 와 있는 데이터를 늦추는 일**이 된다. 총무는 경기 전에 급하게
// 쓰고, 그때 카드가 차례로 들어오면 **네트워크가 느린 것과 구분이 안 된다.**
//
//     총 시간 상한   motion.stagger × motion.staggerMax = 150ms
//     첫 진입만      다시 그릴 때는 안 한다 — 탭을 오갈 때마다 굴러가면 안 된다
//     옮기는 것      투명도만. 위로 올라오는 동작은 넣지 않는다
//
// ⚠ **광고 카드에는 걸지 마라.** `HomeAdCard`가 홈의 「최근 공지」 바로 아래다 —
//   다른 카드와 같이 리듬을 타면 **앱 콘텐츠처럼 보이고**, 혼자 늦게 나타나면
//   **주의를 끄는 광고**가 된다. 둘 다 안 된다. 순서는 광고 위에서 끝낸다.
//
// ⚠ 「동작 줄이기」면 **아무것도 안 한다** — 처음부터 보인다.
import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { motion } from '../theme';
import { useReduceMotion } from './useReduceMotion';

/**
 * @param index 목록에서 몇 번째인가. `motion.staggerMax`를 넘으면 더 안 밀린다.
 * @returns `style={{ opacity }}`에 그대로 넣을 값
 */
export function useStagger(index: number): Animated.Value {
  const reduceMotion = useReduceMotion();
  /* ⚠ 첫 렌더에서 결정한다. 나중에 설정이 바뀌어도 이미 보이는 목록을 다시 숨기지 않는다 */
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const done = useRef(false);

  useEffect(() => {
    /* ⚠ **한 번만.** 다시 그릴 때마다 돌면 탭을 오갈 때마다 목록이 깜빡인다 */
    if (done.current) return;
    done.current = true;
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, {
      toValue: 1,
      duration: motion.enter,
      delay: Math.min(index, motion.staggerMax) * motion.stagger,
      useNativeDriver: true,
    }).start();
  }, []);

  return opacity;
}
