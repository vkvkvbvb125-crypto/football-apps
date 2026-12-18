// src/features/home/components/StatTiles.tsx — 이번 달 참석률 / 회비 타일
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, radius, touch } from '../../../theme';
import type { HomeStats } from '../hooks/useHomeStats';

interface Props extends HomeStats {
  isAdmin: boolean;
  onOpenSettlement: () => void;
}

export function StatTiles({ monthRate, dues, isAdmin, onOpenSettlement }: Props) {
  return (
    <View style={styles.tileRow}>
      <View style={styles.tile}>
        <Text style={styles.tileLabel}>이번 달 참석률</Text>
        <View style={styles.tileValueRow}>
          <Text style={styles.tileValue}>{monthRate}</Text>
          <Text style={styles.tileUnit}>%</Text>
        </View>
        <View style={styles.tileTrack}>
          <View style={[styles.tileFill, { width: `${monthRate}%` }]} />
        </View>
      </View>

      <View style={styles.tile}>
        <Text style={styles.tileLabel}>{dues.label}</Text>
        <View style={styles.tileValueRow}>
          <Text style={styles.tileValue}>{dues.value}</Text>
          <Text style={styles.tileUnit}>{dues.unit}</Text>
        </View>
        <Pressable onPress={onOpenSettlement} hitSlop={touch.linkSlop}>
          <Text style={styles.tileLink}>{isAdmin ? '정산 관리' : '입금 계좌 보기'} →</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tileRow: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.tile,
    padding: 14,
    gap: 6,
  },
  tileLabel: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  tileValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  tileValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  tileUnit: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  tileTrack: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  tileFill: { height: '100%', borderRadius: 2, backgroundColor: colors.green },
  tileLink: { color: colors.gold, fontSize: 11, fontWeight: '700' },
});
