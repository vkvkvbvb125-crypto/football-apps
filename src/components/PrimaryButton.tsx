// 화면의 주 버튼 한 벌 — 칩 선택 톤(chipTones.green)과 같은 그라데이션을 알약형으로 쓴다.
// 꺼져 있어도 같은 초록을 옅게 남겨 "다음에 누를 곳"이 먼저 읽히게 한다.
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { chipTones, colors, font, radius, size } from '../theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function PrimaryButton({ label, onPress, disabled = false, accessibilityLabel, style }: Props) {
  const t = chipTones.green;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, { borderColor: t.line }, disabled && styles.off, pressed && !disabled && styles.pressed, style]}
    >
      <LinearGradient colors={t.fill} style={[StyleSheet.absoluteFill, styles.fill]} />
      <Text style={[styles.label, { color: t.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: size.controlLg,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    shadowColor: colors.green,
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  // overflow:hidden 대신 그라데이션 자체를 둥글게 — iOS에서 그림자가 잘리지 않게
  fill: { borderRadius: radius.pill },
  off: { opacity: 0.6, shadowOpacity: 0, elevation: 0 },
  pressed: { opacity: 0.88 },
  label: { ...font.button, textAlign: 'center' },
});
