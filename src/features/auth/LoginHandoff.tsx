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

/** 다가오는 시간 · 홈을 더 기다려 주는 한도 · 내려앉는 시간 · 무슨 일이 있어도 걷히는 시각 */
const COME = 260;
const WAIT = 520;
const LAND = 340;
const LIMIT = 950;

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
  const come = useRef(new Animated.Value(0)).current;
  const land = useRef(new Animated.Value(0)).current;
  const [to, setTo] = useState({ x: 0, y: 0, scale: 1 });
  const [touch, setTouch] = useState(true); // 덮고 있는 동안 보이지 않는 버튼이 눌리지 않게

  useEffect(() => {
    const run = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) =>
      Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
    Animated.parallel([run(ball, 1, 120), run(come, 1, COME)]).start();

    let left = false;
    const t0 = Date.now();
    /** 홈을 보여 주기 시작한다. at 이 있으면 그 자리로 내려앉고, 없으면 그 자리에서 옅어진다 */
    const leave = (at: { x: number; y: number; scale: number } | null) => {
      left = true;
      clearInterval(look);
      setTouch(false);
      if (at) {
        setTo(at);
        useHandoff.setState({ landing: true });
      }
      Animated.parallel(at
        ? [run(land, 1, LAND, Easing.inOut(Easing.cubic)), run(cover, 0, LAND, Easing.in(Easing.quad))]
        : [run(ball, 0, 220), run(cover, 0, 220)]).start(({ finished }) => finished && end());
    };
    const look = setInterval(() => {
      const past = Date.now() - t0;
      if (left || past < COME) return;
      if (past >= WAIT || hasPendingInvite()) return leave(null);
      const [me, spot] = [root.current, landing.current];
      if (!me || !spot) return;
      me.measureInWindow((ox, oy) => spot.measureInWindow((x, y, sw, sh) => {
        if (left || !sw) return;
        const scale = sw / w;
        leave({ x: x - ox + sw / 2 - (from.x + w / 2), y: y - oy + sh / 2 - (from.y + h / 2), scale });
      }));
    }, 32);
    const limit = setTimeout(end, LIMIT);
    const app = AppState.addEventListener('change', (s) => s !== 'active' && end());
    return () => { clearInterval(look); clearTimeout(limit); app.remove(); };
  }, []);

  // 화면을 돌리면 자리가 다 바뀐다 — 이어 가지 않고 걷는다
  const started = useRef(width).current;
  useEffect(() => { if (width !== started) end(); }, [width]);

  const mix = (a: number, b: number) => land.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  return (
    <View ref={root} testID="login-handoff" collapsable={false} style={StyleSheet.absoluteFill} pointerEvents={touch ? 'auto' : 'none'} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { opacity: cover }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: ball }]}><Glow /></Animated.View>
      </Animated.View>
      <Animated.Image
        source={require('../../kickday/assets/ball.png')}
        accessible={false}
        style={[styles.ball, { left: from.x, top: from.y, width: w, height: h, opacity: ball, transform: [
          { translateX: mix(0, to.x) }, { translateY: mix(0, to.y) },
          { scale: Animated.multiply(come.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }), mix(1, to.scale / 1.14)) },
        ] }] as unknown as ImageStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({ cover: { backgroundColor: colors.bgRoot }, ball: { position: 'absolute' } });
