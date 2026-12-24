// 켜고 끄는 줄(.line + .switch) — 제목·설명 + 오른쪽 스위치. 줄 전체가 눌린다.
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { colors, font } from '../theme';

export function SwitchRow({ title, sub, value, onChange, disabled }: { title: string; sub?: string; value: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <Pressable onPress={() => onChange(!value)} disabled={disabled} scaleOnPress={false} accessibilityRole="switch" aria-checked={value} accessibilityState={{ checked: value, disabled }} accessibilityLabel={title} accessibilityHint={sub} style={styles.row}>
      <View style={styles.grow}>
        <Text style={styles.title}>{title}</Text>
        {!!sub && <Text style={styles.sub}>{sub}</Text>}
      </View>
      <View style={[styles.track, value && styles.on]}><View style={[styles.knob, value && styles.knobOn]} /></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 8 },
  grow: { flex: 1, minWidth: 0 },
  title: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  sub: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  track: { width: 43, height: 25, borderRadius: 13, padding: 3, backgroundColor: '#50526A' },
  on: { backgroundColor: colors.greenFill },
  knob: { width: 19, height: 19, borderRadius: 10, backgroundColor: '#FFFFFF' },
  knobOn: { marginLeft: 18, backgroundColor: '#1B2110' },
});
