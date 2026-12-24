import { create } from 'zustand';
import { useAuthStore } from '../../auth/stores/authStore';
import {
  fetchNotifications,
  markAllNotificationsRead,
  type NotificationRow,
} from '../services/notificationsService';

interface NotificationsState {
  notifications: NotificationRow[];
  loaded: boolean;
  loading: boolean;
  load: () => Promise<void>;
  markAllRead: () => Promise<void>;
}

// 이 기기에서 읽은 알림 — 읽음 저장보다 먼저 떠난 조회가 옛 상태로 돌아와도 벨의 점이 되살아나지 않게
const readHere = new Set<string>();

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  notifications: [],
  loaded: false,
  loading: false,
  load: async () => {
    const userId = useAuthStore.getState().session?.user.id;
    if (!userId) return;
    set({ loading: true });
    try {
      const rows = await fetchNotifications(userId);
      if (useAuthStore.getState().session?.user.id !== userId) return;
      set({ notifications: rows.map((n) => (readHere.has(n.id) ? { ...n, is_read: true } : n)), loaded: true });
    } catch {
      set({ loaded: true });
    } finally {
      set({ loading: false });
    }
  },
  markAllRead: async () => {
    const userId = useAuthStore.getState().session?.user.id;
    if (!userId) return;
    const { notifications } = get();
    if (notifications.every((n) => n.is_read)) return;
    const ids = notifications.filter((n) => !n.is_read).map((n) => n.id);
    ids.forEach((id) => readHere.add(id));
    set({ notifications: notifications.map((n) => ({ ...n, is_read: true })) });
    try {
      await markAllNotificationsRead(userId);
    } catch {
      ids.forEach((id) => readHere.delete(id));
      // 다음 로드 때 서버 상태로 다시 맞춰짐
    }
  },
}));
