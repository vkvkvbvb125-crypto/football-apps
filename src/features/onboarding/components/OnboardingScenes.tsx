// src/features/onboarding/components/OnboardingScenes.tsx
// 예전 onboarding-2~5.webp 그림을 코드로 다시 그린 장면들. 모두 NetworkOrb를 가운데 두고
// 주변 요소(사용자 노드·점선·말풍선·팀·정산표)를 구 반지름 R 단위로 배치한다.
// R은 각 장면의 원본 구도(가로·세로 몇 R인지)에 맞춰 영역 크기에서 계산한다.
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { Text } from '../../../components/nativeText';
import { alpha, colors, glass } from '../../../theme';
import { NetworkOrb, OrbIntroScene } from './NetworkOrb';

export type SceneKind = 'intro' | 'team' | 'schedule' | 'split' | 'settle';

interface SceneProps {
  kind: SceneKind;
  width: number;
  height: number;
  active: boolean;
}

const DOT = { stroke: colors.green, strokeOpacity: 0.55, strokeWidth: 1.6, strokeDasharray: '0.1 5', strokeLinecap: 'round' as const, fill: 'none' };

export function OnboardingScene({ kind, width, height, active }: SceneProps) {
  if (kind === 'intro') return <OrbIntroScene width={width} height={height} active={active} />;

  // 장면별: 구도 폭·높이(R 단위)와 구 중심의 세로 오프셋(R 단위, 영역 중심 기준)
  const fit = { team: [3.6, 3.3, 0], schedule: [3.7, 3.9, 0.22], split: [4.5, 4.2, -0.72], settle: [3.8, 5, -1.1] }[kind];
  const R = Math.max(24, Math.min(width / fit[0], height / fit[1]));
  const cx = width / 2;
  const cy = height / 2 + fit[2] * R;
  const at = (dx: number, dy: number) => ({ x: cx + dx * R, y: cy + dy * R });

  // Shared light behind the planet and a low reflection beneath the foreground.
  const halo = (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={kind + 'Glow'} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.greenNav} stopOpacity={0.38} />
          <Stop offset="0.56" stopColor={colors.green} stopOpacity={0.13} />
          <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={cx} cy={cy} r={1.78 * R} fill={'url(#' + kind + 'Glow)'} />
      <Ellipse cx={cx} cy={cy + 1.22 * R} rx={0.87 * R} ry={0.16 * R} fill={'url(#' + kind + 'Glow)'} />
    </Svg>
  );
  const orb = (icon: ReactNode) => (
    <View style={[styles.abs, { left: cx - 1.5 * R, top: cy - 1.5 * R }]}>
      <NetworkOrb size={R * 2} active={active}>
        {icon}
      </NetworkOrb>
    </View>
  );
  const icon = (name: keyof typeof Ionicons.glyphMap, color = '#F4FFF8') => (
    <Ionicons name={name} size={R * 0.62} color={color} />
  );
  const curves = (d: string) => (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path d={d} {...DOT} />
    </Svg>
  );

  if (kind === 'team') {
    const tl = at(-1.45, -1.25), tr = at(1.45, -1.25), bl = at(-1.45, 1.3), br = at(1.45, 1.3);
    const top = at(0, -2.0), bot = at(0, 1.9), l = at(-0.9, 0), r = at(0.9, 0);
    const d =
      `M${tl.x},${tl.y} Q${top.x},${top.y} ${br.x},${br.y} ` +
      `M${tr.x},${tr.y} Q${top.x},${top.y} ${bl.x},${bl.y} ` +
      `M${tl.x},${tl.y} Q${l.x},${l.y} ${bl.x},${bl.y} ` +
      `M${tr.x},${tr.y} Q${r.x},${r.y} ${br.x},${br.y} ` +
      `M${bl.x},${bl.y} Q${bot.x},${bot.y} ${br.x},${br.y}`;
    return (
      <View style={{ width, height }}>
        {halo}
        {curves(d)}
        {orb(icon('shield-outline'))}
        {[tl, tr, bl, br].map((p, i) => (
          <UserNode key={i} x={p.x} y={p.y} r={R * 0.24} />
        ))}
      </View>
    );
  }

  if (kind === 'schedule') {
    const nl = at(-1.44, -0.46), nr = at(1.48, -1.12);
    const d =
      `M${nl.x},${nl.y} C${at(-1.9, -1.1).x},${at(-1.9, -1.1).y} ${at(-0.6, -1.0).x},${at(-0.6, -1.0).y} ${at(-0.2, -0.95).x},${at(-0.2, -0.95).y} ` +
      `M${nl.x},${nl.y} C${at(-1.3, 0.2).x},${at(-1.3, 0.2).y} ${at(-1.1, 0.0).x},${at(-1.1, 0.0).y} ${at(-1.0, 0.1).x},${at(-1.0, 0.1).y} ` +
      `M${at(0.5, -0.95).x},${at(0.5, -0.95).y} C${at(1.2, -1.4).x},${at(1.2, -1.4).y} ${at(2.0, -1.7).x},${at(2.0, -1.7).y} ${nr.x},${nr.y} ` +
      `M${nr.x},${nr.y} C${at(1.4, -0.3).x},${at(1.4, -0.3).y} ${at(1.2, -0.1).x},${at(1.2, -0.1).y} ${at(1.05, 0.0).x},${at(1.05, 0.0).y}`;
    return (
      <View style={{ width, height }}>
        {halo}
        {curves(d)}
        {orb(icon('calendar-outline'))}
        <UserNode x={nl.x} y={nl.y} r={R * 0.27} check />
        <UserNode x={nr.x} y={nr.y} r={R * 0.27} check />
        <Bubble left={cx - 1.16 * R} top={cy - 2.1 * R} R={R} lines={['내일 20:00', '풋살장 A']} />
        <Bubble left={cx + 0.4 * R} top={cy + 0.81 * R} R={R} lines={['토 18:00', '풋살장 B']} />
      </View>
    );
  }

  if (kind === 'split') {
    const o = at(0, 1.05), m = at(0, 1.5);
    const gl = at(-1.22, 2.05), gr = at(1.22, 2.05);
    const d =
      `M${o.x},${o.y} L${m.x},${m.y} ` +
      `M${m.x},${m.y} C${at(-0.2, 1.75).x},${at(-0.2, 1.75).y} ${gl.x},${at(0, 1.6).y} ${gl.x},${gl.y} ` +
      `M${m.x},${m.y} C${at(0.2, 1.75).x},${at(0.2, 1.75).y} ${gr.x},${at(0, 1.6).y} ${gr.x},${gr.y}`;
    const group = (x: number, color: string) => (
      <View style={[styles.abs, styles.row, { left: x - 0.9 * R, top: cy + 2.12 * R, width: 1.8 * R }]}>
        {[0, 1, 2].map((i) => (
          <Ionicons key={i} name="person-outline" size={R * 0.55} color={color} />
        ))}
      </View>
    );
    return (
      <View style={{ width, height }}>
        {halo}
        {curves(d)}
        {orb(icon('people-outline'))}
        {group(gl.x, colors.green)}
        {group(gr.x, colors.textBody)}
      </View>
    );
  }

  // settle
  const fs = Math.max(11, R * 0.17);
  const pad = { paddingVertical: R * 0.075, paddingHorizontal: R * 0.18 };
  const rows: [string, string][] = [
    ['홍길동', '30,000원'],
    ['김축구', '30,000원'],
    ['이풋살', '30,000원'],
  ];
  return (
    <View style={{ width, height }}>
      {halo}
      {orb(icon('cash-outline', colors.green))}
      <View style={[styles.abs, styles.card, { left: cx - 1.72 * R, top: cy + 1.25 * R, width: 3.44 * R }]}>
        <Text style={[styles.cardHead, pad, { fontSize: fs }]}>회비</Text>
        {rows.map(([name, amt]) => (
          <View key={name} style={[styles.cardRow, pad]}>
            <Text style={[styles.cardText, { fontSize: fs, flex: 1 }]}>{name}</Text>
            <Text style={[styles.cardText, { fontSize: fs }]}>{amt}</Text>
            <Ionicons name="checkmark" size={fs * 1.3} color={colors.green} style={{ marginLeft: fs }} />
          </View>
        ))}
        <View style={[styles.cardRow, pad]}>
          <Text style={[styles.cardText, { fontSize: fs, flex: 1 }]}>총 합계</Text>
          <Text style={[styles.cardText, { fontSize: fs, color: colors.green, marginRight: fs * 2.3 }]}>90,000원</Text>
        </View>
      </View>
    </View>
  );
}

