// 로그인부터 홈까지 하나의 시간축을 쓴다. 카드 측정은 공이 다가오는 동안만 한다.
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glow, ballHeight, useAboveLogo } from '../../components/Glow';
import { landing, loginAsked, useHandoff } from '../../lib/handoff';
import { colors } from '../../theme';
import { useReduceMotion, reduceMotion } from '../../lib/motion';
import { hasPendingInvite } from '../team/stores/pendingInviteStore';
import { useAuthStore } from './stores/authStore';

const DURATION = 820;
const PEAK = 0.48;
const LIMIT = 940;
const end = () => useHandoff.setState({ flying: false, landing: false });

export function LoginHandoff() {
  const flying = useHandoff((s) => s.flying);
  const social = useRef(false);
  useEffect(() => useAuthStore.subscribe((now, before) => {
    const source = loginAsked();
    if (now.session && !before.session && source && !reduceMotion()) {
      social.current = source === 'ball';
      // 늦게 나타나는 카드도 전환이 끝나기 전에는 자체 공을 그리지 않는다.
      useHandoff.setState({ flying: true, landing: true });
    }
  }), []);
  return flying ? <Flight social={social.current} /> : null;
}

function trajectory(width: number, w: number, social: boolean) {
  const clock = new Animated.Value(0);
  const curve = (inputRange: number[], outputRange: number[]) =>
    clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  // 원본에서 공의 지름은 그림 폭의 약 54%. 초점에 가장 가까울 때 화면 폭의 86%까지 찬다.
  const near = w * 0.54 / (width * 0.86);
  // 카드가 없으면 카메라를 지나 빛 속으로 빠져나간다.
  const depth = new Animated.Value(near * 0.68);
  const dx = new Animated.Value(width * 0.32);
  const dy = new Animated.Value(width * 0.18);
  const missing = new Animated.Value(1);
  // 깊이·위치가 같은 시계를 따라가므로 홈 측정이 끝나도 동작이 다시 시작되지 않는다.
  const progress = curve([PEAK, 0.54, 0.62, 0.72, 0.82, 0.9, 0.96], [0, 0.04, 0.23, 0.56, 0.83, 0.97, 1]);
  const toTarget = (value: Animated.Animated) => Animated.multiply(progress, value);
  const screen = (times: number[], fractions: number[]) => curve(times, fractions.map(v => v * width));

  // 원근 투영의 배율은 카메라와의 거리의 역수. 가장 가까울 때도 오른쪽으로 이동한다.
  const approach = curve([0, 0.12, 0.24, 0.36, 0.42, PEAK],
    [1, 0.81, 0.46, 0.15, 0.04, 0].map(v => near + v * (1 - near)));
  const scale = Animated.divide(1, Animated.add(approach, toTarget(Animated.subtract(depth, near))));
  const x = Animated.add(screen([0, 0.2, 0.36, PEAK, 0.56, 0.7, 0.9, 0.96], [0, 0.004, 0.017, 0.035, 0.051, 0.038, 0.004, 0]), toTarget(dx));
  const y = Animated.add(screen([0, 0.18, 0.32, PEAK, 0.54, 0.62, 0.72, 0.82, 0.9, 0.96], [0, 0.03, 0.084, 0.15, 0.157, 0.13, 0.077, 0.031, 0.006, 0]), toTarget(dy));
  const opacity = Animated.subtract(curve([0, 0.11], [social ? 1 : 0, 1]),
    Animated.multiply(missing, curve([PEAK, 0.58, 0.74], [0, 0.45, 1])));
  return {
    clock, dx, dy, depth, missing, opacity,
    transform: [{ translateX: x }, { translateY: y }, { scale }],
    reflection: curve([0.12, 0.36, 0.48, 0.62, 0.74], [0, 0.17, 0.52, 0.21, 0]),
    sweep: curve([0.12, 0.48, 0.74], [-0.16 * w, -0.06 * w, 0.15 * w]),
    cover: curve([0.46, 0.58, 0.72, 0.93], [1, 0.96, 0.43, 0]),
    glow: curve([0, 0.32], [social ? 0.64 : 0, 1]),
    light: curve([0.23, 0.42, 0.53, 0.65, 0.82], [0, 0.36, 0.84, 0.38, 0]),
    spread: curve([0.23, 0.42, 0.58, 0.82], [0.3, 0.84, 1.65, 2.5]),
  };
}

