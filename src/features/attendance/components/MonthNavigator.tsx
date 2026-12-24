// 달력 머리(.month .between) — '2026년 12월' · 오늘 · 이전/다음 달
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { colors, font, size } from '../../../theme';

interface MonthNavigatorProps {
  year: number;
  month: number; // 0-indexed
  onMove: (step: 1 | -1) => void;
  onToday: () => void;
}

export function MonthNavigator({ year, month, onMove, onToday }: MonthNavigatorProps) {
  return (
    <View style={styles.row}>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.label}>{year}년 {month + 1}월</Text>
      <Pressable onPress={onToday} accessibilityRole="button" accessibilityLabel="오늘로 이동" style={styles.today}>
        <View style={styles.todayChip}><Text style={styles.todayText}>오늘</Text></View>
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable onPress={() => onMove(-1)} accessibilityRole="button" accessibilityLabel="이전 달" style={styles.arrow}>
        <Icon name="chevron-left" size={20} color={colors.textBody} />
      </Pressable>
      <Pressable onPress={() => onMove(1)} accessibilityRole="button" accessibilityLabel="다음 달" style={styles.arrow}>
        <Icon name="chevron-right" size={20} color={colors.textBody} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: 8 },
  label: { color: colors.text, fontSize: 19, lineHeight: 24, fontWeight: '700', letterSpacing: -0.8, ...font.num },
  today: { alignItems: 'center', justifyContent: 'center' },
  todayChip: { borderRadius: 8, paddingHorizontal: 8, backgroundColor: colors.modalRaised },
  todayText: { color: colors.textBody, fontSize: 12, lineHeight: 24, fontWeight: '600' },
  arrow: { width: size.touch, alignItems: 'center', justifyContent: 'center' },
});
