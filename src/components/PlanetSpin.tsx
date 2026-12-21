// 홈 행성 자전 — 원형으로 자른 창 안에서 표면 띠만 옆으로 흐르고, 음영·고리는 위에 멈춰 있다.
// 이미지는 scripts/make-planet-spin.py가 만든다 (비율을 바꾸면 아래 숫자도 같이 바꾼다).
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useReduceMotion } from './GlassBubbles';

const TURN_MS = 20_000;
const FRAME = 567; // planet-shade.png 한 변 (planet.png와 같은 틀)
const BALL = 376; // 원형 창 지름. 구(382)보다 조금 작아야 픽셀 반올림으로 표면이 테두리 밖에 비치지 않는다
const STRIP = 1600 / 382; // 표면 띠 가로/세로 비
const PERIOD = 1200 / 1600; // 1200px마다 반복되고 뒤 400px은 앞부분을 이어 붙인 것

export function PlanetSpin({ size }: { size: number }) {
  const turn = useRef(new Animated.Value(0)).current;
  const focused = useIsFocused();
  const reduced = useReduceMotion();
  const spinning = focused && !reduced;

  useEffect(() => {
    if (!spinning) return;
    // 웹에는 네이티브 드라이버가 없어 켜 두면 loop가 한 바퀴만 돌고 멈춘다
    const useNativeDriver = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.timing(turn, { toValue: 1, duration: TURN_MS, easing: Easing.linear, useNativeDriver, isInteraction: false }),
    );
    turn.setValue(0); // 네이티브 loop는 시작할 때의 값을 매 바퀴 출발점으로 쓴다 — 도중 값이면 바퀴마다 튄다
    loop.start();
    return () => loop.stop();
  }, [spinning, turn]);

  const ball = (size * BALL) / FRAME;
  const strip = ball * STRIP;
  const inset = (size - ball) / 2;
  return (
    <>
      {/* 고리와 같은 기울기(22.5°)로 흐른다 */}
      <View style={[styles.ball, { left: inset, top: inset, width: ball, height: ball, borderRadius: ball / 2 }]}>
        <Animated.Image source={require('../../assets/planet-surface.png')} accessible={false} fadeDuration={0}
          style={{
            width: strip,
            height: ball,
            // 정확히 한 주기만큼 움직이므로 끝과 처음 그림이 같다
            transform: [{ translateX: turn.interpolate({ inputRange: [0, 1], outputRange: [-strip * PERIOD, 0] }) }],
          }} />
      </View>
      <Image source={require('../../assets/planet-shade.png')} accessible={false} fadeDuration={0}
        style={[StyleSheet.absoluteFill, { width: size, height: size }]} />
    </>
  );
}

const styles = StyleSheet.create({
  ball: { position: 'absolute', overflow: 'hidden', transform: [{ rotate: '22.5deg' }] },
});
