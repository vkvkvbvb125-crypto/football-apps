import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Animated, AppState, BackHandler, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { loginAsked, useHandoff } from '../../lib/handoff';
import { reduceMotion, useReduceMotion } from '../../lib/motion';
import { colors } from '../../theme';
import { useAuthStore } from './stores/authStore';

const DURATION = 336;
const finish = () => useHandoff.setState({ active: false, asking: null });

/** 세션이 확인된 뒤에만 새 화면을 마운트한다. 기존 로그인 스택은 사라질 때까지 그대로 둔다. */
export function LoginHandoff({ showLogin, login, children }: { showLogin: boolean; login: ReactNode; children: ReactNode }) {
  const active = useHandoff(s => s.active);
  const reduced = useReduceMotion();
  const { width } = useWindowDimensions();
  const progress = useRef(new Animated.Value(0)).current;

  useLayoutEffect(() => useAuthStore.subscribe((now, prev) => {
    if (!now.session) {
      if (useHandoff.getState().active) finish();
    } else if (showLogin && !prev.session && loginAsked() && !['join', 'recovery'].includes(useHandoff.getState().asking!) && !reduceMotion()) {
      progress.setValue(0);
      useHandoff.setState({ active: true });
    }
  }), [showLogin, progress]);

  useEffect(() => {
    if (!active) return;
    if (reduced) { finish(); return; }
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    const app = AppState.addEventListener('change', state => { if (state !== 'active') finish(); });
    const animation = Animated.timing(progress, {
      toValue: 1, duration: DURATION, easing: Easing.out(Easing.quad), useNativeDriver: true,
    });
    animation.start(({ finished }) => { if (finished) finish(); });
    const guard = setTimeout(finish, DURATION + 150);
    return () => {
      animation.stop();
      clearTimeout(guard);
      app.remove();
      back.remove();
      finish();
    };
  }, [active, progress, reduced, width]);

  return (
    <View style={styles.root}>
      {!showLogin && <Animated.View needsOffscreenAlphaCompositing={active} testID="session-screen" style={[styles.root, active && {
        opacity: progress.interpolate({ inputRange: [0, 0.52, 0.61, 0.74, 0.9, 1], outputRange: [0, 0.09, 0.28, 0.56, 0.9, 1] }),
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 0.48, 1], outputRange: [8, 8, 0] }) }],
      }]} pointerEvents={active ? 'none' : 'auto'} aria-hidden={active}>
        {children}
      </Animated.View>}
      {(showLogin || active) && <Animated.View needsOffscreenAlphaCompositing={active} testID="login-screen" pointerEvents={active ? 'none' : 'auto'} aria-hidden={active}
        style={[StyleSheet.absoluteFill, active && { opacity: progress.interpolate({ inputRange: [0, 0.32, 0.59, 0.74, 1], outputRange: [1, 0.92, 0.28, 0, 0] }) }]}>
        {login}
      </Animated.View>}
      {active && <View style={StyleSheet.absoluteFill} testID="login-handoff" onStartShouldSetResponder={() => true} />}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bgRoot } });
