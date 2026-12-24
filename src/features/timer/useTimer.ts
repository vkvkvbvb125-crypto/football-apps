// 쿼터 타이머 — 팀장이 경기 기록 화면을 볼 때만 쓴다(팀원 화면은 이 훅도 소리 파일도 쓰지 않는다).
// 호루라기는 두 때만 분다: 팀장이 시작·재개를 누른 순간 한 번, 쿼터 시간이 다 된 순간 세 번(+진동).
// 화면이 열리거나 보관한 타이머를 읽는 것만으로는 시작하지도 불지도 않는다.
import { useEffect, useReducer, useRef } from 'react';
import { AppState, Platform, Vibration } from 'react-native';
import * as Notifications from 'expo-notifications';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { addMinute, clockFor, freshClock, isFresh, leftOf, pauseClock, startClock } from './clock';
import { useTimerStore } from './timerStore';

export function useTimer(key: string, quarter: number, minutes: number) {
  const saved = useTimerStore((s) => s.clocks[key]);
  const save = useTimerStore((s) => s.set);
  const clock = clockFor(saved, quarter, minutes);
  const latest = useRef(clock);
  latest.current = clock;
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const player = useAudioPlayer(require('../../../assets/sounds/whistle.mp3'));
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true });
  }, []);
  const whistle = (times: number) => {
    for (let i = 0; i < times; i++) {
      setTimeout(() => {
        player.seekTo(0);
        player.play();
      }, i * 800);
    }
  };

  const { endAt } = clock;
  useEffect(() => {
    if (endAt == null) return;
    const tick = (quiet?: boolean) => {
      redraw();
      if (Date.now() < endAt || latest.current.endAt !== endAt) return;
      const over = { ...latest.current, left: 0, endAt: null };
      latest.current = over;
      save(key, over);
      if (quiet) return; // 다른 화면을 보는 사이 이미 끝나 있던 쿼터 — 늦게 불지 않는다
      Vibration.vibrate(500);
      whistle(3);
    };
    tick(true);
    const id = setInterval(tick, 250);
    // 백그라운드에서 돌아오면 바로 다시 계산
    const sub = AppState.addEventListener('change', (st) => st === 'active' && tick());
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [key, endAt]);

  // 화면이 꺼져 있어도 쿼터 종료를 알 수 있게 종료 시각에 기기 알림을 예약한다. 멈춤·종료·+1분이면 취소하고 다시 예약.
  useEffect(() => {
    if (endAt == null || endAt <= Date.now() || Platform.OS === 'web') return;
    const scheduled = Notifications.scheduleNotificationAsync({
      content: { title: `${quarter}쿼터 종료`, body: '타이머가 끝났어요', sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endAt },
    }).catch(() => null);
    return () => {
      scheduled.then((id) => {
        if (id) Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
      });
    };
  }, [key, endAt]);

  return {
    left: leftOf(clock, Date.now()),
    minutes: clock.minutes,
    running: endAt != null,
    /** 이번 쿼터 타이머를 아직 건드리지 않았다 */
    fresh: isFresh(clock),
    /** 이 경기에서 타이머를 쓴 적이 있다 */
    used: !!saved,
    start: () => {
      const next = startClock(latest.current, Date.now());
      if (next === latest.current) return; // 이미 가는 중이거나 남은 시간이 없다
      latest.current = next;
      save(key, next);
      whistle(1);
    },
    pause: () => save(key, pauseClock(latest.current, Date.now())),
    addMinute: () => save(key, addMinute(latest.current)),
    /** 이번 쿼터를 처음부터 (길이를 바꾸면 그 길이로) */
    reset: (m = clock.minutes) => save(key, freshClock(quarter, m)),
  };
}
