// 매치데이 소리를 낼지 정하는 곳 — 휘슬(whistle.ts)과 음성 안내(voice.ts)가 모두 canSound 하나로 묻는다.
// 지금 이 팀의 팀장이고, 이 기기의 '소리 안내'와 그 항목이 모두 켜져 있을 때만 낸다. 모르면 내지 않는다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { isTeamAdmin, useTeamStore } from '../team/stores/teamStore';

const KEYS = { all: 'kickday.sound', whistle: 'kickday.whistle', time: 'kickday.voice.time', score: 'kickday.voice.score', result: 'kickday.voice.result' };
export type SoundItem = keyof typeof KEYS;
const ITEMS = Object.keys(KEYS) as SoundItem[];

let writes: Promise<unknown> = Promise.resolve();
/** null = 아직 안 읽음. 처음 값은 켜짐, 읽지 못했으면 꺼 둔 것일 수 있어 꺼짐 */
export const useSound = create<Record<SoundItem, boolean | null> & { turn: (item: SoundItem, on: boolean) => void }>((set) => ({
  all: null, whistle: null, time: null, score: null, result: null,
  turn: (item, on) => {
    set({ [item]: on });
    writes = writes.then(() => AsyncStorage.setItem(KEYS[item], on ? 'on' : 'off')).catch(() => {});
  },
}));
export const soundReady = Promise.all(ITEMS.map(async (item) => {
  const on = await AsyncStorage.getItem(KEYS[item]).then((v) => v !== 'off', () => false);
  if (useSound.getState()[item] === null) useSound.setState({ [item]: on });
}));

export const canSound = (teamId: string | undefined, item: SoundItem) => {
  const s = useSound.getState();
  return s.all === true && s[item] === true && isTeamAdmin(teamId);
};
/** 권한을 잃거나, 팀을 바꾸거나, 로그아웃하거나, 끄는 순간 바로 멈추려고 부른다 */
export const onSoundChange = (check: () => void) => { useTeamStore.subscribe(check); useSound.subscribe(check); };
