import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { ScrollView } from 'react-native';

/** 같은 스크롤 안에서 내용이 통째로 바뀌는 화면 — 단계가 바뀐 순간에만 맨 위로. 같은 단계 안의 변화에서는 보던 자리 그대로 */
export function useTopOnChange(step: string, scroll: RefObject<ScrollView | null>) {
  const last = useRef(step);
  useLayoutEffect(() => {
    if (last.current === step) return;
    last.current = step;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
}
