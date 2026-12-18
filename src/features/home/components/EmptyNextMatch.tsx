// src/features/home/components/EmptyNextMatch.tsx — 예정된 경기가 없을 때 히어로 자리
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, radius } from '../../../theme';

export function EmptyNextMatch({ isAdmin, onCreateMatch }: { isAdmin: boolean; onCreateMatch: () => void }) {
  return (
    <View style={styles.emptyHero}>
      <Text style={styles.emptyTitle}>예정된 경기가 없어요</Text>
      <Text style={styles.emptySubtitle}>
        {isAdmin ? '새 경기를 만들어 참석 투표를 시작해보세요' : '총무가 경기를 만들면 여기에 보여드릴게요'}
      </Text>
      {isAdmin && (
        <Pressable
          style={({ pressed }) => [styles.primaryButton, styles.emptyButton, pressed && styles.pressed]}
          onPress={onCreateMatch}
        >
          <Text style={styles.primaryButtonText}>경기 만들기</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  primaryButton: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },
  emptyHero: {
    borderRadius: radius.hero,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 6,
  },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  emptySubtitle: { color: colors.textMuted, fontSize: 12.5, fontWeight: '500', lineHeight: 19 },
  emptyButton: { marginTop: 10, flex: 0 },
});
