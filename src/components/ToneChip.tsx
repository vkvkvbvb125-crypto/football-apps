// 보조 색은 여기 두 가지로만 쓴다: 상태·포지션 칩(ToneChip)과 섹션 아이콘 타일(IconTile — 아이콘 종류별 색 iconTones).
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { iconTones, tones, type IconKind, type Tone } from '../theme';

export function ToneChip({ tone, label, icon }: { tone: Tone; label: string; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  const t = tones[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      {!!icon && <Ionicons name={icon} size={12} color={t.fg} />}
      <Text style={[styles.chipText, { color: t.fg }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function IconTile({ kind, icon, size = 36 }: { kind: IconKind; icon: ComponentProps<typeof Ionicons>['name']; size?: number }) {
  const t = iconTones[kind];
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: t.bg, borderColor: t.line }]}>
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={t.fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, flexShrink: 1 },
  chipText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  tile: { borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
