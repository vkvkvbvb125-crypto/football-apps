// 뒤로 가기가 있는 화면의 머리(.top) — 둥근 뒤로 버튼 + 제목
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from './IconButton';
import { Text } from './nativeText';
import { colors, font, size } from '../theme';

/** center: 가운데 제목 머리(.ctop) — 양쪽 44 칸을 비워 제목이 늘 가운데 온다 */
export function StackHeader({ title, onBack, right, center }: { title: string; onBack: () => void; right?: ReactNode; center?: boolean }) {
  return (
    <View style={[styles.head, center && styles.center]}>
      <IconButton icon="chevron-left" label="뒤로 가기" onPress={onBack} bare={center} />
      <Text accessibilityRole="header" style={[styles.title, center && styles.centerTitle]}>{title}</Text>
      {center ? <View style={styles.side}>{right}</View> : right}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 72, paddingHorizontal: size.inset },
  center: { minHeight: 56, gap: 0 },
  centerTitle: { fontSize: 19, lineHeight: 24, textAlign: 'center' },
  side: { width: size.touch },
  title: { flex: 1, color: colors.text, ...font.screenTitle },
});
