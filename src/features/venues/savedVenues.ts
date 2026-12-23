// 풋살장 찾기 — 내가 저장한 구장(북마크). 개인 목록이라 기기에만 둔다(AsyncStorage).
// favorite_venues 는 팀 총무만 쓰는 팀 공용 목록이라 여기 쓰지 않는다.
import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'kickday:saved_venues';

interface SavedVenuesState {
  ids: string[];
  load: () => Promise<void>;
  toggle: (id: string) => void;
}

export const useSavedVenues = create<SavedVenuesState>((set, get) => ({
  ids: [],
  async load() {
    try {
      const v = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
      if (Array.isArray(v)) set({ ids: v.filter((x): x is string => typeof x === 'string') });
    } catch {
      // 깨진 값이면 빈 목록으로 시작
    }
  },
  toggle(id) {
    const ids = get().ids.includes(id) ? get().ids.filter((x) => x !== id) : [...get().ids, id];
    set({ ids });
    AsyncStorage.setItem(KEY, JSON.stringify(ids)).catch(() => {});
  },
}));
