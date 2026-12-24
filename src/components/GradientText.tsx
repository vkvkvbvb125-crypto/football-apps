// 강조 글자 — 왼쪽에서 오른쪽으로 연두 → 민트 → 청록. 화면마다 많아야 한 곳, 큰 제목의 강조어와 핵심 금액에만 쓴다(목록은 DESIGN.md).
// 그림(SVG)이나 마스크가 아니라 글자마다 색을 나눠 준 보통 <Text>다: 글자 확대, 줄바꿈, 긴 금액, 낭독이 다른 글과 똑같이 되고
// 어느 기기에서도 글자가 사라지지 않는다. 색을 못 받으면 바탕색인 민트 한 색으로 보인다.
import { Platform, Text as Letter, type StyleProp, type TextStyle } from 'react-native';
import { Text } from './nativeText';
import { keepWords } from '../lib/keepWords';
import { mixAt } from '../lib/mixColor';
import { colors, gradients } from '../theme';

export function GradientText({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  // Android 는 낱말 이음표를 앞 글자에 붙여 둔다 (lib/keepWords)
  const letters = (Platform.OS === 'android' ? keepWords(children) : children).match(/.\u2060?/gsu) ?? [];
  return (
    <Text accessibilityLabel={children} style={[style, { color: colors.green }]}>
      {letters.map((c, i) => <Letter key={i} style={{ color: mixAt(gradients.accent, letters.length > 1 ? i / (letters.length - 1) : 0.5) }}>{c}</Letter>)}
    </Text>
  );
}
