// 화면 전체를 불러오는 동안(시안 2) — 로고 + 도는 고리 + 무엇을 하는지. 로고는 시작 그림과 같은 자리(화면 정중앙). '동작 줄이기'면 고리는 멈춰 있다.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { KickdayLogo, OPENING_LOGO } from '../kickday/KickdayLogo';
import { useReduceMotion } from '../lib/motion';
import { colors, font } from '../theme';

export function LoadingScreen({ label }: { label?: string }) {
  const turn = useRef(new Animated.Value(0)).current;
  const still = useReduceMotion();
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [still]);
  return (
    <View style={styles.root}>
      <KickdayLogo size={OPENING_LOGO} />
      <View style={styles.below}>
        <Animated.View accessibilityRole="progressbar" accessibilityLabel={label ?? '불러오는 중'} style={[styles.ring, { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]} />
        <Text style={styles.label}>{label ?? ' '}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, backgroundColor: colors.bgRoot },
  below: { position: 'absolute', top: '50%', left: 24, right: 24, marginTop: 24, alignItems: 'center' },
  ring: { width: 48, height: 48, marginVertical: 24, borderRadius: 24, borderWidth: 4, borderColor: colors.modalRaised, borderTopColor: colors.green },
  label: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
