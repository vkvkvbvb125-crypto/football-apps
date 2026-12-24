// 시작 화면들(.intro·.login)의 바탕 — 위쪽 초록 빛 + 빛나는 공 그림
import { useId } from 'react';
import { Image, StyleSheet, useWindowDimensions, View, type ImageStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OPENING_LOGO } from '../kickday/KickdayLogo';
import { colors } from '../theme';

/** 공이 놓이는 곳(높이 30%)을 가운데로 둔, 반지름이 폭 80%·높이 47%인 타원. 웹의 SVG 는 rx·ry 를 모르므로 사각형 크기로 타원을 만든다 */
export function Glow({ strength = 1 }: { /** 빛의 세기 0~1 */ strength?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // 웹은 여러 화면이 한 문서에 있어 id 가 겹치면 안 된다
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgRoot }]} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`glow${id}`}>
            <Stop offset="0" stopColor="#144331" stopOpacity={strength} />
            <Stop offset="0.95" stopColor="#144331" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="-30%" y="-17%" width="160%" height="94%" fill={`url(#glow${id})`} />
      </Svg>
    </View>
  );
}

/** 스플래시·로그인에서 로고가 화면 정중앙에 오도록 그 위에 두는 칸의 높이(안전 영역 안쪽 기준). 네이티브 시작 그림 → 첫 화면 → 로그인에서 로고가 움직이지 않는다.
 *  below: 로고 아래에 꼭 보여야 하는 높이. 짧은 화면에서는 그만큼 로고가 올라간다 */
export function useAboveLogo(below = 0) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const half = (OPENING_LOGO * 1.15) / 2;
  return Math.max(0, Math.min(height / 2, height - bottom - below - half) - half - top);
}

/** 시안 크기는 256, 짧은 화면에서는 높이의 30% — 글과 버튼이 한 화면에 남게 */
export const ballHeight = (screen: number) => Math.min(256, Math.round(screen * 0.3));

export function BallArt({ height }: { height?: number }) {
  const screen = useWindowDimensions().height;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={[styles.ball, { height: height ?? ballHeight(screen) }]} accessible={false}>
      {/* 그림에는 빛만 있다 — 공 뒤와 바닥에 어두운 층을 깔아 공이 바탕에서 떠 보이게 */}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 624 544" pointerEvents="none">
        <Defs>
          <RadialGradient id={`d${id}`}>
            <Stop offset="0" stopColor="#040908" stopOpacity="0.62" />
            <Stop offset="0.55" stopColor="#040908" stopOpacity="0.36" />
            <Stop offset="1" stopColor="#040908" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x={52} y={52} width={520} height={440} fill={`url(#d${id})`} />
        <Rect x={92} y={436} width={440} height={108} fill={`url(#d${id})`} />
      </Svg>
      <Image source={require('../kickday/assets/ball.png')} accessible={false} resizeMode="contain" style={styles.fill as ImageStyle} />
    </View>
  );
}

const styles = StyleSheet.create({ ball: { width: '100%', maxWidth: 304, alignSelf: 'center' }, fill: { width: '100%', height: '100%' } });
