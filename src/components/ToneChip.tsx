// 상태·포지션 칩의 보조 색은 여기로만 쓴다.
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { tones, type Tone } from '../theme';

export function ToneChip({ tone, label, icon }: { tone: Tone; label: string; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  const t = tones[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      {!!icon && <Ionicons name={icon} size={12} color={t.fg} />}
      <Text style={[styles.chipText, { color: t.fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, flexShrink: 1 },
  chipText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
});
