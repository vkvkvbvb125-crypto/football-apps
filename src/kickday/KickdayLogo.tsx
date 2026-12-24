// src/kickday/KickdayLogo.tsx — K 심벌(docs/kickday-kit/web/assets/Kickday-K.svg 그대로) + 'Kickday' 글자
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Text } from '../components/nativeText';
import { color } from './tokens';

export function KickdayMark({ size }: { size: number }) {
  return (
    <Svg width={size * 1.1} height={size} viewBox="0 0 110 100">
      <Defs>
        <LinearGradient id="kdMain" x1="0" y1="0" x2="1" y2="1">
          <Stop stopColor="#8dffc2" />
          <Stop offset="1" stopColor="#14e795" />
        </LinearGradient>
        <LinearGradient id="kdTail" x1="0" y1="0" x2="1" y2="1">
          <Stop stopColor="#015e4e" />
          <Stop offset="1" stopColor="#5bffcb" />
        </LinearGradient>
      </Defs>
      <Path fill="url(#kdTail)" d="M39.6 72 60.5 53 90.2 98H60.5Z" />
      <Path fill="url(#kdMain)" d="M0 96 30.8 7H58.3L31.9 57 80.3 7H110L34.1 78 0 99Z" />
    </Svg>
  );
}

/** 시안 .framehead .brand — 글자 24, 심벌 1.1em×1em, 사이는 시안 그림에 맞춤 */
export function KickdayLogo({ size = 24 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="Kickday">
      <KickdayMark size={size} />
      <Text maxFontSizeMultiplier={1.2} style={[styles.word, { fontSize: size, lineHeight: size * 1.15 }]}>Kickday</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  word: { color: color.text, fontWeight: '800', fontStyle: 'italic', letterSpacing: -1.3 },
});
