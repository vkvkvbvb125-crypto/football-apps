// 초록 카드 면 — 홈 경기 카드(.page .hero)와 배너(.banner). 화면에서 가장 중요한 카드 하나에만 쓴다.
import { useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, radius } from '../theme';

/** 빗금이 왼쪽으로 기우는 만큼 그리는 칸을 넓힌다 — 칸 끝에서 빗금이 세로로 잘려 보이지 않게 (높이 280 까지) */
const LEAN = 160;

/** 안쪽 여백이 있는 카드의 배경 그림. 네이티브는 '100%' 를 여백을 뺀 폭으로 계산해 Svg 를 바로 깔면 오른쪽과 아래가 32 만큼 비고 빛이 네모나게 끊긴다 — 카드 끝까지 펼친 View 를 채우게 한다 */
export function Backdrop({ children }: { children: ReactNode }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">{children}</Svg>
    </View>
  );
}

export function ForestSurface({ kind = 'banner', style, children }: { /** arena = 점수판(왼쪽 초록·오른쪽 파랑 빛), bar = 매치데이 경기 정보 줄 */ kind?: 'hero' | 'banner' | 'bill' | 'arena' | 'bar'; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // 웹은 여러 화면이 한 문서에 있어 id 가 겹치면 안 된다
  const hero = kind === 'hero';
  const bill = kind === 'bill'; // .billbox — 정산 금액 카드
  if (kind === 'arena' || kind === 'bar') {
    return (
      <View style={[styles.base, kind === 'arena' ? styles.arena : styles.bar, style]}>
        <Backdrop>
          <Defs>
            <LinearGradient id={`b${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#124432" /><Stop offset="1" stopColor="#142E26" /></LinearGradient>
            {([['m', 0, 0.12, 0.85, 0.75, '#174E37'], ['s', 0.9, 0.25, 0.76, 0.64, '#263D55']] as const).map(([k, cx, cy, rx, ry, c]) => (
              <RadialGradient key={k} id={`${k}${id}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy}><Stop offset="0" stopColor={c} stopOpacity="1" /><Stop offset="1" stopColor={c} stopOpacity="0" /></RadialGradient>
            ))}
          </Defs>
          {(kind === 'arena' ? [`s${id}`, `m${id}`] : [`b${id}`]).map((g) => <Rect key={g} width="100%" height="100%" fill={`url(#${g})`} />)}
        </Backdrop>
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.base, hero ? styles.hero : styles.banner, style]}>
      <Backdrop>
        <Defs>
          <LinearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={bill ? '#153E2E' : colors.heroTop} />
            <Stop offset="0.58" stopColor={hero ? colors.heroMid : bill ? '#17332A' : '#152F27'} />
            <Stop offset="1" stopColor={hero ? '#142823' : bill ? '#182322' : '#172926'} />
          </LinearGradient>
          <RadialGradient id={`g${id}`} cx={bill ? 0.96 : 0.86} cy={bill ? 0.05 : 0.14} rx={bill ? 0.67 : 0.66} ry={bill ? 0.67 : 0.7} fx={bill ? 0.96 : 0.86} fy={bill ? 0.05 : 0.14}>
            <Stop offset="0" stopColor={bill ? '#1A513D' : '#0d593a'} stopOpacity="1" />
            <Stop offset="0.99" stopColor={bill ? '#1A513D' : '#0d593a'} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#l${id})`} />
        {(hero || bill) && <Rect width="100%" height="100%" fill={`url(#g${id})`} />}
      </Backdrop>
      {/* .banner:before — 오른쪽 절반의 옅은 빗금. 위에서 아래로 옅어져 카드 높이 80% 에서 사라진다(시안 mask-image) */}
      {kind === 'banner' && (
        <View style={styles.stripes} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={`f${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="80%"><Stop offset="0" stopColor="#fff" stopOpacity="0.04" /><Stop offset="1" stopColor="#fff" stopOpacity="0" /></LinearGradient>
            </Defs>
            {Array.from({ length: 16 }, (_, i) => LEAN + 22 + i * 43).map((x) => <Path key={x} d={`M${x} 0 h21 L${x - 399} 600 h-21 Z`} fill={`url(#f${id})`} />)}
          </Svg>
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', padding: 16 },
  hero: { paddingBottom: 14, borderRadius: radius.hero, borderWidth: 1, borderColor: colors.heroBorder, backgroundColor: colors.heroMid },
  banner: { borderRadius: 20 },
  arena: { borderRadius: 19, backgroundColor: '#171E22' },
  bar: { borderRadius: 18 },
  stripes: { position: 'absolute', top: 0, bottom: 0, right: 0, left: '49%', marginLeft: -LEAN },
});
