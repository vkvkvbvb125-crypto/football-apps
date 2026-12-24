// 경기별 타이머를 기억하고 기기에 보관한다 — 앱이 꺼져도 남은 시간을 이어 간다(시안 43).
// 여기서는 타이머를 시작하지 않는다. 가던 타이머를 기기에서 읽어도 멈춘 채로 보여 주고, 팀장이 '기록 이어가기'를 눌러야 다시 간다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useAuthStore } from '../auth/stores/authStore';
import { parseClock, pauseClock, type Clock } from './clock';

export const clockKey = (teamId: string, matchId: string) => `matchday:clock:${useAuthStore.getState().session?.user.id}:${teamId}:${matchId}`;

interface TimerState {
  /** undefined = 아직 안 읽음, null = 시작한 적 없음 */
  clocks: Record<string, Clock | null | undefined>;
  /** 앱이 꺼지기 전에 보관한 타이머 — 이어갈지 아직 묻지 않은 것 */
  interrupted: Record<string, Clock | undefined>;
  load: (key: string) => Promise<void>;
  set: (key: string, clock: Clock | null) => void;
  /** 이어가기: 가던 타이머면 실제로 흐른 시간을 뺀 채 계속 간다. 닫기: 지금 남은 시간에서 멈춘다 */
  answer: (key: string, go: boolean) => void;
}

const loads = new Map<string, Promise<void>>();
/** 부른 순서대로 저장한다 — 늦게 끝난 옛 저장이 새 값을 덮지 않게 */
let tail: Promise<unknown> = Promise.resolve();
const persist = (key: string, clock: Clock | null) => {
  tail = tail.then(() => (clock ? AsyncStorage.setItem(key, JSON.stringify(clock)) : AsyncStorage.removeItem(key))).catch(() => {});
};

export const useTimerStore = create<TimerState>((set, get) => ({
  clocks: {},
  interrupted: {},
  load: (key) => {
    const started = loads.get(key);
    if (started) return started;
    const p = (async () => {
      const saved = parseClock(await AsyncStorage.getItem(key).catch(() => null));
      if (get().clocks[key] !== undefined) return; // 읽는 사이 이미 시작했다
      set((s) => ({
        clocks: { ...s.clocks, [key]: saved && pauseClock(saved, Date.now()) },
        interrupted: { ...s.interrupted, [key]: saved ?? undefined },
      }));
    })();
    loads.set(key, p);
    return p;
  },
  set: (key, clock) => {
    set((s) => ({ clocks: { ...s.clocks, [key]: clock }, interrupted: { ...s.interrupted, [key]: undefined } }));
    persist(key, clock);
  },
  answer: (key, go) => {
    const saved = get().interrupted[key];
    if (saved) get().set(key, go && saved.endAt != null && saved.endAt > Date.now() ? saved : pauseClock(saved, Date.now()));
  },
}));
