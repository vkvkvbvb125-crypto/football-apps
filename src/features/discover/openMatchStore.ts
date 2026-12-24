// 공개 경기 목록 — 찾기 화면과 상세가 같은 자료를 본다. 로그인한 사람이 바뀌면 sessionCleanup 이 비운다.
import { create } from 'zustand';
import { useAuthStore } from '../auth/stores/authStore';
import { useTeamStore } from '../team/stores/teamStore';
import { openMatches, type OpenMatch } from './openMatchService';

interface OpenMatchState {
  /** null = 아직 받지 못함 */
  list: OpenMatch[] | null;
  failed: boolean;
  load: () => Promise<void>;
  /** 하트는 먼저 바꾸고 저장이 실패하면 되돌린다. 저장됐으면 true */
  like: (id: string, on: boolean) => Promise<boolean>;
  /** 참석을 취소했거나 서버가 권한이 없다고 했다 — 새 목록을 기다리지 않고 바로 상관없는 사람으로 */
  drop: (id: string) => void;
}

const me = () => useAuthStore.getState().session?.user.id;
let seq = 0;
/** 서버가 준 '주최 팀장'은 묻던 때의 것이다. 지금 내 팀 목록에서 그 팀의 팀장이 아니면 지운다 */
const honest = (m: OpenMatch): OpenMatch =>
  m.mine !== 'host' || useTeamStore.getState().memberships.some((x) => x.team.id === m.hostTeamId && x.role === 'admin') ? m : { ...m, mine: 'none', hostTeamId: null };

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
        if (current()) set({ list: list.map(honest), failed: false });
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
    drop: (id) => patch(id, { mine: 'none', waitPosition: 0 }),
  };
});

// 팀장이 아니게 되거나 팀에서 나간 순간 받아 둔 목록에서도 관리 권한을 뺀다
useTeamStore.subscribe((s, prev) => {
  if (s.memberships !== prev.memberships) useOpenMatchStore.setState((o) => (o.list?.some((m) => honest(m) !== m) ? { list: o.list.map(honest) } : o));
});
