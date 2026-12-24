// 경기 휘슬 — 소리·진동·쿼터 종료 예약 알림은 앱에서 여기만 낸다. 점검: node scripts/check-whistle.mjs (소리 없이)
// 울리는 조건은 canWhistle 하나: 지금 이 팀의 팀장이고, 이 기기의 '경기 휘슬'이 켜져 있다. 모르면 울리지 않는다.
// 타이머는 시작을 누른 기기에서만 가므로 팀장이 여럿이어도 그 기기만 울린다.
import { Platform, Vibration } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { create } from 'zustand';
import { isTeamAdmin, useTeamStore } from '../team/stores/teamStore';
import { QUARTER_END, type Clock } from './clock';

/** 기기 호출만 모은 곳 — 점검과 미리보기가 바꿔 끼운다 */
export const device = {
  player: (): { play: () => void; pause: () => void; seekTo: (s: number) => unknown } => {
    void Promise.resolve(setAudioModeAsync({ playsInSilentMode: true })).catch(() => {}); // 무음 모드에서도 울린다
    return createAudioPlayer(require('../../../assets/sounds/whistle.mp3'));
  },
  vibrate: () => Vibration.vibrate(500),
  stopVibrate: () => Vibration.cancel(),
  /** 화면이 꺼져 있어도 쿼터 종료를 알 수 있게 — 이 경우의 소리는 기기 알림음이다 */
  schedule: async (quarter: number, date: number): Promise<unknown> =>
    Platform.OS === 'web' ? undefined : Notifications.scheduleNotificationAsync({
      identifier: QUARTER_END,
      content: { title: `${quarter}쿼터 종료`, body: '타이머가 끝났어요', sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
    }),
  unschedule: async (): Promise<unknown> => (Platform.OS === 'web' ? undefined : Notifications.cancelScheduledNotificationAsync(QUARTER_END)),
};

const KEY = 'kickday.whistle';
let writes: Promise<unknown> = Promise.resolve();
/** on: null = 아직 안 읽음. 처음 값은 켜짐, 읽지 못했으면 꺼 둔 것일 수 있어 꺼짐 */
export const useWhistle = create<{ on: boolean | null; setOn: (on: boolean) => void }>((set) => ({
  on: null,
  setOn: (on) => {
    set({ on });
    writes = writes.then(() => AsyncStorage.setItem(KEY, on ? 'on' : 'off')).catch(() => {});
  },
}));
export const whistleReady = AsyncStorage.getItem(KEY).then((v) => v !== 'off', () => false).then((on) => {
  if (useWhistle.getState().on === null) useWhistle.setState({ on });
});

export const canWhistle = (teamId: string | undefined) => useWhistle.getState().on === true && isTeamAdmin(teamId);

const GAP = 800;
const LATE = 2000;
let player: ReturnType<typeof device.player> | null = null;
let waiting: ReturnType<typeof setTimeout>[] = [];
let busyUntil = 0;
/** 지금 울리거나 예약한 팀 — 조건이 깨지면 이 팀 것을 멈춘다 */
let soundTeam: string | undefined;
let alarmTeam: string | undefined;

/** 첫 휘슬이 늦지 않게 기록 화면이 열릴 때 소리 파일을 미리 읽는다. 울리지 않는다 */
export const prepareWhistle = (teamId: string) => {
  if (canWhistle(teamId)) player ??= device.player();
};

/** 시작 1번, 끝 3번. 앞 휘슬이 아직 울리는 중이면 겹쳐 울리지 않는다 */
export function blow(teamId: string, times: 1 | 3, now = Date.now()) {
  if (!canWhistle(teamId) || now < busyUntil) return;
  prepareWhistle(teamId);
  soundTeam = teamId;
  busyUntil = now + times * GAP;
  if (times === 3) device.vibrate();
  const once = () => {
    if (!canWhistle(teamId)) return;
    player?.seekTo(0);
    player?.play();
  };
  once();
  waiting = Array.from({ length: times - 1 }, (_, i) => setTimeout(once, (i + 1) * GAP));
}

/** 쿼터 시간이 다 됐을 때 분다. 앱이 잠든 사이 이미 끝난 쿼터는 예약 알림이 알렸으므로 늦게 불지 않는다 */
export const blowOver = (teamId: string, endAt: number, now = Date.now()) => {
  if (now - endAt < LATE) blow(teamId, 3, now);
};
/** 가던 쿼터를 손으로 끝낼 때(쿼터 종료·경기 종료) 분다. 멈춰 있거나 시간이 다 돼 이미 분 쿼터에는 불지 않는다 */
export const blowIfGoing = (teamId: string, clock: Clock | null | undefined, quarter: number, now = Date.now()) => {
  if (clock?.quarter === quarter && clock.endAt != null && clock.endAt > now) blow(teamId, 3, now);
};

// 예약과 취소는 부른 순서대로 — 늦게 끝난 옛 취소가 새 예약을 지우지 않게
let alarms: Promise<unknown> = Promise.resolve();
const inOrder = (f: () => Promise<unknown>) => { alarms = alarms.then(f).catch(() => {}); return alarms; };
export function cancelAlarm() {
  alarmTeam = undefined;
  return inOrder(device.unschedule);
}
export function setAlarm(teamId: string, quarter: number, endAt: number) {
  if (!canWhistle(teamId) || endAt <= Date.now()) return;
  alarmTeam = teamId;
  return inOrder(async () => { if (canWhistle(teamId)) await device.schedule(quarter, endAt); });
}

// 권한을 잃거나, 팀을 바꾸거나, 로그아웃하거나, 끄는 순간 — 울리던 것과 남은 것, 예약까지 모두 멈춘다
const check = () => {
  if (soundTeam && !canWhistle(soundTeam)) {
    waiting.forEach(clearTimeout);
    waiting = [];
    player?.pause();
    device.stopVibrate();
    soundTeam = undefined;
    busyUntil = 0;
  }
  if (alarmTeam && !canWhistle(alarmTeam)) void cancelAlarm();
};
useTeamStore.subscribe(check);
useWhistle.subscribe(check);
// 앱이 강제로 꺼지면 예약이 남는다. 다시 켜면 타이머는 멈춰 있으므로 지운다
void cancelAlarm();
