// 숫자 띠 — 작은 라벨 위, 큰 숫자 아래, 칸 사이 1px 선. 카드 없이 배경 위에 둔다 (DESIGN.md "숫자 띠", 운동 기록 앱식)
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { colors } from '../theme';

/** bare: 카드 안에서 쓸 때 위아래 선·여백을 뺀다 (홈) */
export function StatStrip({ items, bare }: { items: [label: string, value: string, accent?: boolean | string][]; bare?: boolean }) {
  return (
    <View style={[styles.row, bare && styles.bare]}>
      {items.map(([label, value, accent], i) => (
        <View key={label} style={[styles.cell, i > 0 ? styles.line : { paddingLeft: 0 }]}>
          <Text style={styles.label} numberOfLines={1}>{label}</Text>
          <Text style={[styles.value, !!accent && { color: accent === true ? colors.green : accent }]} numberOfLines={1}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.divider, paddingVertical: 12 },
  bare: { borderTopWidth: 0, borderBottomWidth: 0, paddingVertical: 0 },
  cell: { flex: 1, gap: 4, paddingHorizontal: 12 },
  line: { borderLeftWidth: 1, borderLeftColor: colors.divider },
  label: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
  value: { color: colors.text, fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
});
