// 저장 결과를 화면 안에 남겨 두는 초록 안내 줄(.pop)
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { Icon } from '../kickday/Icon';
import { colors } from '../theme';

export function StatusNote({ text }: { text: string }) {
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Icon name="circle-check" size={17} color={colors.green} />
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.greenSurface },
  text: { flex: 1, color: colors.green, fontSize: 13, lineHeight: 16, fontWeight: '600', letterSpacing: -0.4 },
});
