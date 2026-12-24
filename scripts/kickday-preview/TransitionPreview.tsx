// ?transition=dissolve | floodlight | roll. 미리보기에서만 예시 이메일 로그인과 실제 홈을 함께 렌더링한다.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { EmailLoginScreen } from '../../src/features/auth/screens/EmailLoginScreen';
import { useAuthStore } from '../../src/features/auth/stores/authStore';
import { reduceMotion, useReduceMotion } from '../../src/lib/motion';
import { supabase } from '../../src/lib/supabase';
import { colors } from '../../src/theme';

const ball = require('../../src/kickday/assets/ball.png');
const duration = 864;
const fill = StyleSheet.absoluteFill;
const layer = { position: 'absolute' } as const;
const noop = () => {};
type Props = { option: string | null; children: ReactNode };
type Cue = { t: Animated.Value; w: number; h: number };
const curve = (t: Animated.Value, inputRange: number[], outputRange: number[]) =>
  t.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

export function TransitionPreview({ option, children }: Props) {
  if (!option || !['dissolve', 'floodlight', 'roll'].includes(option)) return <>{children}</>;
  return <Stage option={option}>{children}</Stage>;
}

function Stage({ option, children }: Props) {
  const { width: w, height: h } = useWindowDimensions();
  const [t] = useState(() => new Animated.Value(0));
  const [phase, setPhase] = useState<'email' | 'playing' | 'home'>('email');
  const reduced = useReduceMotion();
  useEffect(() => {
    const original = supabase.auth.signInWithPassword;
    supabase.auth.signInWithPassword = async () => {
      await new Promise(resolve => setTimeout(resolve, 320));
      setPhase(reduceMotion() ? 'home' : 'playing');
      const session = useAuthStore.getState().session!;
      return { data: { session, user: session.user }, error: null };
    };
    return () => { supabase.auth.signInWithPassword = original; };
  }, []);
  useEffect(() => {
    if (phase !== 'playing') return;
    if (reduced) { setPhase('home'); return; }
    const play = Animated.timing(t, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true });
    play.start(({ finished }) => { if (finished) setPhase('home'); });
    return () => play.stop();
  }, [phase, reduced, t]);

  const done = phase === 'home';
  return (
    <>
      <Animated.View style={{ flex: 1, transform: [{ translateY: !done && option === 'dissolve' ? curve(t, [0.42, 0.72, 0.9, 1], [44, 10, 1, 0]) : 0 }] }}>
        {children}
      </Animated.View>
      {!done && <View style={fill} testID={phase === 'playing' ? 'option-playing' : 'option-ready'}>
        {option === 'roll' ? <Roll t={t} w={w} h={h} /> : option === 'dissolve' ? <Dissolve t={t} w={w} h={h} /> : <Floodlight t={t} w={w} h={h} />}
        <Animated.View style={[fill, { opacity: curve(t, [0, option === 'roll' ? 0.19 : 0.13], [1, 0]) }]}>
          <EmailLoginScreen navigation={{ goBack: noop, navigate: noop }} route={{ params: {} }} />
        </Animated.View>
      </View>}
    </>
  );
}

function Glow({ id }: { id: string }) {
  return <Svg width="100%" height="100%">
    <Defs><RadialGradient id={id}>
      <Stop offset="0" stopColor={colors.text} />
      <Stop offset="0.2" stopColor={colors.green} stopOpacity={0.8} />
      <Stop offset="0.56" stopColor={colors.green} stopOpacity={0.22} />
      <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
    </RadialGradient></Defs>
    <Rect width="100%" height="100%" fill={`url(#${id})`} />
  </Svg>;
}

function Dissolve({ t, w, h }: Cue) {
  const y = h * 0.47;
  return <>
    <Animated.View style={[fill, { backgroundColor: colors.bgRoot, opacity: curve(t, [0.49, 0.63, 0.82, 1], [1, 0.68, 0.12, 0]) }]} />
    <Animated.View style={[layer, { top: y - 95, left: w / 2 - 112, opacity: curve(t, [0.06, 0.16, 0.28, 0.38, 0.48], [0, 1, 1, 0.64, 0]) }]}>
      <Image source={ball} style={{ width: 224, height: 195 }} />
    </Animated.View>
    <Animated.View style={[layer, { width: w, height: w, top: y - w / 2, opacity: curve(t, [0.18, 0.36, 0.47, 0.67, 0.94], [0, 0.65, 1, 0.28, 0]), transform: [{ scale: curve(t, [0.18, 0.38, 0.5, 0.75, 0.94], [0.16, 0.62, 1.34, 2.3, 2.7]) }] }]}>
      <Glow id="melt" />
    </Animated.View>
    {Array.from({ length: 34 }, (_, i) => {
      const a = i * 2.4;
      const r = 64 + (i * 37 % 164);
      const d = 2 + i % 4;
      const u = curve(t, [0.28, 0.49, 0.72, 0.95], [0.18, 0.58, 0.91, 1]);
      return <Animated.View key={i} style={[layer, {
        left: w / 2, top: y, width: d, height: d, borderRadius: d, backgroundColor: i % 3 ? colors.green : colors.text,
        opacity: curve(t, [0.23 + i % 5 * 0.025, 0.47, 0.63 + i % 6 * 0.05], [0, 0.94, 0]),
        transform: [{ translateX: Animated.multiply(u, Math.cos(a) * r) }, { translateY: Animated.multiply(u, Math.sin(a) * r - 28) }],
      }]} />;
    })}
  </>;
}

