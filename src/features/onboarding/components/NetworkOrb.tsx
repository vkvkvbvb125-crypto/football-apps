// src/features/onboarding/components/NetworkOrb.tsx
// 온보딩 이미지(onboarding-*.webp)의 "빛나는 초록 네트워크 구체"를 코드로 그린 것.
// - 점: 피보나치 구 위의 점을 기울여 정사영(앞면만 밝게). 선: 각 점의 가까운 이웃 5개(삼각망처럼 보이게).
// - 애니메이션은 transform/opacity만 쓰고 네이티브 드라이버로 돌린다(UI 스레드).
//   active=false가 되거나 언마운트되면 루프를 멈춘다.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { OrbSurface } from './OrbSurface';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, RadialGradient, Stop } from 'react-native-svg';

// 웹은 네이티브 드라이버가 없어 경고만 남기므로 끈다(동작은 같음).
export const NATIVE_DRIVER = Platform.OS !== 'web';

const GREEN = '#4ADE80';
const POINTS = 72; // 앞면에 보이는 점은 이 절반 정도

type P3 = { x: number; y: number; z: number };

function buildNetwork(count = POINTS) {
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

const NET = buildNetwork();

function useLoop(active: boolean, make: () => Animated.CompositeAnimation, deps: unknown[] = []) {
  useEffect(() => {
    if (!active) return;
    const anim = make();
    anim.start();
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ...deps]);
}

const loopTiming = (v: Animated.Value, duration: number, from = 0, to = 1) =>
  Animated.loop(
    Animated.sequence([
      Animated.timing(v, { toValue: to, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(v, { toValue: from, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
    ]),
  );

interface OrbProps {
  /** 구 지름(px) */
  size: number;
  active: boolean;
  /** 구 가운데 얹을 아이콘 등 */
  children?: ReactNode;
}

/** 네트워크 구체. 바깥 글로우·입자 때문에 실제로는 size*1.5 상자를 차지한다(가운데 정렬). */
export function NetworkOrb({ size, active, children }: OrbProps) {
  const R = size / 2;
  const box = size * 1.5;
  const c = box / 2;

  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;

  useLoop(active, () =>
    Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 90000, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
    ),
  );
  useLoop(active, () => loopTiming(pulse, 2600));
  useLoop(active, () => loopTiming(twinkle, 1700));

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const counter = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-180deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] });
  const twA = twinkle.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] });
  const twB = twinkle.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });

  const net = useMemo(() => {
    const P = NET.pts.map((p) => ({ x: c + p.x * R * 0.97, y: c - p.y * R * 0.97, z: p.z }));
    const lines = NET.edges
      .filter(([a, b]) => P[a].z + P[b].z > -0.5)
      .map(([a, b], k) => {
        const depth = (P[a].z + P[b].z) / 2; // -0.25 ~ 1
        return (
          <Line
            key={k}
            x1={P[a].x}
            y1={P[a].y}
            x2={P[b].x}
            y2={P[b].y}
            stroke={GREEN}
            strokeWidth={depth > 0 ? 0.9 : 0.6}
            strokeOpacity={0.12 + Math.max(0, depth) * 0.5}
          />
        );
      });
    const dot = (p: (typeof P)[number], k: number) => {
      const front = p.z > 0;
      const r = (front ? 2.6 : 1.4) * (size / 200);
      return (
        <G key={k} opacity={front ? 0.55 + p.z * 0.45 : 0.3}>
          <Circle cx={p.x} cy={p.y} r={r * 4} fill="url(#dotGlow)" />
          <Circle cx={p.x} cy={p.y} r={r} fill="#E6FFEE" />
        </G>
      );
    };
    const visible = P.map((p, i) => ({ p, i })).filter(({ p }) => p.z > -0.35);
    return {
      lines,
      dotsA: visible.filter(({ i }) => i % 2 === 0).map(({ p, i }) => dot(p, i)),
      dotsB: visible.filter(({ i }) => i % 2 === 1).map(({ p, i }) => dot(p, i)),
      dust: NET.dust.map((d, i) => (
        <Circle
          key={i}
          cx={c + d.x * R}
          cy={c + d.y * R}
          r={d.s * (size / 170)}
          fill={GREEN}
          opacity={0.35 + (i % 3) * 0.15}
        />
      )),
    };
  }, [R, c, size]);

  const layer = { position: 'absolute' as const, left: 0, top: 0, width: box, height: box };
  const defs = (
    <Defs>
      <RadialGradient id="dotGlow" cx="50%" cy="50%" r="50%">
        <Stop offset="0" stopColor={GREEN} stopOpacity={0.7} />
        <Stop offset="1" stopColor={GREEN} stopOpacity={0} />
      </RadialGradient>
    </Defs>
  );

  return (
    <Animated.View style={{ width: box, height: box, transform: [{ scale }] }}>
      {/* 바깥 글로우 (맥동) */}
      <Animated.View style={[layer, { opacity: glowOpacity }]}>
        <Svg width={box} height={box}>
          <Defs>
            <RadialGradient id="orbHalo" cx="50%" cy="50%" r="50%">
              <Stop offset="0.6" stopColor={GREEN} stopOpacity={0.28} />
              <Stop offset="0.72" stopColor={GREEN} stopOpacity={0.1} />
              <Stop offset="1" stopColor={GREEN} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={R * 1.38} fill="url(#orbHalo)" />
        </Svg>
      </Animated.View>

      {/* 흩날리는 입자 (반대 방향으로 천천히) */}
      <Animated.View style={[layer, { transform: [{ rotate: counter }] }]}>
        <Svg width={box} height={box}>{net.dust}</Svg>
      </Animated.View>

      {/* 구 몸체 */}
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="orbBody" cx="42%" cy="38%" r="62%">
            <Stop offset="0" stopColor="#0B2416" />
            <Stop offset="0.55" stopColor="#04110A" />
            <Stop offset="0.86" stopColor="#0B3A1E" />
            <Stop offset="1" stopColor="#1E8A47" />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={R} fill="url(#orbBody)" />
        <Circle cx={c} cy={c} r={R} fill="none" stroke={GREEN} strokeOpacity={0.75} strokeWidth={1.6} />
        <Circle cx={c} cy={c} r={R - 3} fill="none" stroke={GREEN} strokeOpacity={0.18} strokeWidth={4} />
      </Svg>

      {/* 네트워크 (회전) — 점은 두 무리로 나눠 엇갈려 반짝인다 */}
      <Animated.View style={[layer, { transform: [{ rotate }] }]}>
        <Svg width={box} height={box}>{net.lines}</Svg>
        <Animated.View style={[layer, { opacity: twA }]}>
          <Svg width={box} height={box}>
            {defs}
            {net.dotsA}
          </Svg>
        </Animated.View>
        <Animated.View style={[layer, { opacity: twB }]}>
          <Svg width={box} height={box}>
            {defs}
            {net.dotsB}
          </Svg>
        </Animated.View>
      </Animated.View>

      {children ? (
        <View style={[layer, styles.center]}>
          {children}
        </View>
      ) : null}
    </Animated.View>
  );
}

