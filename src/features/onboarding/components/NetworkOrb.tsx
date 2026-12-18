import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { PlanetStill } from '../../../components/PlanetStill';
import { OrbSurface } from './OrbSurface';

const NATIVE_DRIVER = Platform.OS !== 'web';
const GREEN = '#4ADE80';

type P3 = { x: number; y: number; z: number };

function buildNetwork(count: number) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const tilt = 0.45;
  const pts: P3[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = golden * i;
    const x = Math.cos(t) * r;
    const z = Math.sin(t) * r;
    // x축 기울기 → 위에서 살짝 내려다보는 구도
    pts.push({ x, y: y * Math.cos(tilt) - z * Math.sin(tilt), z: y * Math.sin(tilt) + z * Math.cos(tilt) });
  }
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  pts.forEach((a, i) => {
    pts
      .map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 }))
      .filter((n) => n.j !== i)
      .sort((m, n) => m.d - n.d)
      .slice(0, 5)
      .forEach(({ j }) => {
        const k = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(k)) {
          seen.add(k);
          edges.push([i, j]);
        }
      });
  });
  // 주변에 흩날리는 입자 (구 바깥 고리 영역)
  const dust = Array.from({ length: 44 }, (_, i) => {
    const a = i * 2.39996 + 0.7;
    const rr = 1.08 + ((i * 37) % 23) / 60; // 1.08 ~ 1.45
    return { x: Math.cos(a) * rr, y: Math.sin(a) * rr * 0.98, s: 0.6 + ((i * 13) % 7) / 7 };
  });
  return { pts, edges, dust };
}

const planet = buildNetwork(96);

// Only the visible slide owns a GL surface. Keep the same first frame for
// reduced motion, backgrounding, adjacent slides and unsupported devices.
function useMotion(active: boolean) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!active) return;
    let mounted = true;
    let reduced = true;
    const update = () => setEnabled(!reduced && AppState.currentState === 'active');
    const change = (value: boolean) => {
      reduced = value;
      update();
    };
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', change);
    const state = AppState.addEventListener('change', update);
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) change(value);
    }).catch(() => {});
    return () => {
      mounted = false;
      motion.remove();
      state.remove();
    };
  }, [active]);
  return active && enabled;
}

function useLoop(active: boolean, make: () => Animated.CompositeAnimation, deps: unknown[] = []) {
  useEffect(() => {
    if (!active) return;
    const anim = make();
    anim.start();
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...deps]);
}

interface OrbProps {
  /** 구 지름(px) */
  size: number;
  active: boolean;
  /** 구 가운데 얹을 아이콘 등 */
  children?: ReactNode;
}


export function NetworkOrb({ size, active, children }: OrbProps) {
  const motion = useMotion(active);
  const box = size * 1.5;
  const [ready, setReady] = useState(false);
  const badge = size * 0.43;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.center, { width: box, height: box }]}>
      <Svg width={box} height={box} viewBox="0 0 300 300" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="bloom" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#d6ffae" />
            <Stop offset="0.25" stopColor="#57ff62" stopOpacity={0.65} />
            <Stop offset="1" stopColor="#24ff52" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="150" cy="251" rx="82" ry="45" fill="url(#bloom)" opacity={0.55} />
        <Ellipse cx="150" cy="266" rx="57" ry="33" fill="url(#bloom)" opacity={0.43} />
        <Circle cx="150" cy="150" r="123" fill="url(#bloom)" />
        {[94, 97, 102].map(r => (
          <Circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#8cff83" strokeOpacity={0.42} strokeWidth={0.65} />
        ))}
        {planet.dust.map(({ x, y, s }, i) => (
          <Circle key={i} cx={150 + x * 96} cy={150 + y * 96} r={s * 0.82} fill="#56ff64" opacity={0.28 + i % 4 * 0.16} />
        ))}

      </Svg>
      {(!motion || !ready) && (
        <PlanetStill size={box} />
      )}
      {motion && <OrbSurface size={box} network={planet} onReady={setReady} />}
      {children && (
        <View style={[styles.badge, styles.center, { width: badge, height: badge, borderRadius: badge / 2 }]}>
          {children}
        </View>
      )}
    </View>
  );
}

