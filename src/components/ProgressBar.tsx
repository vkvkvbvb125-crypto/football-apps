// 진행 막대 한 벌 — 남은 칸의 끝이 보이게 바탕을 띄운다. 숫자는 쓰는 화면이 옆에 글로 적는다.
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';

export function ProgressBar({ now, max, style }: { now: number; max: number; style?: StyleProp<ViewStyle> }) {
  const at = Math.min(Math.max(0, now), max);
  return (
    <View style={[styles.track, style]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max, now: at }}>
      <View style={[styles.fill, { width: `${max > 0 ? (at / max) * 100 : 0}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#FFFFFF20' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
});
