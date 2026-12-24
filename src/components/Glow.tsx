// 시작 화면들(.intro·.login)의 바탕 — 위쪽 초록 빛 + 빛나는 공 그림
import { useId } from 'react';
import { Image, StyleSheet, useWindowDimensions, View, type ImageStyle, type StyleProp } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme';

/** 가운데가 폭 50%·높이 24%, 반지름이 폭 80%·높이 47%인 타원. 웹의 SVG 는 rx·ry 를 모르므로 사각형 크기로 타원을 만든다 */
export function Glow() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // 웹은 여러 화면이 한 문서에 있어 id 가 겹치면 안 된다
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgRoot }]} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`glow${id}`}>
            <Stop offset="0" stopColor="#144331" stopOpacity="1" />
            <Stop offset="0.95" stopColor="#144331" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="-30%" y="-23%" width="160%" height="94%" fill={`url(#glow${id})`} />
      </Svg>
    </View>
  );
}

/** height 를 비우면 시안 크기(256), 짧은 화면에서는 높이의 30% — 글과 버튼이 한 화면에 남게 */
export function BallArt({ height, style }: { height?: number; style?: StyleProp<ImageStyle> }) {
  const screen = useWindowDimensions().height;
  return <Image source={require('../kickday/assets/ball.png')} accessible={false} resizeMode="contain" style={[styles.ball, { height: height ?? Math.min(256, Math.round(screen * 0.3)) }, style] as ImageStyle[]} />;
}

const styles = StyleSheet.create({ ball: { width: '100%', maxWidth: 304, alignSelf: 'center' } });
