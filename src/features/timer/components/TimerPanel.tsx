// src/features/timer/components/TimerPanel.tsx — 타이머 가독성/터치 수정판
// 기존 기능 100% 유지: 호루라기 사운드, 진동, 총무만 조작, 쿼터 길이 즉석 수정.
//
// ⚠ 수정 요약:
// 1) 시간 표시가 30px + "00:09:32"(시:분:초)라 작고 읽기 어려웠다 → 44px, 쿼터는 분:초만
//    (쿼터가 1시간을 넘는 경우에만 시간을 앞에 붙인다).
// 2) 컨트롤 버튼이 height 30~32px / font 11~13px로 최소 터치 영역(44px)에 크게 미달했다
//    → 46px 높이, flex 배치. 화면 폭 비율 하드코딩(SCREEN_WIDTH * 0.23)도 제거.
// 3) "경기 전"에 링을 0.475로 고정하던 눈속임을 없애고 실제 잔여 비율(1.0)을 보여준다.
// 4) 쿼터 길이 입력이 10px 회색 텍스트라 편집 가능한지 알 수 없었다 → 라벨 + 밑줄 강조.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Vibration, View, useWindowDimensions } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { colors } from '../../../theme';

const STROKE_WIDTH = 6;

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
  scoreA: number;
  scoreB: number;
  onPressScore: () => void;
  isAdmin: boolean;
}

export function TimerPanel({
  initialQuarterMinutes,
  totalQuarters = 4,
  quarter,
  onQuarterEnd,
  scoreA,
  scoreB,
  onPressScore,
  isAdmin,
}: Props) {
  const { width: SCREEN_WIDTH } = useWindowDimensions();
  const ringSize = Math.min(240, SCREEN_WIDTH * 0.64);
  const radius = (ringSize - STROKE_WIDTH) / 2;
  const circumference = 2 * Math.PI * radius;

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
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <View style={styles.content}>
      <View style={styles.head}>
        <View style={styles.quarterChip}>
          <Text style={styles.quarterText}>{quarter}쿼터</Text>
        </View>
        <Text style={styles.headSub}>
          쿼터 {quarterMinutes}분 · {totalQuarters}쿼터 중 {quarter}번째
        </Text>
      </View>

      <View style={[styles.ringSection, { width: ringSize, height: ringSize }]}>
        <Svg width={ringSize} height={ringSize}>
          <Circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            stroke={colors.greenTrack}
            strokeOpacity={0.9}
            strokeWidth={STROKE_WIDTH}
            fill="none"
          />
          <Circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            stroke={colors.greenTimer}
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            fill="none"
            transform={`rotate(-90 ${ringSize / 2} ${ringSize / 2})`}
          />
        </Svg>

        <View style={styles.ringCenter} pointerEvents="box-none">
          <Text style={styles.stateLabel}>{stateLabel}</Text>
          <Text style={[styles.timeDisplay, remainingSeconds >= 3600 && { fontSize: Math.min(38, ringSize * 0.17) }]} numberOfLines={1} adjustsFontSizeToFit>{formatTime(remainingSeconds)}</Text>
          {isAdmin ? (
            <View style={styles.quarterEditRow}>
              <TextInput
                style={[styles.quarterInput, isRunning && styles.quarterInputLocked]}
                value={String(quarterMinutes)}
                onChangeText={(text) => handleMinutesChange(text.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                editable={!isRunning}
                maxLength={3}
              />
              <Text style={styles.quarterUnit}>분</Text>
            </View>
          ) : (
            <Text style={styles.quarterStatic}>{quarterMinutes}분</Text>
          )}
        </View>
      </View>

      {isAdmin && (
        <View style={styles.controlRow}>
          <Pressable
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            onPress={handleReset}
          >
            <Ionicons name="refresh-outline" size={14} color={colors.textMuted} />
            <Text style={styles.secondaryButtonText}>초기화</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              isRunning && styles.primaryButtonPause,
              pressed && styles.pressed,
            ]}
            onPress={handleStartPause}
          >
            <Text style={[styles.primaryButtonText, isRunning && styles.primaryButtonTextPause]}>
              {isRunning ? '일시정지' : isFresh ? '시작' : '계속'}
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            onPress={handleAddMinute}
          >
            <Ionicons name="add" size={14} color={colors.textMuted} />
            <Text style={styles.secondaryButtonText}>1분</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.scoreRow}>
        <Text style={styles.scoreText}>
          A팀 {scoreA} : {scoreB} B팀
        </Text>
        <Pressable onPress={onPressScore}>
          <Text style={styles.scoreLink}>스코어 기록 →</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center' },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },

  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  quarterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.greenSurface },
  quarterText: { color: colors.green, fontSize: 14, fontWeight: '800' },
  headSub: { color: colors.textDim, fontSize: 12, fontWeight: '600' },

  ringSection: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateLabel: { color: colors.green, fontSize: 15, fontWeight: '700' },
  timeDisplay: {
    marginTop: 4,
    color: colors.text,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '800',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  quarterEditRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2, marginTop: 2 },
  quarterInput: {
    minWidth: 44,
    minHeight: 44,
    color: colors.green,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    padding: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.greenDeep,
    fontVariant: ['tabular-nums'],
  },
  quarterInputLocked: { color: colors.textDim, borderBottomColor: 'transparent' },
  quarterUnit: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  quarterStatic: { marginTop: 3, color: colors.textMuted, fontSize: 12, fontWeight: '600' },

  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginTop: 18,
  },
  secondaryButton: {
    height: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 14,
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  secondaryButtonText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  primaryButton: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.greenTimer,
  },
  primaryButtonPause: {
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLine,
  },
  primaryButtonText: { color: colors.bgRoot, fontSize: 14.5, fontWeight: '800' },
  primaryButtonTextPause: { color: colors.gold },

  scoreRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  scoreText: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  scoreLink: { color: colors.green, fontSize: 12, fontWeight: '700' },
});
