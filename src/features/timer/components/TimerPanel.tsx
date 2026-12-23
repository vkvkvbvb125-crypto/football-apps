// src/features/timer/components/TimerPanel.tsx — 타이머 가독성/터치 수정판
// 기존 기능 100% 유지: 호루라기 사운드, 진동, 총무만 조작, 쿼터 길이 즉석 수정.
//
// ⚠ 수정 요약:
// 1) 시간 표시가 30px + "00:09:32"(시:분:초)라 작고 읽기 어려웠다 → 44px, 쿼터는 분:초만
//    (쿼터가 1시간을 넘는 경우에만 시간을 앞에 붙인다).
// 2) 컨트롤 버튼이 height 30~32px / font 11~13px로 최소 터치 영역(44px)에 크게 미달했다
//    → 46px 높이, flex 배치. 화면 폭 비율 하드코딩(SCREEN_WIDTH * 0.23)도 제거.
// 3) 원형 링 대신 화면 맨 위 전광판(점수·시간·점수)과 남은 시간 막대로 보여준다.
// 4) 쿼터 길이 입력이 10px 회색 텍스트라 편집 가능한지 알 수 없었다 → 라벨 + 밑줄 강조.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Vibration, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { colors, glass } from '../../../theme';
import { GoalScore } from '../../matchday/components/GoalScore';
import { StatStrip } from '../../../components/StatStrip';

