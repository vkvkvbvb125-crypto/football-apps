// src/components/EmptyState.tsx — 리디자인 적용판
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { PlanetStill } from './PlanetStill';
import { Text } from './nativeText';
import { colors, font, radius } from '../theme';

interface Props {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, subtitle, actionLabel, onAction }: Props) {
  return (
    <View style={styles.wrap}>
      <PlanetStill size={88} />
      <Text style={styles.title}>{title}</Text>
      {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      {!!actionLabel && onAction && (
        <Pressable onPress={onAction} style={({ pressed }) => [styles.action, pressed && { opacity: 0.85 }]}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function PlanetLoading() {
  return (
    <View style={styles.wrap} accessibilityLabel="불러오는 중">
      <PlanetStill size={82} />
      <ActivityIndicator color={colors.green} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 30, paddingHorizontal: 22, gap: 10 },
  title: { color: colors.text, ...font.section, textAlign: 'center' },
  subtitle: { color: colors.textMuted, fontSize: 12.5, fontWeight: '500', lineHeight: 19, textAlign: 'center' },
  action: {
    marginTop: 8,
    height: 46,
    paddingHorizontal: 20,
    borderRadius: radius.button,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },
});
