// 배경에 떠 있는 유리 버블 몇 개 — 로그인·온보딩 첫 화면의 깊이감용.
// 적은 수·낮은 불투명도, 네이티브 드라이버 이동만 쓴다. 움직임 줄이기 설정이면 멈춘 채 둔다.
import { memo, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { alpha, colors } from '../theme';

/** 위치는 화면 비율(%), 크기는 px. 행성(가운데 위)과 버튼(아래)을 피해 가장자리에 둔다 */
const BUBBLES = [
  { size: 88, left: '-6%', top: '8%', drift: 10, ms: 7000 },
  { size: 34, left: '82%', top: '6%', drift: 8, ms: 6200 },
  { size: 56, left: '86%', top: '36%', drift: 12, ms: 8400 },
  { size: 22, left: '6%', top: '52%', drift: 7, ms: 5600 },
] as const;

export function useReduceMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

// memo: 로그인 입력마다 부모가 다시 그려도 버블은 다시 그리지 않는다
export const GlassBubbles = memo(function GlassBubbles() {
  const reduced = useReduceMotion();
  const values = useMemo(() => BUBBLES.map(() => new Animated.Value(0)), []);

  useEffect(() => {
    if (reduced) return;
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: BUBBLES[i].ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: BUBBLES[i].ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduced, values]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {BUBBLES.map((b, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bubble,
            {
              width: b.size,
              height: b.size,
              borderRadius: b.size / 2,
              left: b.left,
              top: b.top,
              transform: [{ translateY: values[i].interpolate({ inputRange: [0, 1], outputRange: [0, -b.drift] }) }],
            },
          ]}
        >
          {/* 윗쪽 반사광 — 유리 느낌 */}
          <View style={[styles.shine, { width: b.size * 0.2, height: b.size * 0.1, borderRadius: b.size, top: b.size * 0.14, left: b.size * 0.26, transform: [{ rotate: '-30deg' }] }]} />
        </Animated.View>
      ))}
    </View>
  );
})

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    backgroundColor: alpha(colors.green, 0.035),
    borderWidth: 1,
    borderColor: alpha(colors.green, 0.12),
    borderTopColor: alpha(colors.text, 0.18),
  },
  shine: { position: 'absolute', backgroundColor: alpha(colors.text, 0.1) },
});
