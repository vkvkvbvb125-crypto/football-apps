// 스택 화면(설정·마이페이지 등) 머리 — 뒤로 + 제목. 팀 설정 화면 머리와 같은 모양.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { colors, font, size } from '../theme';

export function StackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로">
        <Ionicons name="chevron-back" size={22} color={colors.textStrong} />
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4 },
  back: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, ...font.sheetTitle },
});
