// src/features/settlement/components/PastSettlementList.tsx — 지난 정산 목록
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, radius } from '../../../theme';
import type { Settlement } from '../stores/settlementStore';

export function PastSettlementList({ past }: { past: Settlement[] }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.pastTitle}>지난 정산</Text>
      {past.map((s) => (
        <View key={s.id} style={styles.pastCard}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.pastLabel} numberOfLines={1}>
              {s.memo || '정산'}
            </Text>
            <Text style={styles.pastSub}>
              참석 {s.shares.length}명 · 1인당 {s.perPerson.toLocaleString()}원
            </Text>
          </View>
          <Text style={styles.pastAmount}>{s.totalAmount.toLocaleString()}원</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pastTitle: { color: colors.textDim, fontSize: 12.5, fontWeight: '800', marginTop: 4 },
  pastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.tile,
    padding: 14,
  },
  pastLabel: { color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  pastSub: { color: colors.textMuted, fontSize: 11.5, fontWeight: '600' },
  pastAmount: { color: colors.text, fontSize: 13.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
