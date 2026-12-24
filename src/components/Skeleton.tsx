// 불러오는 동안 스피너 대신 보여 주는 뼈대 — 실제 카드 배치와 같은 모양의 회색 덩어리.
// 은은하게 숨 쉬듯 밝아졌다 어두워진다(투명도, 네이티브 드라이버). '동작 줄이기'면 멈춘 채.
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { reduceMotion } from '../lib/motion';
import { colors, radius, raised } from '../theme';

function usePulse() {
  const v = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduceMotion()) return;
    const step = (toValue: number) => Animated.timing(v, { toValue, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(1), step(0.55)]));
    loop.start();
    return () => loop.stop();
  }, []);
  return v;
}

export function Skeleton({ width = '100%', height = 14, round = 7, style }: { width?: DimensionValue; height?: number; round?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.block, { width, height, borderRadius: round }, style]} />;
}

/** 안의 뼈대가 함께 숨 쉰다 */
export function Pulse({ children }: { children: ReactNode }) {
  return <Animated.View style={{ opacity: usePulse() }}>{children}</Animated.View>;
}

/** 카드 n장 — 제목 한 줄, 본문 두 줄, 아래 알약 버튼 자리. 숨쉬기는 묶음 전체가 한 번에 */
export function SkeletonCards({ count = 2, tall = false, style }: { count?: number; tall?: boolean; style?: StyleProp<ViewStyle> }) {
  const opacity = usePulse();
  return (
    <Animated.View style={[styles.list, { opacity }, style]} accessibilityLabel="불러오는 중" accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.card, tall && styles.tall]}>
          <Skeleton width="45%" height={16} />
          <Skeleton width="85%" />
          <Skeleton width="65%" />
          {tall && <Skeleton height={48} round={13} style={styles.pill} />}
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 16 },
  card: { ...raised, gap: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  tall: { paddingVertical: 24 },
  block: { backgroundColor: colors.modalRaised },
  pill: { marginTop: 8 },
});
