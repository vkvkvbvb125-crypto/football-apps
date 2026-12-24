// 홈 안내 덮개 — 홈의 실제 버튼을 재서 그 자리만 밝게 남기고 말풍선을 붙인다.
// 네이티브 Modal 이 아니라 홈 화면 안의 층이다: 다른 화면이 위에 열리면 함께 가려지고, 재는 좌표도 홈과 같다.
// 0.5초마다 다시 재서 버튼이 밀리거나 화면이 돌아가도 따라가고, 버튼이 사라졌으면 그 단계를 건너뛴다.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Text } from '../../components/nativeText';
import { reduceMotion } from '../../lib/motion';
import { alpha, colors, font, shadow } from '../../theme';
import { barSpace } from '../../navigation/TabBarSpace';
import { useTeamStore } from '../team/stores/teamStore';
import { homeScroll, targets, tourText, useTour, type Step } from './tourStore';

interface Box { x: number; y: number; width: number; height: number }
interface Found { step: Step; spot: Box; width: number; height: number }

const PAD = 4; // 버튼 둘레 — 옆 버튼(간격 6)이 함께 밝아지지 않게
const GAP = 16; // 버튼 둘레와 말풍선 사이 (화살표 포함)
const EDGE = 16;
const ARROW = 16;

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** 화면에 없으면 null. 떨어져 나간 요소는 답이 안 올 수 있어 기다리는 시간을 정해 둔다 */
const measure = (node: unknown) => new Promise<Box | null>((ok) => {
  const view = node as View | null | undefined;
  if (!view?.measureInWindow) return ok(null);
  const t = setTimeout(() => ok(null), 500);
  view.measureInWindow((x, y, width, height) => { clearTimeout(t); ok(width > 0 && height > 0 ? { x, y, width, height } : null); });
});

/** 버튼의 자리(덮개 기준). 스크롤 밖이거나 떠 있는 탭바 뒤(bar)면 보이는 칸 가운데로 옮긴 뒤 다시 잰다. 못 찾으면 null */
export async function locate(step: Step, root: unknown, bar = 0): Promise<Found | null> {
  const look = async () => {
    const [cover, at, view] = await Promise.all([measure(root), measure(targets[step].current), measure(homeScroll.current)]);
    if (!cover || !at || !view) return null;
    const seen = view.height - bar;
    const inside = at.y >= view.y - 1 && at.y + at.height <= view.y + seen + 1;
    return { at, seen, inside, found: { step, spot: { ...at, x: at.x - cover.x, y: at.y - cover.y }, width: cover.width, height: cover.height } };
  };
  let now = await look();
  if (!now || now.inside) return now?.found ?? null;
  const inner = await measure((homeScroll.current as unknown as { getInnerViewRef?: () => unknown } | null)?.getInnerViewRef?.());
  if (!inner) return null;
  homeScroll.current?.scrollTo({ y: Math.max(0, now.at.y - inner.y - (now.seen - now.at.height) / 2), animated: false });
  for (let i = 0; i < 10; i++) { // 네이티브는 옮긴 자리가 몇 프레임 뒤에 반영된다
    await sleep(50);
    now = await look();
    if (now?.inside) return now.found;
  }
  return null;
}

/** 말풍선 자리: 넉넉하면 버튼 아래, 아니면 더 넓은 쪽. 높이를 그 자리로 묶어 버튼을 가리거나 화면을 넘지 않는다 */
export function placeBubble({ spot, width, height }: Omit<Found, 'step'>, insets: { top: number; bottom: number }, fontScale: number) {
  const below = height - insets.bottom - EDGE - (spot.y + spot.height + PAD + GAP);
  const above = spot.y - PAD - GAP - insets.top - EDGE;
  const under = below >= 208 * Math.max(1, fontScale) || below >= above;
  const wide = Math.min(width - EDGE * 2, 360);
  const middle = spot.x + spot.width / 2;
  const left = Math.min(Math.max(middle - wide / 2, EDGE), width - EDGE - wide);
  return {
    under, left, width: wide, maxHeight: Math.max(0, under ? below : above),
    top: under ? spot.y + spot.height + PAD + GAP : undefined,
    bottom: under ? undefined : height - spot.y + PAD + GAP,
    arrow: Math.min(Math.max(middle - left - ARROW / 2, 24), wide - 24 - ARROW),
  };
}

