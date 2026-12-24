// src/features/matchday/components/GoalScore.tsx
// 점수 숫자 + 골 축하 — 예전 ScoreboardPanel 의 효과를 그대로 옮겼다.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { reduceMotion } from '../../../lib/motion';
import { Text } from '../../../components/nativeText';
import { font } from '../../../theme';

/**
 * 점수가 오를 때 한 번만: 숫자가 살짝 튀고(240ms) 위로 '골!'이 떠올랐다 사라진다(약 1초).
 * 내릴 때·처음 그릴 때는 없음. '동작 줄이기'면 움직임 없이 '골!' 글자만 1초 보였다 사라진다.
 */
export function GoalScore({ value, color, style }: { value: number; color: string; style: StyleProp<TextStyle> }) {
  const prev = useRef(value);
  const pop = useRef(new Animated.Value(0)).current;
  const [goals, setGoals] = useState(0);
  useEffect(() => {
    const up = value > prev.current;
    prev.current = value;
    if (!up) return;
    setGoals((g) => g + 1);
    pop.setValue(0);
    if (reduceMotion()) {
      pop.setValue(0.5);
      const t = setTimeout(() => pop.setValue(1), 1000);
      return () => clearTimeout(t);
    }
    Animated.timing(pop, { toValue: 1, duration: 1000, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [value]);
  const still = reduceMotion();
  return (
    <View style={styles.scoreBox}>
      <Animated.View style={!still && { transform: [{ scale: pop.interpolate({ inputRange: [0, 0.12, 0.24, 1], outputRange: [1, 1.2, 1, 1] }) }] }}>
        <Text style={style}>{value}</Text>
      </Animated.View>
      {goals > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.goal,
            still
              ? { opacity: pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] }) }
              : {
                  opacity: pop.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [6, -14] }) }],
                },
          ]}
        >
          <Text accessibilityLiveRegion="polite" style={[styles.goalText, { color }]}>골!</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scoreBox: { alignItems: 'center' },
  // 숫자 오른쪽 위 — 팀 이름과 겹치지 않게
  goal: { position: 'absolute', top: 2, left: '100%', marginLeft: 2 },
  goalText: { ...font.cardTitle },
});
