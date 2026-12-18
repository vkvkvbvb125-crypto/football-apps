// src/components/ErrorRetry.tsx — 불러오기 실패 문구 + 다시 시도 버튼 (목록·카드 안에서 쓰는 작은 오류 상태)
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { PlanetStill } from './PlanetStill';
import { Text } from './nativeText';
import { colors, radius, size } from '../theme';

export function ErrorRetry({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <PlanetStill size={56} />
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
  wrap: { alignItems: 'center', gap: 8, paddingVertical: 4 },
  text: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  button: {
    minHeight: size.touch,
    paddingHorizontal: 18,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderControl,
    backgroundColor: colors.fillSubtle,
  },
  buttonText: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },
});
