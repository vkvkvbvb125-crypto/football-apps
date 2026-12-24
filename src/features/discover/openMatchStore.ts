// 공개 경기 목록 — 찾기 화면과 상세가 같은 자료를 본다. 로그인한 사람이 바뀌면 sessionCleanup 이 비운다.
import { create } from 'zustand';
import { useAuthStore } from '../auth/stores/authStore';
import { openMatches, type OpenMatch } from './openMatchService';

interface OpenMatchState {
  /** null = 아직 받지 못함 */
  list: OpenMatch[] | null;
  failed: boolean;
  load: () => Promise<void>;
  /** 하트는 먼저 바꾸고 저장이 실패하면 되돌린다. 저장됐으면 true */
  like: (id: string, on: boolean) => Promise<boolean>;
}

const me = () => useAuthStore.getState().session?.user.id;
let seq = 0;

export const useOpenMatchStore = create<OpenMatchState>((set, get) => {
  const patch = (id: string, change: Partial<OpenMatch>) => set((s) => ({ list: s.list && s.list.map((m) => (m.id === id ? { ...m, ...change } : m)) }));
  return {
    list: null,
    failed: false,
    load: async () => {
      if (!openMatches.ready) return;
      const mine = ++seq;
      const user = me();
      const current = () => mine === seq && user === me(); // 뒤에 부른 것이 이기고, 계정이 바뀌면 버린다
      try {
        const list = await openMatches.list();
        if (current()) set({ list, failed: false });
      } catch {
        if (current()) set({ failed: true });
      }
    },
    like: async (id, on) => {
      const user = me();
      patch(id, { liked: on });
      try {
        await openMatches.like(id, on);
        return true;
      } catch {
        if (user === me() && get().list?.some((m) => m.id === id && m.liked === on)) patch(id, { liked: !on });
        return false;
      }
    },
  };
});
