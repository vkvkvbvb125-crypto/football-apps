import { StyleSheet, View } from 'react-native';
import { colors } from '../theme';

/** 화면 바탕 — 패키지는 평평한 #0E1113 한 색이다 */
export function ScreenBackground() {
  return (
    <View testID="screen-bg" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgRoot }]} pointerEvents="none" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
  );
}
