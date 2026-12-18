import { Pressable as NativePressable, StyleSheet, type PressableProps } from 'react-native';
import { size } from '../theme';

/** Keep icon and text actions tappable even on web, where hitSlop alone is insufficient. */
export function Pressable({ style, ...props }: PressableProps) {
  return (
    <NativePressable
      {...props}
      style={(state) => [
        styles.target,
        !style && styles.center,
        typeof style === 'function' ? style(state) : style,
        state.pressed && props.onPress && typeof style !== 'function' && styles.pressed,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  target: { minHeight: size.touch, minWidth: size.touch },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.76 },
});
