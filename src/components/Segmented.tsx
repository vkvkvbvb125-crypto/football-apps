// 화면 안 세그먼트 탭 한 벌 — 선택 표시 알약이 고른 칸으로 미끄러져 간다(200ms, 네이티브 드라이버).
// '동작 줄이기'면 바로 옮겨 간다. 칸 문구는 큰 글꼴에서 줄바꿈되며 칸이 늘어난다(잘리지 않게).
// 하단 탭 바는 자체 버블이 있어 여기 쓰지 않는다.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { reduceMotion, springs } from '../lib/motion';
import { colors, font, radius } from '../theme';

interface Props<K extends string> {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  /** 화면을 통째로 바꾸는 탭(.xtabs) — 고른 칸을 민트 면으로 채운다 */
  solid?: boolean;
}

const PAD = 2;
const GAP = 8;

export function Segmented<K extends string>({ options, value, onChange, accessibilityLabel, style, solid }: Props<K>) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const itemW = width > 0 ? (width - PAD * 2 - GAP * (options.length - 1)) / options.length : 0;
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);

  useEffect(() => {
    if (!itemW) return;
    const to = index * (itemW + GAP);
    if (!placed.current || reduceMotion()) {
      x.setValue(to);
      placed.current = true;
      return;
    }
    Animated.spring(x, { toValue: to, ...springs.toggle, useNativeDriver: true }).start();
  }, [index, itemW]);

  return (
    <View
      style={[styles.track, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {itemW > 0 && <Animated.View pointerEvents="none" style={[styles.pill, solid && styles.solid, { width: itemW, transform: [{ translateX: x }] }]} />}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            aria-selected={on}
            style={styles.item}
          >
            <Text style={[styles.text, on && (solid ? styles.textSolid : styles.textOn)]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: GAP,
    padding: PAD,
    borderRadius: radius.control,
    backgroundColor: colors.card,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 10,
    backgroundColor: colors.modalRaised,
  },
  item: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
  text: { color: colors.textBody, ...font.control, ...font.num, lineHeight: 24, textAlign: 'center' },
  textOn: { color: colors.green },
  solid: { backgroundColor: colors.greenFill },
  textSolid: { color: colors.onGreen, fontWeight: '800' },
});
