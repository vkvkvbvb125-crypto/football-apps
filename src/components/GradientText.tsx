// 한 줄짜리 제목 핵심어에 그라데이션을 입힌다 (MaskedView 없이 SVG 텍스트로).
// 줄 전체 폭을 쓰고 가운데 정렬한다 — 줄바꿈이 필요한 긴 문장에는 쓰지 않는다.
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { PRETENDARD } from '../lib/fonts';
import { gradients } from '../theme';

export function GradientText({ text, fontSize, lineHeight, id }: { text: string; fontSize: number; lineHeight: number; id: string }) {
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={{ width: '100%', height: lineHeight }}>
      <Svg width="100%" height={lineHeight}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            {gradients.title.map((c, i) => (
              <Stop key={c} offset={i / (gradients.title.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <SvgText
          x="50%"
          y={lineHeight / 2 + fontSize * 0.36}
          textAnchor="middle"
          fontSize={fontSize}
          fontFamily={PRETENDARD['800']}
          fontWeight="800"
          letterSpacing={-0.8}
          fill={`url(#${id})`}
        >
          {text}
        </SvgText>
      </Svg>
    </View>
  );
}
