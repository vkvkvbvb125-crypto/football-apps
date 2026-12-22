import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgLinear, RadialGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alpha, colors, gradients } from '../theme';

// 구체 빛 배경 (captures/split-layout-bg-glow 시안 A "절제"). 전부 다크 그린~초록 안의 색.
const GLOW = { core: '#17452F', mid: '#0E2C20', edge: '#0A1F17', rim: 0.18, spill: 0.10, floor: 0.04 };

// 화면 위로 대부분 잘린 구체 하나 + 아래로 번지는 빛 + 바닥 반사.
// 노치·상태 표시줄 높이만큼 내려서 구체 가장자리가 기기마다 같은 자리(상단 바 아래)에 오게 한다.
function Glow() {
  const top = useSafeAreaInsets().top;
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // 웹은 탭 화면들이 한 문서에 같이 있어 id가 겹치면 안 된다
  const cy = -250 + top;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <RadialGradient id={`orb${id}`} cx="0.5" cy="0.78" fx="0.5" fy="0.95" r="0.62">
          <Stop offset="0" stopColor={GLOW.core} />
          <Stop offset="0.55" stopColor={GLOW.mid} />
          <Stop offset="1" stopColor={GLOW.edge} />
        </RadialGradient>
        <SvgLinear id={`rim${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.94" stopColor={colors.green} stopOpacity={0} />
          <Stop offset="1" stopColor={colors.green} stopOpacity={GLOW.rim} />
        </SvgLinear>
        <RadialGradient id={`spill${id}`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={colors.green} stopOpacity={GLOW.spill} />
          <Stop offset="0.45" stopColor={colors.green} stopOpacity={GLOW.spill * 0.35} />
          <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`floor${id}`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={colors.green} stopOpacity={GLOW.floor} />
          <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx="50%" cy={80 + top} rx="360" ry="560" fill={`url(#spill${id})`} />
      <Ellipse cx="50%" cy="100%" rx="320" ry="180" fill={`url(#floor${id})`} />
      <Circle cx="50%" cy={cy} r="320" fill={`url(#orb${id})`} />
      <Circle cx="50%" cy={cy} r="319" fill="none" stroke={`url(#rim${id})`} strokeWidth={2} />
    </Svg>
  );
}

/** glow: 홈·매치데이의 구체 빛 배경. 없으면 기존 배경(위쪽 옅은 초록 띠) */
export const ScreenBackground = memo(function ScreenBackground({ glow = false }: { glow?: boolean }) {
  return (
    <View testID="screen-bg" style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={gradients.screen}
        locations={[0, 0.42, 1]} style={StyleSheet.absoluteFill} />
      {glow ? <Glow /> : (
        <LinearGradient colors={[alpha(colors.green, 0.05), alpha(colors.green, 0)]}
          style={{ height: '28%' }} />
      )}
    </View>
  );
});
