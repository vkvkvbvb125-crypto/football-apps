// 목록 첫 진입 때 카드가 살짝 떠오르며 차례로 나타난다 — 처음 MAX장만, 40ms 간격, 220ms.
// 로그인 공이 내려앉는 중에 붙은 것은 떠오르지 않고 제자리에 있다(공이 앉을 자리가 움직이지 않게).
// 처음 붙을 때 한 번뿐이라 스크롤·새로고침(같은 key)에는 다시 돌지 않는다. '동작 줄이기'면 바로 보인다.
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { useHandoff } from '../lib/handoff';
import { reduceMotion } from '../lib/motion';

const MAX = 5;

export function Appear({ index, children, style }: { index: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const animate = useRef(index < MAX && !reduceMotion() && !useHandoff.getState().flying).current;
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
