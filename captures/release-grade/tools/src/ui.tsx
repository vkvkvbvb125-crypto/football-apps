// 골망 벤치마킹 시안 공용 조각 — 시안 전용, 앱에 넣지 않는다. 색은 전부 현재 앱 토큰.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/nativeText';
import { Avatar } from '../components/Avatar';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { colors, radius, statusTone, tones } from '../theme';
import type { AttendanceStatus } from '../types/database';

const V = new URLSearchParams(globalThis.location?.search ?? '').get('v');
/** after = 골망 시안, meet = 회의 원칙 시안. 둘 다 상단 제목·탭바 손질은 같이 받는다 */
/** rel = 출시 수준 시안: 검정 단색·글자 주인공·카드 없음 */
export const L = V === 'rel';
export const AFTER = V === 'after' || V === 'meet' || V === 'green' || V === 'rich' || L;
export const MEET = V === 'meet' || V === 'green' || V === 'rich' || L;
/** rich = 풍성한 배치 시안: 초록 절제 규칙(G)은 그대로 두고 카드 덩어리·아바타·게이지·행성 히어로를 더한다 */
export const R = V === 'rich';
/** 움직임 시안: ?v=rich&m=1. 낙관적 반영·차례로 나타나기·상단 고정만 더한다 */
export const MO = (R || L) && new URLSearchParams(globalThis.location?.search ?? '').get('m') === '1';
/** 동작 줄이기: 이동·크기 변화 없이 짧은 페이드만 */
export const RM = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** 움직임 값 — 한 번만, 은은하게 */
export const MOTION = L ? { rise: 200, step: 50, pin: 160, fade: 120, dy: 6, pinDy: 4 } : { rise: 260, step: 70, pin: 200, fade: 120, dy: 12, pinDy: 8 };
/** L: 글자 3단계 · 버튼 한 규격 · 간격 8/16/32. 점수 숫자는 매치데이 전용 표시 숫자 */
export const T = { title: 40, titleLh: 48, body: 17, bodyLh: 24, cap: 14, capLh: 20, btn: 56, r: radius.control, s: 8, m: 16, l: 32, score: 240, scorePost: 128 } as const;
const out = Easing.out(Easing.cubic);
/** green = 초록 절제 시안: 회의 원칙 시안 위에 '초록은 행동·선택·좋은 상태에만'을 더한다 */
export const G = V === 'green' || R || L;
/** 회의 원칙 시안 토큰: 간격 8/16/32, 글자 4단계, 면 밝기 2단계 (색은 전부 기존 토큰) */
export const M = {
  s: 8, m: 16, l: 32,
  cap: 14, body: 17, big: 36, score: G ? 96 : 72,
  /** 모서리: G 는 작은 값(8)으로 — 큰 둥근 카드 대신 면 밝기로 구분 */
  r: G ? radius.chip : radius.button, rt: G ? radius.chip : radius.tile,
  /** R: 카드 덩어리 모서리 12 (기존 radius.control) */
  card: radius.control,
  tile: colors.card, raised: colors.modalRaised, control: colors.neutralFill,
} as const;
/** 팀 색 — 현재 앱의 GROUP_COLOR 그대로 */
export const TEAM = [colors.green, colors.blue, colors.gold, colors.purple, colors.danger];
/** 두 화면이 같이 쓰는 여백 */
export const PAGE = 20;

export const Rule = () => <View style={{ height: 1, backgroundColor: colors.divider }} />;

export function Faces({ people, max = 5 }: { people: { id: string; name: string }[]; max?: number }) {
  const rest = people.length - max;
  return (
    <View style={{ flexDirection: 'row' }} accessibilityLabel={`참석자 ${people.length}명`}>
      {people.slice(0, max).map((p, i) => (
        <View key={p.id} style={i > 0 && { marginLeft: -5 }}><Avatar id={p.id} name={p.name} size={30} /></View>
      ))}
      {rest > 0 && <View style={s.rest}><Text style={s.restText}>+{rest}</Text></View>}
    </View>
  );
}

/** 참석 현황: 큰 숫자 + 막대 + 나머지 인원 한 줄. 홈과 매치데이가 같은 모양을 쓴다 */
export function AttendSummary({ count, capacity, unit, numColor, rest, right }: { count: number; capacity: number; unit: string; numColor: string; rest: [string, number][]; right?: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
          <Text style={[s.count, { color: numColor }]}>{count}</Text>
          <Text style={s.unit}>/ {capacity}명 {unit}</Text>
        </View>
        {right}
      </View>
      <View style={s.track}><View style={[s.fill, { width: `${Math.min(1, count / Math.max(1, capacity)) * 100}%` }]} /></View>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        {rest.map(([k, n]) => <Text key={k} style={s.restKey}>{k} <Text style={s.restNum}>{n}</Text></Text>)}
      </View>
    </View>
  );
}

