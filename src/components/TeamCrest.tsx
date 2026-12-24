// 팀 문장(.crest) — 방패 + 빗금 + 팀 이름 앞 두 글자
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { Text } from './nativeText';
import { colors } from '../theme';

const SHIELD = 'M28 0 54.9 7.4 52.1 43.4 43.1 53.3 28 62 12.9 53.3 3.9 43.4 1.1 7.4Z';

export function TeamCrest({ name, size = 56 }: { name: string; size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={[styles.box, { width: size, height: (size * 62) / 56 }]} accessible={false}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 56 62">
        <Defs><ClipPath id={id}><Path d={SHIELD} /></ClipPath></Defs>
        <G clipPath={`url(#${id})`}>
          <Rect width={56} height={62} fill={colors.heroTop} />
          {[0, 1, 2, 3].map((i) => <Path key={i} d={`M${i * 24 - 26} 62 L${i * 24} 0 h11 L${i * 24 - 15} 62 Z`} fill="#fff" fillOpacity={0.07} />)}
        </G>
      </Svg>
      <Text maxFontSizeMultiplier={1} style={[styles.text, { fontSize: Math.round(size * 0.34) }]}>{Array.from(name.replace(/\s/g, '')).slice(0, 2).join('').toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.green, fontWeight: '800', letterSpacing: -1 },
});
