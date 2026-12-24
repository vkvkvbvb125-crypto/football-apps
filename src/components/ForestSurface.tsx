// 초록 카드 면 — 홈 경기 카드(.page .hero)와 배너(.banner). 화면에서 가장 중요한 카드 하나에만 쓴다.
import { useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, radius } from '../theme';

export function ForestSurface({ kind = 'banner', style, children }: { /** arena = 점수판(왼쪽 초록·오른쪽 파랑 빛), bar = 매치데이 경기 정보 줄 */ kind?: 'hero' | 'banner' | 'bill' | 'arena' | 'bar'; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // 웹은 여러 화면이 한 문서에 있어 id 가 겹치면 안 된다
  const hero = kind === 'hero';
  const bill = kind === 'bill'; // .billbox — 정산 금액 카드
  if (kind === 'arena' || kind === 'bar') {
    return (
      <View style={[styles.base, kind === 'arena' ? styles.arena : styles.bar, style]}>
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={`b${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#124432" /><Stop offset="1" stopColor="#142E26" /></LinearGradient>
            {([['m', 0, 0.12, 0.85, 0.75, '#174E37'], ['s', 0.9, 0.25, 0.76, 0.64, '#263D55']] as const).map(([k, cx, cy, rx, ry, c]) => (
              <RadialGradient key={k} id={`${k}${id}`} cx={cx} cy={cy} rx={rx} ry={ry} fx={cx} fy={cy}><Stop offset="0" stopColor={c} stopOpacity="1" /><Stop offset="1" stopColor={c} stopOpacity="0" /></RadialGradient>
            ))}
          </Defs>
          {(kind === 'arena' ? [`s${id}`, `m${id}`] : [`b${id}`]).map((g) => <Rect key={g} width="100%" height="100%" fill={`url(#${g})`} />)}
        </Svg>
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.base, hero ? styles.hero : styles.banner, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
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
      </Svg>
      {/* .banner:before — 오른쪽 절반의 옅은 빗금 */}
      {kind === 'banner' && (
        <Svg style={styles.stripes} width="100%" height="100%" viewBox="0 0 160 125" preserveAspectRatio="xMaxYMid slice">
          {[0, 1, 2, 3, 4, 5].map((i) => <Path key={i} d={`M${i * 44 - 40} 125 L${i * 44 + 48} 0 h20 L${i * 44 - 20} 125 Z`} fill="#fff" fillOpacity={0.035} />)}
        </Svg>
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
  stripes: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '51%' },
});
