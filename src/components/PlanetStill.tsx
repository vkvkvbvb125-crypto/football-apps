import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors } from '../theme';
import { PlanetSpin } from './PlanetSpin';

// Transparent frame from orbRenderer. Tabs share the bitmap without GL contexts.
// glow: 홈 히어로처럼 카드 위에 얹을 때 뒤에 은은한 빛을 깐다.
// spin: 홈에서만 켠다 — 정지 이미지 대신 제자리에서 자전하는 구를 그린다.
export function PlanetStill({ size, style, glow, spin }: { size: number; style?: ViewStyle; glow?: boolean; spin?: boolean }) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      {glow && (
        <Svg width={size * 1.6} height={size * 1.6} style={{ position: 'absolute', left: -size * 0.3, top: -size * 0.3 }}>
          <Defs>
            <RadialGradient id="planetGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.green} stopOpacity={0.42} />
              <Stop offset="0.55" stopColor={colors.green} stopOpacity={0.12} />
              <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50%" cy="50%" r="50%" fill="url(#planetGlow)" />
        </Svg>
      )}
      {spin ? <PlanetSpin size={size} /> : (
        <Image source={require('../../assets/planet.png')} accessible={false} fadeDuration={0}
          style={[StyleSheet.absoluteFill, { width: size, height: size }]} />
      )}
    </View>
  );
}
