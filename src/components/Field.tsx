// 입력칸 한 벌 — 아이콘(선택) + 입력 + 오른쪽 버튼(선택). 포커스되면 테두리가 초록으로 바뀐다.
// error면 테두리가 오류색이 되고, 오류가 새로 생길 때 한 번 가볍게 흔들린다('동작 줄이기'면 색만).
import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Animated, Easing, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text, TextInput } from './nativeText';
import { reduceMotion } from '../lib/motion';
import { colors, font, radius, size } from '../theme';

type Props = React.ComponentProps<typeof TextInput> & {
  icon?: keyof typeof Ionicons.glyphMap;
  right?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  /** 이 칸과 관련된 오류가 있다 (문구는 화면이 따로 보여준다) */
  error?: boolean;
};

export function Field({ icon, right, containerStyle, style, onFocus, onBlur, error = false, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!error || reduceMotion()) return;
    shake.setValue(0);
    const step = (toValue: number) => Animated.timing(shake, { toValue, duration: 45, easing: Easing.linear, useNativeDriver: true });
    Animated.sequence([step(6), step(-6), step(4), step(-2), step(0)]).start();
  }, [error]);
  return (
    <Animated.View
      style={[
        styles.field,
        input.multiline && styles.area,
        focused && styles.focused,
        error && styles.error,
        !icon && !right && styles.noIcon,
        containerStyle,
        { transform: [{ translateX: shake }] },
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={error ? colors.danger : focused ? colors.green : colors.textMuted} />}
      <TextInput
        style={[styles.input, input.multiline && styles.areaInput, styles.noOutline, style]}
        placeholderTextColor={colors.placeholder}
        aria-invalid={error || undefined}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...input}
      />
      {right}
    </Animated.View>
  );
}

/** 입력칸 위 이름(.field) */
export function FieldLabel({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

/** 입력칸처럼 생겼지만 누르면 고르는 창이 열리는 칸 (날짜·시각) */
export function FieldButton({ label, value, onPress, style }: { label: string; value: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} accessibilityHint="눌러서 바꾸기" scaleOnPress={false} style={[styles.field, styles.noIcon, style]}>
      <Text style={styles.value}>{value}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.textBody, fontSize: 14, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4, marginTop: 16, marginBottom: 8 },
  value: { flex: 1, color: colors.text, ...font.input, ...font.num, lineHeight: 24 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: size.control,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldBg,
  },
  // 여러 줄 칸(textarea) — 시안처럼 테두리 없이 화면 바탕색 면
  area: { minHeight: 120, borderRadius: 14, borderColor: colors.bgRoot, backgroundColor: colors.bgRoot },
  areaInput: { minHeight: 118, paddingVertical: 12, lineHeight: 24, textAlignVertical: 'top' },
  noIcon: { paddingRight: 16 },
  focused: { borderColor: colors.green, backgroundColor: colors.fieldBgFocus },
  error: { borderColor: colors.danger },
  input: { flex: 1, alignSelf: 'stretch', paddingVertical: 0, color: colors.text, ...font.input },
  // 웹 기본 포커스 링(outline: auto)은 끈다 — 포커스 표시는 바깥 테두리가 맡는다. RN 타입엔 'none'이 없어 캐스팅한다
  noOutline: { outlineStyle: 'none' } as unknown as TextStyle,
});
