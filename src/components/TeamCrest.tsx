// 팀 문장(.crest) — 방패 + 빗금 + 팀 이름 앞 두 글자
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { Text } from './nativeText';
import { colors } from '../theme';

const SHIELD = 'M28 0 54.9 7.4 52.1 43.4 43.1 53.3 28 62 12.9 53.3 3.9 43.4 1.1 7.4Z';

export function TeamCrest({ name, size = 56, onForest }: { name: string; size?: number; /** 초록 카드 위 — 면이 같은 색이라 어두운 바탕과 민트 테두리로 띄운다(.clublogo) */ onForest?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={[styles.box, { width: size, height: (size * 62) / 56 }]} accessible={false}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 56 62">
        <Defs><ClipPath id={id}><Path d={SHIELD} /></ClipPath></Defs>
        <G clipPath={`url(#${id})`}>
          <Rect width={56} height={62} fill={onForest ? '#11241D' : colors.heroTop} />
          {[0, 1, 2, 3].map((i) => <Path key={i} d={`M${i * 24 - 26} 62 L${i * 24} 0 h11 L${i * 24 - 15} 62 Z`} fill="#fff" fillOpacity={0.07} />)}
          {onForest && <Path d={SHIELD} fill="none" stroke="#70F1AF" strokeOpacity={0.5} strokeWidth={2} />}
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
