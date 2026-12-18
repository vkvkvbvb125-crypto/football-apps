// 팀 배너 배경 — 어두운 바탕에 초록 줄무늬·센터라인을 옅게 깐 경기장 무늬 (온보딩 톤과 같은 어두운 바탕 + 초록 포인트)
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { alpha, colors } from '../theme';

const STRIPE_COUNT = 7;

export function FieldBackground({ style }: { style?: ViewStyle }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.container, style]} pointerEvents="none">
      {Array.from({ length: STRIPE_COUNT }).map((_, i) => (
        <View key={i} style={[styles.stripe, i % 2 === 0 && styles.stripeLight]} />
      ))}
      <View style={styles.centerCircle} />
      <View style={styles.centerLine} />
    </View>
  );
}

const line = alpha(colors.green, 0.16);

const styles = StyleSheet.create({
  container: { flexDirection: 'row', overflow: 'hidden', backgroundColor: colors.heroMid },
  stripe: { flex: 1, height: '100%' },
  stripeLight: { backgroundColor: alpha(colors.green, 0.05) },
  centerLine: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1.5, backgroundColor: line },
  centerCircle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 90,
    height: 90,
    borderRadius: 45,
    marginTop: -45,
    marginLeft: -45,
    borderWidth: 1.5,
    borderColor: line,
  },
});
