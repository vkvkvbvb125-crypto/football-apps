// 로그인에 성공한 순간 → 홈. 로그인 화면의 공이 한 번 다가온 뒤 홈 경기 카드의 공 자리로 내려앉는다.
// 화면 전환과 자료 불러오기는 이 아래에서 그대로 진행된다 — 여기서는 아무것도 기다리게 하지 않는다.
// 홈이 제때 준비되지 않으면(느린 연결, 팀 없음, 초대, 경기 없음) 그 자리에서 옅어지며 아래 화면을 보여 준다.
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, useWindowDimensions, View, type ImageStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glow, ballHeight, useAboveLogo } from '../../components/Glow';
import { landing, loginAsked, useHandoff } from '../../lib/handoff';
import { colors } from '../../theme';
import { reduceMotion } from '../../lib/motion';
import { hasPendingInvite } from '../team/stores/pendingInviteStore';
import { useAuthStore } from './stores/authStore';

/** 다가오는 시간 · 홈을 기다리는 한도 · 카드가 생겼을 때의 한도 · 내려앉는 시간 · 무슨 일이 있어도 걷히는 시각 */
const COME = 260;
const WAIT = 520;
const LATE = 760;
const LAND = 320;
const LIMIT = 980;

export function LoginHandoff() {
  const flying = useHandoff((s) => s.flying);
  useEffect(() => useAuthStore.subscribe((now, before) => {
    if (now.session && !before.session && loginAsked() && !reduceMotion()) useHandoff.setState({ flying: true });
  }), []);
  return flying ? <Flight /> : null;
}

const end = () => useHandoff.setState({ flying: false, landing: false });

function Flight() {
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const above = useAboveLogo(324);
  const h = ballHeight(height);
  const w = (h * 624) / 544;
  const from = { x: (width - w) / 2, y: top + above - 24 - h };

  const root = useRef<View>(null);
  // 바탕은 처음부터 덮는다 — 아래에서 바뀌는 화면(불러오는 중 → 홈)이 비치지 않게. 이메일 로그인에는 공이 없으니 빛과 공만 떠오른다
  const cover = useRef(new Animated.Value(1)).current;
  const ball = useRef(new Animated.Value(loginAsked() === 'ball' ? 1 : 0)).current;
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const [touch, setTouch] = useState(true); // 덮고 있는 동안 보이지 않는 버튼이 눌리지 않게

  useEffect(() => {
    const run = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) =>
      Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
    Animated.parallel([run(ball, 1, 120), run(scale, 1.14, COME)]).start();

    let left = false;
    let seen = NaN; // 홈은 첫 순간 위쪽 안전 영역 없이 그려졌다가 내려온다 — 두 번 같은 자리일 때만 그곳으로 간다
    const t0 = Date.now();
    /** 홈을 보여 주기 시작한다. at 이 있으면 그 자리로 내려앉고, 없으면 그 자리에서 옅어진다 */
    const leave = (at: { x: number; y: number; scale: number } | null) => {
      left = true;
      clearInterval(look);
      const land = Math.min(LAND, LIMIT - 20 - (Date.now() - t0)); // 늦게 떠난 만큼 빨리 내려앉는다
      setTouch(false);
      if (at) useHandoff.setState({ landing: true });
      Animated.parallel(at
        ? [...([[x, at.x], [y, at.y], [scale, at.scale]] as const).map(([v, to]) => run(v, to, land, Easing.inOut(Easing.cubic))), run(cover, 0, land, Easing.in(Easing.quad))]
        : [run(ball, 0, 220), run(cover, 0, 220)]).start(({ finished }) => finished && end());
    };
    const look = setInterval(() => {
      const past = Date.now() - t0;
      if (left || past < COME) return;
      const [me, spot] = [root.current, landing.current];
      // 느린 기기에서는 홈을 그리느라 이 확인이 한도를 넘겨 돌아온다 — 카드가 막 생겼으면 조금 늦어도 내려앉는다
      if (past >= (spot ? LATE : WAIT) || hasPendingInvite()) return leave(null);
      if (!me || !spot) return;
      me.measureInWindow((ox, oy) => spot.measureInWindow((sx, sy, sw, sh) => {
        if (left || !sw) return;
        if (seen !== sy) { seen = sy; return; }
        leave({ x: sx - ox + sw / 2 - (from.x + w / 2), y: sy - oy + sh / 2 - (from.y + h / 2), scale: sw / w });
      }));
    }, 16);
    const limit = setTimeout(end, LIMIT);
    const app = AppState.addEventListener('change', (s) => s !== 'active' && end());
    return () => { clearInterval(look); clearTimeout(limit); app.remove(); };
  }, []);

  // 화면을 돌리면 자리가 다 바뀐다 — 이어 가지 않고 걷는다
  const started = useRef(width).current;
  useEffect(() => { if (width !== started) end(); }, [width]);

  return (
    <View ref={root} testID="login-handoff" collapsable={false} style={StyleSheet.absoluteFill} pointerEvents={touch ? 'auto' : 'none'} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { opacity: cover }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: ball }]}><Glow /></Animated.View>
      </Animated.View>
      <Animated.Image
        source={require('../../kickday/assets/ball.png')}
        accessible={false}
        style={[styles.ball, { left: from.x, top: from.y, width: w, height: h, opacity: ball, transform: [{ translateX: x }, { translateY: y }, { scale }] }] as unknown as ImageStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({ cover: { backgroundColor: colors.bgRoot }, ball: { position: 'absolute' } });
