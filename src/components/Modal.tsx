import { useEffect, useRef, useState } from 'react';
import { Animated, Modal as NativeModal, useWindowDimensions, type ModalProps } from 'react-native';
import { reduceMotion, springs } from '../lib/motion';

/**
 * RN Modal 대체. 투명 + slide 시트만 시간 기반 슬라이드 대신 스프링으로 올라오고 내려간다
 * (닫을 때도 다 내려간 뒤 사라진다). '동작 줄이기'면 모든 slide를 페이드로. 나머지는 RN Modal 그대로.
 */
export function Modal({ visible = true, animationType, transparent, children, ...props }: ModalProps) {
  const { height } = useWindowDimensions();
  const springy = !!transparent && animationType === 'slide' && !reduceMotion();
  const y = useRef(new Animated.Value(height)).current;
  const [shown, setShown] = useState(visible);

  useEffect(() => {
    if (!springy) return;
    if (visible) {
      setShown(true);
      Animated.spring(y, { toValue: 0, ...springs.sheetIn, useNativeDriver: true }).start();
    } else {
      Animated.spring(y, { toValue: height, ...springs.sheetOut, useNativeDriver: true }).start(
        ({ finished }) => finished && setShown(false)
      );
    }
  }, [visible, springy]);

  if (!springy) {
    return (
      <NativeModal
        {...props}
        visible={visible}
        transparent={transparent}
        animationType={animationType === 'slide' && reduceMotion() ? 'fade' : animationType}
      >
        {children}
      </NativeModal>
    );
  }
  return (
    <NativeModal {...props} visible={visible || shown} transparent animationType="none">
      <Animated.View pointerEvents={visible ? 'auto' : 'none'} style={{ flex: 1, transform: [{ translateY: y }] }}>
        {children}
      </Animated.View>
    </NativeModal>
  );
}