function formatTime(totalSeconds: number) {
  const clamped = Math.max(0, totalSeconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const s = Math.floor(clamped % 60)
    .toString()
    .padStart(2, '0');
  // 쿼터는 보통 10분 내외 — 시(hour)는 실제로 넘어갈 때만 표시한다
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
}

interface Props {
  /** 경기 생성 시 정한 쿼터 길이(분) — 시작값으로만 쓰고 총무가 여전히 조정할 수 있다 */
  initialQuarterMinutes: number;
  totalQuarters?: number;
  quarter: number;
  onQuarterEnd: () => void;
  /** 전광판에 놓을 팀들 — 두 팀이면 점수·시간·점수 한 줄, 세 팀 이상이면 시간 아래 점수 줄 */
  sides: { key: string; label: string; tint: string; score: number; scorers?: string[] }[];
  /** 경기나 기록 출처가 바뀌면 값이 달라진다 — 불러온 점수를 새 골로 보고 축하하지 않게 */
  scoreKey: string;
  isAdmin: boolean;
  /** 총무: 이번 쿼터 종료 저장 */
  onEndQuarter: () => void;
}

export function TimerPanel({
  initialQuarterMinutes,
  totalQuarters = 4,
  quarter,
  onQuarterEnd,
  sides,
  scoreKey,
  isAdmin,
  onEndQuarter,
}: Props) {

  const [quarterMinutes, setQuarterMinutes] = useState(initialQuarterMinutes);
  const [remainingSeconds, setRemainingSeconds] = useState(quarterMinutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  // 남은 시간은 "끝나는 시각"에서 계산한다. setInterval 로 1초씩 빼면 앱이 백그라운드에 있거나
  // JS 가 바쁠 때 틱이 밀려 실제보다 느리게 간다.
  const endAtRef = useRef<number | null>(null);
  const onQuarterEndRef = useRef(onQuarterEnd);
  onQuarterEndRef.current = onQuarterEnd;

  const player = useAudioPlayer(require('../../../../assets/sounds/whistle.mp3'));

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true });
  }, []);

  const playWhistle = (times: number) => {
    for (let i = 0; i < times; i++) {
      setTimeout(() => {
        player.seekTo(0);
        player.play();
      }, i * 800);
    }
  };

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      if (endAtRef.current == null) return;
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left === 0) {
        // 부수효과는 setState 갱신 함수 밖에서 — 갱신 함수는 두 번 불릴 수 있어(StrictMode) 쿼터가 두 칸 넘어가곤 했다
        endAtRef.current = null;
        setIsRunning(false);
        Vibration.vibrate(500);
        playWhistle(3);
        onQuarterEndRef.current();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    // 백그라운드에서 돌아오면 바로 다시 계산
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [isRunning]);

  // 화면이 꺼지거나 앱이 백그라운드여도 쿼터 종료를 알 수 있게 종료 시각에 로컬 알림 예약.
  // 앱이 앞에 있을 땐 알림 핸들러가 없어 표시되지 않고(호루라기가 대신 울림), 멈춤·종료·화면 이탈·+1분 시 취소 후 다시 예약.
  const [endAtVersion, setEndAtVersion] = useState(0);
  useEffect(() => {
    const endAt = endAtRef.current;
    if (!isRunning || endAt == null || Platform.OS === 'web') return;
    const scheduled = Notifications.scheduleNotificationAsync({
      content: { title: `${quarter}쿼터 종료`, body: '타이머가 끝났어요', sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endAt },
    }).catch(() => null);
    return () => {
      scheduled.then((id) => {
        if (id) Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
      });
    };
  }, [isRunning, endAtVersion]);

  // 쿼터가 바뀌면(다음 쿼터로 넘어가면) 새 쿼터 길이로 리셋
  useEffect(() => {
    endAtRef.current = null;
    setIsRunning(false);
    setRemainingSeconds(quarterMinutes * 60);
  }, [quarter]);

  const handleStartPause = () => {
    if (isRunning) {
      endAtRef.current = null;
      setIsRunning(false);
      return;
    }
    if (remainingSeconds <= 0) return; // 0분이면 시작하자마자 쿼터가 넘어가던 문제
    endAtRef.current = Date.now() + remainingSeconds * 1000;
    playWhistle(1);
    setIsRunning(true);
  };

  const handleReset = () => {
    endAtRef.current = null;
    setIsRunning(false);
    setRemainingSeconds(quarterMinutes * 60);
  };

  const handleMinutesChange = (text: string) => {
    const value = Number(text) || 0;
    setQuarterMinutes(value);
    if (!isRunning) setRemainingSeconds(value * 60);
  };

  const handleAddMinute = () => {
    if (endAtRef.current != null) {
      endAtRef.current += 60_000;
      setEndAtVersion((v) => v + 1); // 예약 알림도 1분 뒤로
    }
    setRemainingSeconds((prev) => prev + 60);
  };

  const totalSeconds = quarterMinutes * 60;
  const isFresh = remainingSeconds === totalSeconds;
  const stateLabel =
    remainingSeconds === 0 ? '쿼터 종료' : isRunning ? '진행 중' : isFresh ? '경기 전' : '일시정지';
  const progress = totalSeconds > 0 ? Math.min(1, remainingSeconds / totalSeconds) : 0;

  const two = sides.length === 2;
  const big = Math.max(0, ...sides.map((x) => x.score)) > 9;
  const scoreStyle = [styles.score, !two && styles.scoreSmall, big && { fontSize: two ? 66 : 48 }];
  const side = (x: Props['sides'][number]) => (
    <View key={x.key} style={styles.side}>
      <Text style={[styles.team, { color: x.tint }]} numberOfLines={1}>{x.label}</Text>
      <GoalScore key={`${x.key}${scoreKey}`} value={x.score} color={x.tint} style={scoreStyle} />
    </View>
  );
  const clock = (
    <View style={[styles.clock, !two && { paddingBottom: 0 }]}>
      <Text style={styles.state}>{quarter}쿼터 {stateLabel}</Text>
      <Text style={[styles.time, remainingSeconds >= 3600 && { fontSize: 36 }]} numberOfLines={1}>{formatTime(remainingSeconds)}</Text>
    </View>
  );

  return (
    <View style={{ gap: 18 }}>
      {/* 전광판: 점수 — 시간 — 점수. 읽기만 하는 정보라 카드 없음 */}
      <View>
        {two ? (
          <>
            <View style={styles.board}>
              {side(sides[0])}
              {clock}
              {side(sides[1])}
            </View>
            {/* 점수 아래 팀별 득점자 — 숫자 아래 빈 자리를 채운다 */}
            {(sides[0].scorers?.length || sides[1].scorers?.length) ? (
              <View style={[styles.board, { alignItems: 'flex-start', marginBottom: 6 }]}>
                {sides.map((x) => (
                  <View key={x.key} style={styles.side}>
                    {x.scorers?.map((t) => <Text key={t} style={styles.scorer} numberOfLines={1}>{t}</Text>)}
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <>
            {clock}
            <View style={[styles.board, { justifyContent: 'space-around', marginTop: 6 }]}>{sides.map(side)}</View>
          </>
        )}
        <View style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
        {/* 숫자 띠 — 라벨 위·숫자 아래 */}
        <View style={{ marginTop: 14 }}>
          <StatStrip items={[['쿼터', `${quarter} / ${totalQuarters}`, true], ['쿼터 길이', `${quarterMinutes}분`], ['골', `${sides.reduce((n, x) => n + x.score, 0)}`]]} />
        </View>
      </View>

      {isAdmin && (
        <View style={styles.card}>
          <View style={styles.row}>
            <Pressable style={({ pressed }) => [styles.ghost, pressed && styles.pressed]} onPress={handleReset}>
              <Ionicons name="refresh-outline" size={16} color={colors.textMuted} />
              <Text style={styles.ghostText}>초기화</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.main, isRunning && styles.mainPause, pressed && styles.pressed]}
              onPress={handleStartPause}
            >
              <Ionicons name={isRunning ? 'pause' : 'play'} size={18} color={isRunning ? colors.textStrong : colors.onGreen} />
              <Text style={[styles.mainText, isRunning && { color: colors.textStrong }]}>{isRunning ? '일시정지' : isFresh ? '시작' : '계속'}</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.ghost, pressed && styles.pressed]} onPress={handleAddMinute}>
              <Ionicons name="add" size={16} color={colors.textMuted} />
              <Text style={styles.ghostText}>1분</Text>
            </Pressable>
          </View>
          <View style={[styles.row, { alignItems: 'center' }]}>
            <Text style={styles.len}>쿼터 길이</Text>
            <TextInput
              style={[styles.input, isRunning && styles.inputLocked]}
              value={String(quarterMinutes)}
              onChangeText={(text) => handleMinutesChange(text.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              editable={!isRunning}
              maxLength={3}
              accessibilityLabel="쿼터 길이(분)"
            />
            <Text style={[styles.len, { marginLeft: 0 }]}>분</Text>
            <View style={{ flex: 1 }} />
            <Pressable style={({ pressed }) => [styles.ghost, pressed && styles.pressed]} onPress={onEndQuarter}>
              <Text style={[styles.ghostText, { color: colors.textStrong }]}>{quarter}쿼터 종료 저장</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.82 },
  board: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  side: { minWidth: 76, maxWidth: 100, alignItems: 'center' },
  team: { fontSize: 15, fontWeight: '800' },
  scorer: { color: colors.textMuted, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  score: { color: colors.text, fontSize: 92, lineHeight: 98, fontWeight: '800', letterSpacing: -4, fontVariant: ['tabular-nums'] },
  scoreSmall: { fontSize: 64, lineHeight: 70, letterSpacing: -3 },
  clock: { flex: 1, alignItems: 'center', paddingBottom: 14 },
  state: { color: colors.green, fontSize: 14, fontWeight: '800' },
  time: { color: colors.text, fontSize: 50, lineHeight: 58, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.greenTrack, overflow: 'hidden', marginTop: 4 },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.green },
  card: { padding: 12, gap: 8, ...glass },
  row: { flexDirection: 'row', gap: 8 },
  main: { flex: 1, height: 56, borderRadius: 12, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenFill },
  mainPause: { backgroundColor: colors.fillMuted, borderWidth: 1, borderColor: colors.borderControl },
  mainText: { color: colors.onGreen, fontSize: 17, fontWeight: '800' },
  ghost: { minHeight: 48, paddingHorizontal: 14, borderRadius: 14, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  ghostText: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  len: { color: colors.textMuted, fontSize: 14, fontWeight: '600', marginLeft: 4 },
  input: { width: 48, height: 44, padding: 0, textAlign: 'center', color: colors.green, fontSize: 17, fontWeight: '800', borderRadius: 12, borderWidth: 1, borderColor: colors.greenDeep, fontVariant: ['tabular-nums'] },
  inputLocked: { color: colors.textDim, borderColor: 'transparent', width: 44, marginHorizontal: -8 },
});
