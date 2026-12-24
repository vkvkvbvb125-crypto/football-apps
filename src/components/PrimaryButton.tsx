// 화면의 주 버튼 한 벌 — 평평한 민트 면 + 어두운 글자 (.action.fix.main).
// 꺼져 있어도 같은 초록을 옅게 남겨 "다음에 누를 곳"이 먼저 읽히게 한다.
// 상태: 눌림(공용 Pressable이 살짝 축소) · 진행 중(로딩 표시 + 중복 눌림 막기) · 완료(체크).
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { buttonState } from './buttonState';
import { Icon, type IconName } from '../kickday/Icon';
import { colors, font, radius, size } from '../theme';

interface Props {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  /** 진행 중 — 로딩 표시를 띄우고 눌림을 막는다. 문구는 loadingLabel(없으면 label) */
  loading?: boolean;
  loadingLabel?: string;
  /** 끝났다 — 체크를 붙인다(화면 전환 직전 잠깐 보이는 완료 표시) */
  done?: boolean;
  accessibilityLabel?: string;
  /** 머리 줄에 놓는 작은 버튼(.action.compact) — 높이 44 */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PrimaryButton({ label, icon, onPress, disabled = false, loading = false, loadingLabel, done = false, accessibilityLabel, compact, style }: Props) {
  const { blocked, dimmed, text, busy, done: showDone } = buttonState({ label, disabled, loading, loadingLabel, done });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      accessibilityState={{ disabled: blocked, busy }}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [styles.btn, compact && styles.compact, dimmed && styles.off, pressed && !blocked && styles.pressed, style]}
    >
      <View style={styles.row}>
        {busy && <ActivityIndicator size="small" color={colors.onGreen} />}
        {!busy && !showDone && icon && <Icon name={icon} size={18} color={colors.onGreen} />}
        {showDone && <Ionicons name="checkmark-circle" size={20} color={colors.onGreen} />}
        <Text style={[styles.label, compact && styles.compactLabel, { color: colors.onGreen }]}>{text}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: size.controlLg,
    borderRadius: radius.button,
    backgroundColor: colors.greenFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  compact: { minHeight: size.touch, borderRadius: 10, paddingHorizontal: 12 },
  off: { opacity: 0.6 },
  pressed: { opacity: 0.88 },
  // 큰 글꼴: 문구가 줄바꿈되며 버튼이 늘어난다(잘리지 않게 flexShrink, 높이는 minHeight만)
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, maxWidth: '100%' },
  compactLabel: { fontSize: 13 },
  label: { ...font.button, lineHeight: 24, textAlign: 'center', flexShrink: 1 },
});
