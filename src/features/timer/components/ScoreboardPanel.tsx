// src/features/timer/components/ScoreboardPanel.tsx — 리디자인 적용판
// 점수는 AssignmentScreen에 끌어올린 상태를 그대로 받는다(controlled) — TimerPanel의
// "스코어 기록 →" 요약과 같은 값을 공유하기 위함. 점수 자체는 DB에 저장하는 곳이 없어서
// 이 화면을 벗어나면(경기운영 탭 이탈) 사라진다 — "경기 종료" 버튼만 실제로 matches.status를
// completed로 바꾼다.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { reduceMotion } from '../../../lib/motion';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { glass, colors, radius, alpha } from '../../../theme';

/**
 * 점수 숫자 + 골 축하. 점수가 오를 때 한 번만: 숫자가 살짝 튀고(240ms) 위로 '골!'이 떠올랐다 사라진다(약 1초).
 * 내릴 때·처음 그릴 때는 없음. '동작 줄이기'면 움직임 없이 '골!' 글자만 1초 보였다 사라진다.
 */
function GoalScore({ value, dim, color }: { value: number; dim: boolean; color: string }) {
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
        <Text style={[styles.score, dim && styles.scoreDim]}>{value}</Text>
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

interface Props {
  scoreA: number;
  scoreB: number;
  onChangeA: (score: number) => void;
  onChangeB: (score: number) => void;
  isAdmin: boolean;
  onFinish: () => void;
}

export function ScoreboardPanel({ scoreA, scoreB, onChangeA, onChangeB, isAdmin, onFinish }: Props) {
  const winner = scoreA === scoreB ? null : scoreA > scoreB ? 'A' : 'B';

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.head}>
          <Text style={styles.headText}>{winner ? `${winner}팀 리드` : '동점'}</Text>
        </View>

        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={[styles.team, { color: colors.green }]}>A팀</Text>
            <GoalScore value={scoreA} dim={winner === 'B'} color={colors.green} />
            {isAdmin && (
              <View style={styles.btnRow}>
                <Pressable
                  onPress={() => onChangeA(Math.max(0, scoreA - 1))}
                  style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
                >
                  <Text style={styles.btnText}>−</Text>
                </Pressable>
                <Pressable
                  onPress={() => onChangeA(scoreA + 1)}
                  style={({ pressed }) => [styles.btn, styles.btnA, pressed && styles.pressed]}
                >
                  <Text style={[styles.btnText, { color: colors.green }]}>+</Text>
                </Pressable>
              </View>
            )}
          </View>

          <Text style={styles.vs}>VS</Text>

          <View style={styles.col}>
            <Text style={[styles.team, { color: colors.blue }]}>B팀</Text>
            <GoalScore value={scoreB} dim={winner === 'A'} color={colors.blue} />
            {isAdmin && (
              <View style={styles.btnRow}>
                <Pressable
                  onPress={() => onChangeB(Math.max(0, scoreB - 1))}
                  style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
                >
                  <Text style={styles.btnText}>−</Text>
                </Pressable>
                <Pressable
                  onPress={() => onChangeB(scoreB + 1)}
                  style={({ pressed }) => [styles.btn, styles.btnB, pressed && styles.pressed]}
                >
                  <Text style={[styles.btnText, { color: colors.blue }]}>+</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>

      {isAdmin && (
        <>
          <Pressable
            onPress={() => {
              onChangeA(0);
              onChangeB(0);
            }}
            style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
          >
            <Text style={styles.resetText}>스코어 초기화</Text>
          </Pressable>

          <Pressable onPress={onFinish} style={({ pressed }) => [styles.finish, pressed && styles.pressed]}>
            <Text style={styles.finishText}>경기 종료 → 정산으로</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingBottom: 20 },
  pressed: { opacity: 0.8 },

  card: {
    ...glass,
    borderRadius: radius.hero,
    padding: 20,
    gap: 18,
  },
  head: { alignItems: 'center' },
  headText: { color: colors.textDim, fontSize: 12, fontWeight: '700' },

  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  col: { flex: 1, alignItems: 'center', gap: 8 },
  team: { fontSize: 13, fontWeight: '800' },
  score: {
    color: colors.text,
    fontSize: 52,
    fontWeight: '800',
    letterSpacing: -2,
    lineHeight: 56,
    fontVariant: ['tabular-nums'],
  },
  scoreDim: { color: colors.textMuted },
  scoreBox: { alignItems: 'center' },
  // 숫자 오른쪽 위 — 팀 이름과 겹치지 않게
  goal: { position: 'absolute', top: 2, left: '100%', marginLeft: 2 },
  goalText: { fontSize: 14, fontWeight: '900' },
  vs: { color: colors.textMuted, fontSize: 13, fontWeight: '800' },

  btnRow: { flexDirection: 'row', gap: 6 },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  btnA: { backgroundColor: colors.greenSurface, borderColor: colors.greenDeep },
  btnB: { backgroundColor: alpha(colors.blue, 0.10), borderColor: colors.blueLine },
  btnText: { color: colors.textMuted, fontSize: 18, fontWeight: '700' },

  reset: {
    height: 48,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  resetText: { color: colors.textStrong, fontSize: 13.5, fontWeight: '800' },

  finish: {
    height: 48,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.green,
  },
  finishText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },
});
