// 알약형 입력칸 한 벌 — 아이콘(선택) + 입력 + 오른쪽 버튼(선택). 포커스되면 테두리가 초록으로 바뀐다.
// error면 테두리가 오류색이 되고, 오류가 새로 생길 때 한 번 가볍게 흔들린다('동작 줄이기'면 색만).
import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Animated, Easing, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { TextInput } from './nativeText';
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
        focused && styles.focused,
        error && styles.error,
        !icon && styles.noIcon,
        containerStyle,
        { transform: [{ translateX: shake }] },
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={error ? colors.danger : focused ? colors.green : colors.textMuted} />}
      <TextInput
        style={[styles.input, styles.noOutline, style]}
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

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: size.controlLg,
    paddingLeft: 20,
    paddingRight: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.fieldLine,
    backgroundColor: colors.fieldBg,
  },
  noIcon: { paddingRight: 20 },
  focused: { borderColor: colors.green, backgroundColor: colors.fieldBgFocus },
  error: { borderColor: colors.danger },
  input: { flex: 1, alignSelf: 'stretch', paddingVertical: 0, color: colors.text, ...font.input },
  // 웹 기본 포커스 링(outline: auto)은 끈다 — 포커스 표시는 바깥 알약 테두리가 맡는다. RN 타입엔 'none'이 없어 캐스팅한다
  noOutline: { outlineStyle: 'none' } as unknown as TextStyle,
});
