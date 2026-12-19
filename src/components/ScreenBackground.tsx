import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, colors, gradients } from '../theme';

export const ScreenBackground = memo(function ScreenBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={gradients.screen}
        locations={[0, 0.42, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[alpha(colors.green, 0.05), alpha(colors.green, 0)]}
        style={{ height: '28%' }} />
    </View>
  );
});