function Flight({ social }: { social: boolean }) {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const above = useAboveLogo(324);
  const h = ballHeight(height);
  const w = (h * 624) / 544;
  const left = (width - w) / 2;
  const startY = top + Math.max(72, above - 24 - h);
  const root = useRef<View>(null);
  const [motion] = useState(() => trajectory(width, w, social));
  const [touch, setTouch] = useState(true);
  const reduced = useReduceMotion();
  const started = useRef(width).current;
  useEffect(() => { if (width !== started || reduced) end(); }, [width, reduced]);

  useEffect(() => {
    let active = true;
    let seen = '';
    const t0 = Date.now();
    const animation = Animated.timing(motion.clock, { toValue: 1, duration: DURATION, easing: Easing.linear, useNativeDriver: true });
    animation.start(({ finished }) => { if (finished && active) end(); });
    // 정점 전까지 두 번 같은 좌표를 확인한다. 이후에는 경로를 바꾸지 않는다.
    const expired = () => !active || Date.now() - t0 >= DURATION * PEAK - 24;
    const look = setInterval(() => {
      if (expired() || hasPendingInvite()) return clearInterval(look);
      const spot = landing.current;
      if (!spot) return;
      root.current?.measureInWindow((ox, oy) => spot.measureInWindow((sx, sy, sw, sh) => {
        if (expired() || !sw || !sh || landing.current !== spot) return;
        const key = [sx, sy, sw, sh].join(',');
        if (seen !== key) { seen = key; return; }
        clearInterval(look);
        motion.dx.setValue(sx - ox + sw / 2 - width / 2);
        motion.dy.setValue(sy - oy + sh / 2 - startY - h / 2);
        motion.depth.setValue(w / sw);
        motion.missing.setValue(0);
      }));
    }, 16);
    const unlock = setTimeout(() => setTouch(false), DURATION * PEAK);
    const limit = setTimeout(end, LIMIT);
    const app = AppState.addEventListener('change', (s) => s !== 'active' && end());
    return () => {
      active = false;
      animation.stop();
      clearInterval(look);
      clearTimeout(unlock);
      clearTimeout(limit);
      app.remove();
    };
  }, []);

  return (
    <View ref={root} testID="login-handoff" collapsable={false} style={StyleSheet.absoluteFill} pointerEvents={touch ? 'auto' : 'none'} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { opacity: motion.cover }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: motion.glow }]}><Glow /></Animated.View>
      </Animated.View>
      <Animated.View style={[styles.layer, { width, height: width, top: startY + h / 2 - width * 0.4, opacity: motion.light, transform: [{ scale: motion.spread }] }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="flightLight">
              <Stop offset="0" stopColor={colors.text} />
              <Stop offset="0.38" stopColor={colors.green} stopOpacity="0.8" />
              <Stop offset="1" stopColor={colors.green} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#flightLight)" />
        </Svg>
      </Animated.View>
      <Animated.Image source={require('../../kickday/assets/ball.png')} accessible={false}
        style={[styles.layer, { left, top: startY, width: w, height: h, opacity: motion.opacity, transform: motion.transform }]} />
      <Animated.View pointerEvents="none" style={[styles.layer, { left, top: startY, width: w, height: h, opacity: motion.reflection, transform: motion.transform }]}>
        <Animated.View style={[styles.layer, { left: w * 0.35, top: h * 0.11, width: w * 0.3, height: h * 0.3, transform: [{ translateX: motion.sweep }] }]}>
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="flightReflection">
                <Stop offset="0" stopColor={colors.text} />
                <Stop offset="0.35" stopColor={colors.text} stopOpacity="0.4" />
                <Stop offset="1" stopColor={colors.green} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#flightReflection)" />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ cover: { backgroundColor: colors.bgRoot }, layer: { position: 'absolute' } });