/** 구 아래 동심원 파문. 고정 링 + 바깥으로 퍼지는 링 2개. */
export function OrbRipple({ width, active }: { width: number; active: boolean }) {
  const h = width * 0.24;
  const cx = width / 2;
  const cy = h / 2;
  const waves = useMemo(() => [new Animated.Value(0), new Animated.Value(0)], []);

  useLoop(active, () =>
    Animated.stagger(
      1600,
      waves.map((v) =>
        Animated.loop(
          Animated.timing(v, { toValue: 1, duration: 3200, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
        ),
      ),
    ),
  );
  useEffect(() => {
    if (!active) waves.forEach((v) => v.setValue(0));
  }, [active, waves]);

  const ring = (rx: number, op: number, sw = 0.8) => (
    <Ellipse cx={cx} cy={cy} rx={rx} ry={rx * 0.195} fill="none" stroke={GREEN} strokeOpacity={op} strokeWidth={sw} />
  );

  return (
    <View style={{ width, height: h }}>
      <Svg width={width} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="planetShadow">
            <Stop offset="0" stopColor="#000402" stopOpacity={0.94} />
            <Stop offset="1" stopColor="#000402" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="rippleFill" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#edffce" />
            <Stop offset="0.06" stopColor="#65ff77" />
            <Stop offset="0.24" stopColor="#16ff48" stopOpacity={0.48} />
            <Stop offset="0.6" stopColor="#08ab35" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#058923" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={cx} cy={cy * 1.16} rx={cx} ry={cy * 0.84} fill="url(#planetShadow)" />
        <Ellipse cx={cx} cy={cy * 0.75} rx={cx * 0.68} ry={cy * 0.72} fill="url(#rippleFill)" opacity={0.48} />
        <Ellipse cx={cx} cy={cy} rx={cx} ry={cy} fill="url(#rippleFill)" />
        <Ellipse cx={cx} cy={cy} rx={cx * 0.38} ry={cy * 0.72} fill="url(#rippleFill)" />
        {ring(width * 0.48, 0.74)}
        {ring(width * 0.4, 0.28)}
        {ring(width * 0.30, 0.83)}
        {ring(width * 0.21, 0.66)}
        {ring(width * 0.14, 0.86)}
        {ring(width * 0.105, 0.58)}
        {ring(width * 0.075, 0.64)}
        <Ellipse cx={cx} cy={cy} rx={width * 0.035} ry={1} fill="#dfffd3" />
        <Ellipse cx={cx} cy={cy * 1.78} rx={width * 0.21} ry={2.5} fill="url(#rippleFill)" />
      </Svg>
      {waves.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.6, 0] }),
              transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }],
            },
          ]}
        >
          <Svg width={width} height={h}>
            {ring(width * 0.48, 0.9, 0.9)}
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

/** 첫 장면: 구 + 빛기둥 + 파문. 주어진 영역(w×h)에 비율로 맞춘다. */
export function OrbIntroScene({ width, height, active }: { width: number; height: number; active: boolean }) {
  // 원본 이미지 비율: 구 지름 ≈ 화면 폭의 절반, 파문 폭 ≈ 1.2D
  const D = Math.max(60, Math.min(width * 0.5, height / 1.6));
  const motion = useMotion(active);
  const ripple = D * 1.2;
  return (
    <View style={[styles.center, { width, height }]}>
      <View style={{ width: D * 1.5, height: D * 1.5, marginTop: -D * 0.3 }}>
        <NetworkOrb size={D} active={active} />
      </View>
      <View style={{ marginTop: -D * 0.18 }}>
        <OrbRipple width={ripple} active={motion} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', backgroundColor: 'rgba(2, 22, 11, 0.86)', borderColor: GREEN, borderWidth: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
