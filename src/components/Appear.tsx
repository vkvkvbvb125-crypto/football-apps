// 목록 첫 진입 때 카드가 살짝 떠오르며 차례로 나타난다 — 처음 MAX장만, 40ms 간격, 220ms.
// 로그인 직후에는 화면 전체가 한 번에 나타나므로 내부 카드를 따로 움직이지 않는다.
// 처음 붙을 때 한 번뿐이라 스크롤·새로고침(같은 key)에는 다시 돌지 않는다. '동작 줄이기'면 바로 보인다.
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { reduceMotion } from '../lib/motion';

export const SkipAppear = createContext(false);
const MAX = 5;

export function Appear({ index, children, style }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const skip = useContext(SkipAppear);
  const animate = useRef(index < MAX && !reduceMotion() && !skip).current;
  const v = useRef(new Animated.Value(animate ? 0 : 1)).current;
  useEffect(() => {
    if (!animate) return;
    Animated.timing(v, { toValue: 1, duration: 220, delay: index * 40, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, []);
  if (!animate) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
