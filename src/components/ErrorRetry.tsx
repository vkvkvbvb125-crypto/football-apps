// src/components/ErrorRetry.tsx — 불러오기 실패 문구 + 다시 시도 버튼
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { colors } from '../theme';

export function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Text style={styles.text}>{message}</Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.85 }]}
      >
        <Text style={styles.buttonText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8, marginTop: 8 },
  text: { color: colors.danger, textAlign: 'center' },
  button: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  buttonText: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },
});
