import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

// Transparent frame from orbRenderer. Tabs share the bitmap without GL contexts.
export function PlanetStill({ size, style }: { size: number; style?: ViewStyle }) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Image source={require('../../assets/planet.png')} accessible={false} fadeDuration={0}
        style={[StyleSheet.absoluteFill, { width: size, height: size }]} />
    </View>
  );
}
