// 홈 행성과 탭바 가운데 공 — 초록 점만으로 된 동심원 공. 흩어졌다 동심원으로 모이고, 중심이 밝다.
// 3D(GL)가 뜨기 전·동작 줄이기·GL 실패 때는 모여 있는 순간을 SVG 점으로 보여 준다.
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../theme';
import { useMotion } from '../features/onboarding/components/NetworkOrb';
import { OrbSurface } from '../features/onboarding/components/OrbSurface';

/** 점마다 동심원 자리(반지름, 시작 각, 0) · 흩어질 자리(xyz) · 씨앗값. dotScale은 작은 공에서 점을 키우는 배율. */
export type Dots = { ring: number[]; scatter: number[]; seeds: number[]; dotScale: number };

function buildDots(rings: number, perRing: number, core: number, dotScale: number): Dots {
  let s = 7;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const dots: Dots = { ring: [], scatter: [], seeds: [], dotScale };
  const add = (r: number, a: number) => {
    dots.ring.push(r, a, 0);
    const y = rand() * 2 - 1, turn = rand() * Math.PI * 2, c = Math.sqrt(1 - y * y), d = 0.3 + 1.05 * Math.cbrt(rand());
    dots.scatter.push(c * Math.cos(turn) * d, y * d, c * Math.sin(turn) * d);
    dots.seeds.push(rand());
  };
  for (let i = 0; i < core; i++) add(rand() * 0.06, rand() * Math.PI * 2); // 중심 덩어리
  for (let k = 1; k <= rings; k++) {
    const n = k * perRing, off = rand(); // 바깥 고리일수록 점이 많다
    for (let i = 0; i < n; i++) add(k / rings, ((i + off) / n) * Math.PI * 2);
  }
  return dots;
}

// 저사양 Android 고려: 홈 약 520개, 탭바 약 60개.
export const HOME_DOTS = buildDots(7, 18, 20, 1.3);
export const NAV_DOTS = buildDots(3, 9, 6, 2.8);

/** 모여 있는 순간의 정지 그림. 렌더러의 카메라(z=4, 화각 42°) 기준 반지름 1 = 상자 절반의 65%. */
function DotStill({ size, dots }: { size: number; dots: Dots }) {
  const R = size * 0.325;
  const out = [];
  for (let i = 0; i < dots.seeds.length; i++) {
    const r = dots.ring[i * 3], a = dots.ring[i * 3 + 1], center = (1 - r) ** 2;
    out.push(
      <Circle key={i} cx={size / 2 + r * Math.cos(a) * R} cy={size / 2 - r * Math.sin(a) * R}
        r={size * dots.dotScale * (0.004 + 0.006 * center) * (0.8 + 0.4 * dots.seeds[i])}
        fill={r < 0.2 ? '#D9FFE6' : colors.green} opacity={0.3 + 0.7 * center} />,
    );
  }
  return <Svg width={size} height={size} style={{ position: 'absolute' }}>{out}</Svg>;
}

export function DotOrb({ size, dots, active }: { size: number; dots: Dots; active: boolean }) {
  const running = useMotion(active);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  // 한 번 켠 뒤에는 멈춰도 남겨 둔다 — 탭을 오갈 때 GL을 다시 만들지 않고 멈춘 장면에서 이어 간다
  if (running && !started) setStarted(true);
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
      {!ready && <DotStill size={size} dots={dots} />}
      {started && <OrbSurface size={size} dots={dots} onReady={setReady} running={running} />}
    </View>
  );
}
