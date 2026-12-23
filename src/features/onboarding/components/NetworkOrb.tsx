import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, AppState, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { PlanetStill } from '../../../components/PlanetStill';
import { OrbSurface } from './OrbSurface';
import { alpha, colors } from '../../../theme';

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
  return { pts, edges };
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
        <Ellipse cx="150" cy="251" rx="72" ry="42" fill="url(#bloom)" opacity={0.55} />
        <Ellipse cx="150" cy="271" rx="44" ry="29" fill="url(#bloom)" opacity={0.43} />
        <Circle cx="150" cy="150" r="123" fill="url(#bloom)" />
        {[94, 97, 102].map(r => (
          <Circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#8cff83" strokeOpacity={0.42} strokeWidth={0.65} />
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

/** 구 아래 파문 3겹 — 가장 넓은 고리도 구 지름보다 좁고, 바깥으로 갈수록 흐려진다. */
export function OrbRipple({ width }: { width: number }) {
  const h = width * 0.34;
  const cx = width / 2;
  const cy = h / 2;
  const ring = (rx: number, op: number, sw: number) => (
    <Ellipse cx={cx} cy={cy} rx={rx} ry={rx * 0.22} fill="none" stroke={GREEN} strokeOpacity={op} strokeWidth={sw} />
  );
  return (
    <View style={{ width, height: h }}>
      <Svg width={width} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="rippleFill" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#edffce" />
            <Stop offset="0.08" stopColor="#65ff77" stopOpacity={0.8} />
            <Stop offset="0.4" stopColor="#16ff48" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#058923" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={cx} cy={cy} rx={cx * 0.62} ry={cy * 0.62} fill="url(#rippleFill)" opacity={0.55} />
        {ring(width * 0.47, 0.16, 0.8)}
        {ring(width * 0.32, 0.32, 1)}
        {ring(width * 0.17, 0.55, 1.2)}
      </Svg>
    </View>
  );
}

/** 첫 장면: 구 + 빛기둥 + 파문. 주어진 영역(w×h)에 비율로 맞춘다. */
export function OrbIntroScene({ width, height, active }: { width: number; height: number; active: boolean }) {
  // 가장 넓은 고리도 구 지름의 76% 이내. 그림자와 반사광이 겹치도록 배치한다.
  const D = Math.max(0, Math.min(width * 0.64, height / 1.5));
  const ripple = D * 0.8;
  return (
    <View style={[styles.center, { width, height }]}>
      <View style={{ width: D * 1.5, height: D * 1.5, marginTop: -D * 0.2 }}>
        <NetworkOrb size={D} active={active} />
      </View>
      <View style={{ marginTop: -D * 0.22 }}>
        <OrbRipple width={ripple} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { boxShadow: `0 0 20px ${alpha(colors.green, 0.42)}`, position: 'absolute', backgroundColor: 'rgba(2, 22, 11, 0.86)', borderColor: GREEN, borderWidth: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
