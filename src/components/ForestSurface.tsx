// 초록 카드 면 — 홈 경기 카드(.page .hero)와 배너(.banner). 화면에서 가장 중요한 카드 하나에만 쓴다.
import { useId, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors, radius } from '../theme';

export function ForestSurface({ kind = 'banner', style, children }: { kind?: 'hero' | 'banner'; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // 웹은 여러 화면이 한 문서에 있어 id 가 겹치면 안 된다
  const hero = kind === 'hero';
  return (
    <View style={[styles.base, hero ? styles.hero : styles.banner, style]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.heroTop} />
            <Stop offset="0.58" stopColor={hero ? colors.heroMid : '#152F27'} />
            <Stop offset="1" stopColor={hero ? '#142823' : '#172926'} />
          </LinearGradient>
          <RadialGradient id={`g${id}`} cx="0.86" cy="0.14" rx="0.66" ry="0.7" fx="0.86" fy="0.14">
            <Stop offset="0" stopColor="#0d593a" stopOpacity="1" />
            <Stop offset="0.99" stopColor="#0d593a" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#l${id})`} />
        {hero && <Rect width="100%" height="100%" fill={`url(#g${id})`} />}
      </Svg>
      {/* .banner:before — 오른쪽 절반의 옅은 빗금 */}
      {!hero && (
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
  stripes: { position: 'absolute', top: 0, bottom: 0, right: 0, width: '51%' },
});
