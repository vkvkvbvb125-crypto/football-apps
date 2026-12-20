import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable as NativePressable, StyleSheet, type PressableProps } from 'react-native';
import { reduceMotion } from '../lib/motion';
import { size } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(NativePressable);

type Props = PressableProps & {
  /** 누르는 동안 살짝 작아졌다 돌아온다. 화면 전체를 덮는 배경(오버레이)·탭 삼키는 카드는 false */
  scaleOnPress?: boolean;
};

/**
 * 앱의 눌리는 요소 공용 래퍼.
 * - 웹에서도 hitSlop만으론 부족해 최소 터치 영역을 보장한다.
 * - 눌림 반응: 0.97로 줄었다가 복귀(네이티브 드라이버, 90ms/160ms). '동작 줄이기'면 크기 대신 기존 투명도만.
 */
export function Pressable({ style, scaleOnPress = true, onPressIn, onPressOut, ...props }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const scales = scaleOnPress && !!props.onPress && !props.disabled;
  // 누른 채 비활성화되면(예: 로그인 → 진행 중) onPressOut이 안 올 수 있다 — 줄어든 채 남지 않게 되돌린다
  useEffect(() => {
    if (!scales) scale.setValue(1);
  }, [scales]);
  const to = (toValue: number) =>
    Animated.timing(scale, {
      toValue,
      duration: toValue < 1 ? 90 : 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  const own = typeof style === 'function' ? style({ pressed, hovered: false } as never) : style;
  return (
    <AnimatedPressable
      {...props}
      onPressIn={(e) => {
        setPressed(true);
        if (scales && !reduceMotion()) to(0.97);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        to(1);
        onPressOut?.(e);
      }}
      style={[
        styles.target,
        !style && styles.center,
        own,
        pressed && props.onPress && typeof style !== 'function' && styles.pressed,
        scaleOnPress && !!props.onPress && { transform: [{ scale }] },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  target: { minHeight: size.touch, minWidth: size.touch },
  center: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.76 },
});