function UserNode({ x, y, r, check }: { x: number; y: number; r: number; check?: boolean }) {
  return (
    <View style={[styles.abs, styles.node, { left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r }]}>
      <Ionicons name="person-outline" size={r * 0.95} color="#F4FFF8" />
      {check && <Ionicons name="checkmark" size={r * 0.7} color={colors.green} style={{ marginLeft: -r * 0.12 }} />}
    </View>
  );
}

function Bubble({ left, top, R, lines }: { left: number; top: number; R: number; lines: string[] }) {
  const fs = Math.max(11, R * 0.19);
  return (
    <View style={[styles.abs, styles.bubble, { left, top, paddingHorizontal: R * 0.2, paddingVertical: R * 0.14 }]}>
      {lines.map((t) => (
        <Text key={t} style={{ color: colors.textStrong, fontSize: fs, fontWeight: '600', lineHeight: fs * 1.55 }}>
          {t}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  row: { flexDirection: 'row', justifyContent: 'center' },
  node: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.greenSurface,
    borderWidth: 1,
    borderColor: alpha(colors.green, 0.45),
    boxShadow: `0 0 14px ${alpha(colors.green, 0.35)}`,
  },
  bubble: {
    ...glass,
    borderRadius: 16,
    borderColor: alpha(colors.green, 0.22),
  },
  card: {
    ...glass,
    overflow: 'hidden',
  },
  cardHead: { backgroundColor: colors.greenTint, color: colors.green, fontWeight: '700' },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  cardText: { color: colors.textBody, fontWeight: '600' },
});