/** 참석 응답: 배치만 시안, 색은 현재 앱 VoteButtons 규칙 그대로 */
export function SplitVote({ myVote, attendLabel, waiting, onVote }: { myVote?: AttendanceStatus | null; attendLabel: string; waiting?: boolean; onVote: (v: AttendanceStatus) => void }) {
  const opts: [AttendanceStatus, string][] = [['attend', attendLabel], ['absent', '불참'], ['undecided', '미정']];
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {opts.map(([k, label]) => {
        const on = myVote === k;
        const tone = k === 'attend' && waiting ? tones.amber : tones[statusTone[k as 'attend']];
        const solid = on && k === 'attend' && !waiting;
        return (
          <Pressable
            key={k}
            onPress={() => onVote(k)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[s.vote, k === 'attend' && { flex: 1.7 }, on && { backgroundColor: tone.bg, borderColor: tone.line }, on && k === 'absent' && { backgroundColor: colors.neutralFill, borderColor: colors.neutralLine }, solid && { backgroundColor: colors.green, borderColor: colors.green }]}
          >
            <Text style={[s.voteText, on && { color: k === 'absent' ? colors.textStrong : tone.fg }, solid && { color: colors.bgRoot }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** 회의 원칙 시안 참석 응답: 56 높이, 글자+아이콘. 고른 칸은 초록으로 채우고 아이콘·글자는 그대로라 색 없이도 구분된다 */
export function MeetVote({ myVote, attendLabel, onVote }: { myVote?: AttendanceStatus | null; attendLabel: string; onVote: (v: AttendanceStatus) => void }) {
  const opts: [AttendanceStatus, string, string][] = [['attend', 'checkmark', attendLabel], ['absent', 'close', '불참'], ['undecided', 'help', '미정']];
  return (
    <View style={{ flexDirection: 'row', gap: M.s }} accessibilityRole="radiogroup" accessibilityLabel="이번 경기 참석 응답">
      {opts.map(([k, icon, label]) => {
        const on = myVote === k;
        // L: 초록은 참석(주 행동·고른 참석)에만. 불참·미정을 고르면 흰 면 + 검은 글자로 구분
        const go = L ? k === 'attend' && (on || !myVote) : on || (G && !myVote && k === 'attend');
        const inv = L && on && k !== 'attend';
        return (
          <Pressable key={k} onPress={() => onVote(k)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={label} style={[s.meetVote, G && { borderRadius: radius.chip }, k === 'attend' && { flex: 1.4 }, (R || L) && !go && { backgroundColor: colors.neutralFill }, L && { minHeight: T.btn, borderRadius: T.r }, go && { backgroundColor: colors.green }, inv && { backgroundColor: colors.textStrong }]}>
            <Ionicons name={(G && on ? 'checkmark-circle' : icon) as 'checkmark'} size={22} color={go || inv ? colors.bgRoot : colors.textStrong} />
            <Text style={[s.meetVoteText, (go || inv) && { color: colors.bgRoot }]}>{G && on && k === 'attend' ? `${label} 확정` : label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** R: 사람 얼굴 — 기존 아바타 팔레트(분홍·보라·주황 포함) 대신 회색 면 두 가지 + 흰 이니셜. 색은 늘리지 않는다 */
export function Face({ id, name, size = 32, ring = colors.card }: { id: string; name: string; size?: number; ring?: string }) {
  const n = Number(id.replace(/\D/g, '')) || 0;
  return (
    <View accessible={false} style={{ width: size + 4, height: size + 4, borderRadius: size / 2 + 2, backgroundColor: ring, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: n % 2 ? colors.neutralFill : colors.border }}>
        {L ? (
          // L: 글자 3단계 유지 — 이니셜도 보조 글자 크기(14) 한 글자
          <Text maxFontSizeMultiplier={1} style={{ color: colors.textStrong, fontSize: T.cap, fontWeight: '800' }}>{Array.from(name)[1] ?? name}</Text>
        ) : <Text maxFontSizeMultiplier={1} style={{ color: colors.textStrong, fontSize: size >= 30 ? Math.max(11, Math.round(size * 0.32)) : 12, fontWeight: '800', letterSpacing: -0.5 }}>{Array.from(name).slice(size >= 30 ? -2 : -2, size >= 30 ? undefined : -1).join('')}</Text>}
      </View>
    </View>
  );
}

/** R: 겹쳐 쌓은 얼굴 + "+N명" */
export function FaceStack({ people, max = 5, size = 32, ring }: { people: { id: string; name: string }[]; max?: number; size?: number; ring?: string }) {
  const rest = people.length - max;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityLabel={`${people.length}명`}>
      {people.slice(0, max).map((p, i) => <View key={p.id} style={i > 0 && { marginLeft: -6 }}><Face id={p.id} name={p.name} size={size} ring={ring} /></View>)}
      {rest > 0 && <Text style={[s.more]}>+{rest}명</Text>}
    </View>
  );
}

/** R: 행성 뒤 초록 빛 번짐 — 배경 분위기 예외(README). 가운데 opacity, 가장자리 0 */
export function Glow({ size, opacity = 0.3 }: { size: number; opacity?: number }) {
  return (
    <Svg width={size} height={size} pointerEvents="none">
      <Defs>
        <RadialGradient id="richGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.green} stopOpacity={opacity} />
          <Stop offset="0.45" stopColor={colors.green} stopOpacity={opacity * 0.35} />
          <Stop offset="1" stopColor={colors.green} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#richGlow)" />
    </Svg>
  );
}

/** R: 원형 게이지 (Whoop 원리) — 채움은 흰 글자색, 바탕 고리는 neutralFill. 초록은 쓰지 않는다 */
export function Ring({ value, size = 96, stroke = 10, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.neutralFill} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.textStrong} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} />
      </Svg>
      {children}
    </View>
  );
}

/** 차례로 나타나기: i 번째로 살짝 떠오르며(12→0) 나타난다. 동작 줄이기면 지연·이동 없이 짧은 페이드 */
export function Rise({ i = 0, style, onLayout, children }: { i?: number; style?: StyleProp<ViewStyle>; onLayout?: (e: any) => void; children: React.ReactNode }) {
  const a = useRef(new Animated.Value(MO ? 0 : 1)).current;
  useEffect(() => {
    if (!MO) return;
    const go = () => Animated.timing(a, { toValue: 1, duration: RM ? MOTION.fade : MOTION.rise, delay: RM ? 0 : i * MOTION.step, easing: out, useNativeDriver: false }).start();
    // 캡처 도구가 __hold 를 켜 두면 'rise' 신호를 받을 때 시작한다(녹화 시작점을 맞추려고). 앱에서는 바로 시작
    if ((globalThis as any).__hold) { addEventListener('rise', go, { once: true }); return () => removeEventListener('rise', go); }
    go();
  }, []);
  return (
    <Animated.View onLayout={onLayout} style={[style, MO && { opacity: a }, MO && !RM && { transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [MOTION.dy, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** 상단 고정 요약 줄: show 가 켜지면 위에서 8 내려오며 나타난다(200ms). 동작 줄이기면 페이드만 */
export function Pin({ show, label, children }: { show: boolean; label: string; children: React.ReactNode }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: show ? 1 : 0, duration: RM ? MOTION.fade : MOTION.pin, easing: out, useNativeDriver: false }).start();
  }, [show]);
  return (
    <Animated.View
      pointerEvents={show ? 'auto' : 'none'}
      aria-hidden={!show}
      accessibilityLabel={label}
      style={[s.pin, L && { backgroundColor: colors.bgRoot, minHeight: 72 }, { opacity: a }, !RM && { transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-MOTION.pinDy, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  pin: { position: 'absolute', top: 0, left: 0, right: 0, minHeight: 64, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.divider },
  more: { marginLeft: 8, color: colors.textStrong, fontSize: 14, fontWeight: '800' },
  meetVote: { flex: 1, minHeight: 56, borderRadius: radius.button, flexDirection: 'row', gap: M.s, alignItems: 'center', justifyContent: 'center', backgroundColor: M.raised },
  meetVoteText: { color: colors.textStrong, fontSize: M.body, fontWeight: '800' },
  rest: { width: 30, height: 30, borderRadius: 15, marginLeft: -5, backgroundColor: colors.modalRaised, alignItems: 'center', justifyContent: 'center' },
  restText: { color: colors.textStrong, fontSize: 11, fontWeight: '700' },
  count: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -1 },
  unit: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.greenTrack, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.green },
  restKey: { color: colors.textMuted, fontSize: 13.5, fontWeight: '600' },
  restNum: { color: colors.textStrong, fontWeight: '800', fontVariant: ['tabular-nums'] },
  vote: { flex: 1, height: 50, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderControl, backgroundColor: colors.fillSubtle },
  voteText: { color: colors.textBody, fontSize: 15.5, fontWeight: '800' },
});