function Floodlight({ t, w, h }: Cue) {
  return <>
    <Animated.View style={[fill, { backgroundColor: colors.bgRoot, opacity: curve(t, [0.22, 0.48, 0.8], [1, 0.56, 0]) }]} />
    <Animated.View style={[layer, { width: w, height: h * 1.6, transform: [{ translateY: curve(t, [0.22, 0.65, 0.94], [-h * 0.45, h * 0.32, h]) }] }]}>
      <Svg width={w} height={h * 1.6}>
        <Defs><LinearGradient id="curtain" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.bgRoot} stopOpacity={0} />
          <Stop offset="0.32" stopColor={colors.bgRoot} />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill="url(#curtain)" />
      </Svg>
    </Animated.View>
    {[0, 1].map(i => <Animated.View key={i} style={[fill, {
      opacity: curve(t, [0.08, 0.29, 0.45, 0.68, 0.91], [0, 0.85, 0.94, 0.28, 0]),
      transform: [{ scaleX: i ? -1 : 1 }, { translateY: curve(t, [0.08, 0.6, 0.91], [0, -12, -54]) }],
    }]}>
      <Svg width={w} height={h} viewBox="0 0 390 844" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`cone${i}`} x1="0" x2="0.4" y1="0" y2="1">
            <Stop offset="0" stopColor={colors.text} stopOpacity={0.72} />
            <Stop offset="0.34" stopColor={colors.green} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
          </LinearGradient>
          <RadialGradient id={`lamp${i}`}>
            <Stop offset="0" stopColor={colors.text} stopOpacity={0.84} />
            <Stop offset="0.28" stopColor={colors.green} stopOpacity={0.36} />
            <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {Array.from({ length: 12 }, (_, j) => <Path key={j}
          d={`M12 94 L97 72 L${460 + j * 19} 610 L${156 - j * 23} 720 Z`}
          fill={`url(#cone${i})`} opacity={0.09} />)}
        <Rect x="-86" y="-30" width="284" height="218" fill={`url(#lamp${i})`} />
        {Array.from({ length: 20 }, (_, j) => <Rect key={j} x={18 + j % 10 * 8} y={88 - j % 10 * 2 + Math.floor(j / 10) * 7} width={6} height={5} rx={1.5} fill={colors.text} />)}
      </Svg>
    </Animated.View>)}
  </>;
}

function Roll({ t, w, h }: Cue) {
  const r = 58;
  // Keep the card ball covered until the moving ball clears the right edge.
  const lead = w * 0.68;
  const travel = w + lead + r;
  const p = curve(t, [0.04, 0.16, 0.36, 0.62, 0.82, 0.96], [0, 0.09, 0.35, 0.69, 0.91, 1]);
  const x = Animated.multiply(p, travel);
  const y = h * 0.53;
  const edge = `M0 0 V${y - 184} C0 ${y - 58} ${lead} ${y - 124} ${lead} ${y} S${lead - 84} ${y + 180} ${lead - 84} ${h}`;
  return <>
    <Animated.View style={[layer, { left: -lead - r, top: 0, height: h, width: w + lead + r, transform: [{ translateX: x }] }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="edge" x1="0" x2="1" y1="0" y2="0">
            <Stop offset="0" stopColor={colors.green} stopOpacity={0.24} />
            <Stop offset="0.5" stopColor={colors.green} stopOpacity={0.9} />
            <Stop offset="1" stopColor={colors.green} stopOpacity={0.22} />
          </LinearGradient>
        </Defs>
        <Path d={`${edge} H${travel} V0 Z`}
          fill={colors.bgRoot} />
        <Path d={edge}
          fill="none" stroke="url(#edge)" strokeWidth={2} />
      </Svg>
    </Animated.View>
    <Animated.View style={[layer, { left: -2 * r, top: y - r, width: 2 * r, height: 2 * r, transform: [{ translateX: x }] }]}>
      <View style={[layer, { left: -r, top: -r, width: 4 * r, height: 4 * r, opacity: 0.58 }]}><Glow id="rolling" /></View>
      <Animated.View style={{ width: 2 * r, height: 2 * r, borderRadius: r, overflow: 'hidden',
        transform: [{ rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0rad', `${travel / r}rad`] }) }] }}>
        <Image source={ball} style={{ width: 624 * r / 166, height: 544 * r / 166, left: -149 * r / 166, top: -91 * r / 166 }} />
      </Animated.View>
    </Animated.View>
  </>;
}
