// '동작 줄이기' 설정을 앱 전체가 한 번만 구독해 두고, 애니메이션을 시작하는 순간에 읽는다.
// 눌림·흔들림처럼 짧은 반응용 — 컴포넌트마다 구독하지 않게(눌리는 요소가 수백 개다).
import { AccessibilityInfo } from 'react-native';

let reduced = false;
AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    reduced = v;
  })
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
  reduced = v;
});

export const reduceMotion = () => reduced;