// Batch edges and light layers by depth to keep the SVG tree small on mobile.
const sphere = buildNetwork(60);
const planet = buildNetwork(96);
const levels = 10;

function SpinningMesh({ active }: { active: boolean }) {
  const [angle, setAngle] = useState(0);
  useEffect(() => {
    if (!active) return;
    let last = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const elapsed = now - last;
      if (elapsed >= 1000 / 30 - 1) {
        last = now;
        setAngle(a => a + Math.min(elapsed, 100) * Math.PI / 15000);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);

  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const points = sphere.pts.map(p => {
    const x = p.x * cos + p.z * sin;
    const z = p.z * cos - p.x * sin;
    // Perspective camera four radii away, normalized to a 99-unit silhouette.
    const k = 99 * Math.sqrt(15) / (4 - z);
    const cx = 150 + x * k;
    const cy = 150 - p.y * k;
    return { z, cx, cy, xy: cx.toFixed(2) + ',' + cy.toFixed(2) };
  });
  const bands = Array.from({ length: levels }, () => ({ lines: '', dots: '' }));
  const band = (z: number) => bands[Math.round((z + 1) * (levels - 1) / 2)];
  for (const [i, j] of sphere.edges) {
    const a = points[i], b = points[j];
    band((a.z + b.z) / 2).lines += `M${a.xy}L${b.xy}`;
  }
  for (const point of points) {
    // Round caps on short subpaths draw all dots of one size in one pass.
    band(point.z).dots += `M${point.xy}h0.01`;
  }
  return (
    <G fill="none" strokeLinecap="round">
      {points.map(({ cx, cy, z }, i) => (
        <Circle key={i} cx={cx} cy={cy} r={9 + z * 8} fill="url(#nodeBloom)" opacity={((1 + z) / 2) ** 2} />
      ))}
      {bands.map(({ lines, dots }, i) => {
        const t = i / (levels - 1);
        const light = t ** 2;
        const diameter = 1 + 4.2 * light;
        return (
          <G key={i}>
            {lines && <Path d={lines} stroke="#82ff8a" strokeWidth={0.35 + light * 0.65}
              strokeOpacity={0.055 + light * 0.58} />}
            {dots && (
              <Path d={dots} stroke="#f5fff1" strokeWidth={diameter}
                strokeOpacity={Math.min(1, 0.15 + light * 1.25)} />
            )}
          </G>
        );
      })}
    </G>
  );
}

function IntroSphere({ size, active }: { size: number; active: boolean }) {
  const box = size * 1.5;
  const [ready, setReady] = useState(false);
  return (
    <View style={{ width: box, height: box }}>
      <Svg width={box} height={box} viewBox="0 0 300 300">
        <Defs>
          <RadialGradient id="nodeBloom" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#f1ffdb" />
            <Stop offset="0.16" stopColor="#86ff76" />
            <Stop offset="0.3" stopColor="#44ff45" stopOpacity={0.52} />
            <Stop offset="0.6" stopColor="#38ff48" stopOpacity={0.14} />
            <Stop offset="1" stopColor="#38ff48" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="shell" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#010704" />
            <Stop offset="0.74" stopColor="#031509" />
            <Stop offset="0.91" stopColor="#06401b" />
            <Stop offset="0.98" stopColor="#219541" />
            <Stop offset="1" stopColor="#adff9d" />
          </RadialGradient>
          <RadialGradient id="bloom" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#d6ffae" />
            <Stop offset="0.25" stopColor="#57ff62" stopOpacity={0.65} />
            <Stop offset="1" stopColor="#24ff52" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="150" cy="251" rx="82" ry="45" fill="url(#bloom)" opacity={0.55} />
        <Ellipse cx="150" cy="266" rx="57" ry="33" fill="url(#bloom)" opacity={0.43} />
        <Circle cx="150" cy="150" r="123" fill="url(#bloom)" />
        {!ready && <Circle cx="150" cy="150" r="100" fill="url(#shell)" />}
        {[94, 97, 102].map(r => (
          <Circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#8cff83" strokeOpacity={0.42} strokeWidth={0.65} />
        ))}
        {NET.dust.map(({ x, y, s }, i) => (
          <Circle key={i} cx={150 + x * 96} cy={150 + y * 96} r={s * 0.82} fill="#56ff64" opacity={0.28 + i % 4 * 0.16} />
        ))}
        {!ready && <SpinningMesh active={active} />}
        <Ellipse cx="108" cy="64" rx="30" ry="8" rotation={-27} origin="108,64" fill="url(#bloom)" />
        <Ellipse cx="150" cy="248" rx="36" ry="7" fill="url(#bloom)" />
      </Svg>
      {active && <OrbSurface size={box} network={planet} onReady={setReady} />}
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
  const ripple = D * 1.2;
  return (
    <View style={[styles.center, { width, height }]}>
      <View style={{ width: D * 1.5, height: D * 1.5, marginTop: -D * 0.3 }}>
        <IntroSphere size={D} active={active} />
      </View>
      <View style={{ marginTop: -D * 0.18 }}>
        <OrbRipple width={ripple} active={active} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
