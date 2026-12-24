// '동작 줄이기' 설정을 앱 전체가 한 번만 구독해 두고, 애니메이션을 시작하는 순간에 읽는다.
// 눌림·흔들림처럼 짧은 반응용 — 컴포넌트마다 구독하지 않게(눌리는 요소가 수백 개다).
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

let reduced = false;
const listeners = new Set<() => void>();
const set = (v: boolean) => {
  reduced = v;
  listeners.forEach((l) => l());
};
AccessibilityInfo.isReduceMotionEnabled()
  .then(set)
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', set);

export const reduceMotion = () => reduced;

/** 설정이 바뀌면 다시 그려야 하는 곳(내비게이터 옵션 등)용 */
export const useReduceMotion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    reduceMotion,
    reduceMotion
  );

// 앱 전체 스프링 — 시간 대신 물리값. 감쇠비 0.8~1 = 튕김 거의 없음. 여기만 고치면 전체 느낌이 바뀐다.
export const springs = {
  /** 눌림: 손가락이 닿는 순간 바로 */
  pressIn: { stiffness: 600, damping: 44, mass: 1 },
  /** 눌림 복귀: 아주 살짝 살아 있게 */
  pressOut: { stiffness: 320, damping: 26, mass: 1 },
  /** 토글·세그먼트·탭 표시 이동 */
  toggle: { stiffness: 320, damping: 30, mass: 1 },
  /** 시트 열기 */
  sheetIn: { stiffness: 240, damping: 30, mass: 1 },
  /** 시트 닫기: 넘치지 않고 빠르게. 끝 24가 남으면 눈에는 다 내려간 것 — 마지막 몇 픽셀을 기다리는 동안 뒤 화면이 막히지 않게 끝낸다 */
  sheetOut: { stiffness: 320, damping: 36, mass: 1, overshootClamping: true, restDisplacementThreshold: 24, restSpeedThreshold: 1000 },
  /** 탭 전환 */
  tab: { stiffness: 420, damping: 44, mass: 1, overshootClamping: true },
} as const;
