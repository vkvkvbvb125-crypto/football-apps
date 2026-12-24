// 경기 휘슬 — 소리·진동·쿼터 종료 예약 알림은 앱에서 여기만 낸다. 점검: node scripts/check-whistle.mjs (소리 없이)
// 울리는 조건은 sound.ts 의 canSound 하나: 지금 이 팀의 팀장이고, 이 기기의 소리 안내와 '경기 휘슬'이 켜져 있다.
// 타이머는 시작을 누른 기기에서만 가므로 팀장이 여럿이어도 그 기기만 울린다.
import { Platform, Vibration } from 'react-native';
import * as Notifications from 'expo-notifications';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { QUARTER_END, type Clock } from './clock';
import { canSound, onSoundChange } from './sound';

/** 기기 호출만 모은 곳 — 점검과 미리보기가 바꿔 끼운다 */
export const device = {
  /** 무음 모드에서도 들리게 — 음성 안내도 이것을 쓴다 */
  loud: (): Promise<unknown> => setAudioModeAsync({ playsInSilentMode: true }),
  player: (): { play: () => void; pause: () => void; seekTo: (s: number) => unknown } => {
    void Promise.resolve(device.loud()).catch(() => {});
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

const GAP = 800;
const LATE = 2000;
/** 휘슬 파일 길이(3.36초)와 소리 정리 시간 */
const LENGTH = 3600;
let player: ReturnType<typeof device.player> | null = null;
let waiting: ReturnType<typeof setTimeout>[] = [];
let busyUntil = 0;
let soundUntil = 0;
/** 휘슬 소리가 끝나는 시각 — 음성 안내는 그 뒤에 말한다 */
export const quietAt = () => soundUntil;
/** 휘슬을 불기 직전 — 음성 안내가 말을 끊는다 */
export const whistling = { start: () => {} };
/** 지금 울리거나 예약한 팀 — 조건이 깨지면 이 팀 것을 멈춘다 */
let soundTeam: string | undefined;
let alarmTeam: string | undefined;

/** 첫 휘슬이 늦지 않게 기록 화면이 열릴 때 소리 파일을 미리 읽는다. 울리지 않는다 */
export const prepareWhistle = (teamId: string) => {
  if (canSound(teamId, 'whistle')) player ??= device.player();
};

/** 시작 1번, 끝 3번. 앞 휘슬이 아직 울리는 중이면 겹쳐 울리지 않는다 */
export function blow(teamId: string, times: 1 | 3, now = Date.now()) {
  if (!canSound(teamId, 'whistle') || now < busyUntil) return;
  prepareWhistle(teamId);
  soundTeam = teamId;
  busyUntil = now + times * GAP;
  soundUntil = now + (times - 1) * GAP + LENGTH;
  whistling.start();
  if (times === 3) device.vibrate();
  const once = () => {
    if (!canSound(teamId, 'whistle')) return;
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
  if (!canSound(teamId, 'whistle') || endAt <= Date.now()) return;
  alarmTeam = teamId;
  return inOrder(async () => { if (canSound(teamId, 'whistle')) await device.schedule(quarter, endAt); });
}

// 권한을 잃거나, 팀을 바꾸거나, 로그아웃하거나, 끄는 순간 — 울리던 것과 남은 것, 예약까지 모두 멈춘다
const check = () => {
  if (soundTeam && !canSound(soundTeam, 'whistle')) {
    waiting.forEach(clearTimeout);
    waiting = [];
    player?.pause();
    device.stopVibrate();
    soundTeam = undefined;
    busyUntil = 0;
    soundUntil = 0;
  }
  if (alarmTeam && !canSound(alarmTeam, 'whistle')) void cancelAlarm();
};
onSoundChange(check);
// 앱이 강제로 꺼지면 예약이 남는다. 다시 켜면 타이머는 멈춰 있으므로 지운다
void cancelAlarm();
