// 선택형 칩·세그먼트·토글 한 벌. 어느 화면이든 같은 글자(font.control)·높이(44)·모서리(radius.control)를 쓰고,
// 선택/비선택은 면 그라데이션과 글자 색으로만 구분한다 — 선택해도 글자 크기·굵기는 바뀌지 않는다.
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { chipTones, font, radius, size, type ChipTone } from '../theme';

interface ChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  tone?: ChipTone;
  /** 두 번째 줄 보조 글자 (예: 즐겨찾기 구장 대관비) */
  sub?: string;
  /** 비선택일 때만 쓰는 글자 색 (예: 토·일 요일 칩) — chipTones.offAccent 에서 고른다 */
  offColor?: string;
  /** radio: 여럿 중 하나 · checkbox: 켜고 끄기 · button: 상태 없는 동작. 상태는 aria-checked 로 native·web 둘 다 읽힌다 */
  role?: 'button' | 'radio' | 'checkbox';
  style?: StyleProp<ViewStyle>;
}

export function Chip({ label, onPress, selected = false, tone = 'green', sub, offColor, role = 'button', style }: ChipProps) {
  const t = selected ? chipTones[tone] : chipTones.off;
  return (
    <Pressable
      onPress={onPress}
      role={role}
      aria-checked={role === 'button' ? undefined : selected}
      style={[styles.chip, { borderColor: t.line }, style]}
    >
      <LinearGradient colors={t.fill} style={StyleSheet.absoluteFill} />
      {/* 기본 크기에선 한 줄, 글자를 키우면 잘리지 않고 두 줄로 */}
      <Text style={[styles.label, { color: !selected && offColor ? offColor : t.text }]} numberOfLines={2}>
        {label}
      </Text>
      {!!sub && (
        <Text style={[styles.sub, { color: t.sub }]} numberOfLines={1}>
          {sub}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: size.touch,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    overflow: 'hidden',
  },
  label: { ...font.control, textAlign: 'center' },
  sub: { ...font.meta, marginTop: 2 },
});
