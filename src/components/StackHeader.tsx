// 뒤로 가기가 있는 화면의 머리(.top) — 둥근 뒤로 버튼 + 제목
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from './IconButton';
import { Text } from './nativeText';
import { colors, font, size } from '../theme';

export function StackHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return (
    <View style={styles.head}>
      <IconButton icon="chevron-left" label="뒤로 가기" onPress={onBack} />
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 72, paddingHorizontal: size.inset },
  title: { flex: 1, color: colors.text, ...font.screenTitle },
});