const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;

export function HomeTour() {
  const { run, next, skip } = useTour();
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const root = useRef<View>(null);
  const words = useRef<View>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const [found, setFound] = useState<Found | null>(null);
  const step = run?.steps[run.i];
  const bar = barSpace(insets.bottom, fontScale);

  useEffect(() => {
    if (!step) return setFound(null);
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const follow = async () => {
      const at = await locate(step, root.current, bar).catch(() => null);
      if (!alive) return;
      if (!at) return useTour.getState().next();
      setFound((old) => (JSON.stringify(old) === JSON.stringify(at) ? old : at));
      timer = setTimeout(follow, 500);
    };
    void follow();
    return () => { alive = false; clearTimeout(timer); };
  }, [step, bar]);

  const shown = found?.step === step ? step : undefined;
  useEffect(() => {
    if (!shown) return;
    fade.setValue(reduceMotion() ? 1 : 0);
    if (!reduceMotion()) Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    if (words.current) AccessibilityInfo.sendAccessibilityEvent?.(words.current, 'focus');
  }, [shown]);

  const on = !!run;
  useEffect(() => {
    if (!on) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { skip(); return true; });
    return () => sub.remove();
  }, [on]);

  if (!run || !step) return null;
  const { title, body } = tourText(step, run.scene, isAdmin);
  const count = run.from + run.i + 1;
  const last = run.i === run.steps.length - 1;
  const place = found && placeBubble(found, insets, fontScale);
  const pad = run.scene === 'empty' ? PAD * 2 : PAD; // 글자를 짚을 때는 테두리가 글자에 붙지 않게
  const hole = found && roundRect(found.spot.x - pad, found.spot.y - pad, found.spot.width + pad * 2, found.spot.height + pad * 2, Math.min(16, found.spot.height / 2 + pad));

  return (
    // 뒤 화면으로 가는 누름을 모두 여기서 받는다 — 짚은 버튼을 눌러도 투표나 이동이 일어나지 않는다
    <View ref={root} collapsable={false} aria-modal style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true}>
      {found && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={found.width} height={found.height}>
            <Path d={`M0 0h${found.width}v${found.height}h${-found.width}z${hole}`} fillRule="evenodd" fill={alpha(colors.bgRoot, 0.8)} />
            <Path d={hole!} fill="none" stroke={colors.green} strokeWidth={2} />
          </Svg>
        </View>
      )}
      {shown && place && (
        <Animated.View role="dialog" aria-label="홈 안내" style={[styles.bubble, { left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight, opacity: fade }]}>
          <View style={[styles.arrow, { left: place.arrow }, place.under ? styles.arrowUp : styles.arrowDown]} />
          <ScrollView style={styles.scroll} alwaysBounceVertical={false}>
            <View ref={words} accessible accessibilityLabel={`${title}. ${body} ${run.total}개 중 ${count}번째`}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.body}>{body}</Text>
            </View>
          </ScrollView>
          <View style={styles.foot}>
            <Text style={styles.count} aria-hidden>{`${count}/${run.total}`}</Text>
            {/* 끝 단계에는 건너뛸 것이 없다. 경기가 없는 홈에서는 나중에 이어질 단계가 남아 있다 */}
            {(!last || run.scene === 'empty') && (
              <Pressable onPress={skip} accessibilityRole="button" style={styles.skip}><Text style={styles.skipText}>건너뛰기</Text></Pressable>
            )}
            <PrimaryButton compact label={last ? '확인' : '다음'} onPress={next} style={styles.next} />
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { ...shadow.floating, position: 'absolute', padding: 16, borderRadius: 16, backgroundColor: colors.modalRaised },
  arrow: { position: 'absolute', width: ARROW, height: ARROW, borderRadius: 2, backgroundColor: colors.modalRaised, transform: [{ rotate: '45deg' }] },
  arrowUp: { top: -ARROW / 2 },
  arrowDown: { bottom: -ARROW / 2 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  title: { color: colors.text, ...font.section },
  body: { marginTop: 8, color: colors.textBody, ...font.body, lineHeight: 24 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  count: { flex: 1, color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
  skip: { paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  skipText: { color: colors.textBody, ...font.sub, lineHeight: 24 },
  next: { minWidth: 80 },
});
