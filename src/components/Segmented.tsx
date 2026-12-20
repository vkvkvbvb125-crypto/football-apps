// 화면 안 세그먼트 탭 한 벌 — 선택 표시 알약이 고른 칸으로 미끄러져 간다(200ms, 네이티브 드라이버).
// '동작 줄이기'면 바로 옮겨 간다. 칸 문구는 큰 글꼴에서 줄바꿈되며 칸이 늘어난다(잘리지 않게).
// 하단 탭 바는 자체 버블이 있어 여기 쓰지 않는다.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { reduceMotion } from '../lib/motion';
import { colors, radius } from '../theme';

interface Props<K extends string> {
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const PAD = 4;
const GAP = 6;

export function Segmented<K extends string>({ options, value, onChange, accessibilityLabel, style }: Props<K>) {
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
    Animated.timing(x, { toValue: to, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, itemW]);

  return (
    <View
      style={[styles.track, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {itemW > 0 && <Animated.View pointerEvents="none" style={[styles.pill, { width: itemW, transform: [{ translateX: x }] }]} />}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={styles.item}
          >
            <Text style={[styles.text, on && styles.textOn]}>{o.label}</Text>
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
    borderRadius: radius.button,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 11,
    backgroundColor: colors.greenSurface,
    borderWidth: 1,
    borderColor: colors.greenDeep,
  },
  item: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 11 },
  text: { color: colors.tabIdle, fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  textOn: { color: colors.green },
});
