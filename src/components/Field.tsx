// 알약형 입력칸 한 벌 — 아이콘(선택) + 입력 + 오른쪽 버튼(선택). 포커스되면 테두리가 초록으로 바뀐다.
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { TextInput } from './nativeText';
import { chipTones, colors, font, radius, size } from '../theme';

type Props = React.ComponentProps<typeof TextInput> & {
  icon?: keyof typeof Ionicons.glyphMap;
  right?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
};

export function Field({ icon, right, containerStyle, style, onFocus, onBlur, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, focused && styles.focused, !icon && styles.noIcon, containerStyle]}>
      {icon && <Ionicons name={icon} size={18} color={focused ? colors.green : colors.textMuted} />}
      <TextInput
        style={[styles.input, styles.noOutline, style]}
        placeholderTextColor={colors.placeholder}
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
    </View>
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
    borderColor: chipTones.off.line,
    backgroundColor: colors.fieldBg,
  },
  noIcon: { paddingRight: 20 },
  focused: { borderColor: colors.green, backgroundColor: colors.fieldBgFocus },
  input: { flex: 1, alignSelf: 'stretch', paddingVertical: 0, color: colors.text, ...font.input },
  // 웹 기본 포커스 링(outline: auto)은 끈다 — 포커스 표시는 바깥 알약 테두리가 맡는다. RN 타입엔 'none'이 없어 캐스팅한다
  noOutline: { outlineStyle: 'none' } as unknown as TextStyle,
});
