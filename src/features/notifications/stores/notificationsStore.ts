import { create } from 'zustand';
import { useAuthStore } from '../../auth/stores/authStore';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRow,
} from '../services/notificationsService';

interface NotificationsState {
  notifications: NotificationRow[];
  loaded: boolean;
  loading: boolean;
  /** 마지막으로 불러오기가 실패했다. 이미 보던 목록은 그대로 둔다 */
  failed: boolean;
  load: () => Promise<void>;
  /** 눌러 본 알림 하나를 읽음으로. 실패하면 점이 돌아온다 */
  markRead: (id: string) => Promise<void>;
  /** 실패하면 되돌리고 던진다 */
  markAllRead: () => Promise<void>;
}

// 이 기기에서 읽은 알림 — 읽음 저장보다 먼저 떠난 조회가 옛 상태로 돌아와도 벨의 점이 되살아나지 않게
const readHere = new Set<string>();
function setRead(ids: string[], on: boolean) {
  ids.forEach((id) => (on ? readHere.add(id) : readHere.delete(id)));
  useNotificationsStore.setState((s) => ({ notifications: s.notifications.map((n) => (ids.includes(n.id) ? { ...n, is_read: on } : n)) }));
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  notifications: [],
  loaded: false,
  loading: false,
  failed: false,
  load: async () => {
    const userId = useAuthStore.getState().session?.user.id;
    if (!userId) return;
    set({ loading: true });
    try {
      const rows = await fetchNotifications(userId);
      if (useAuthStore.getState().session?.user.id !== userId) return;
      set({ notifications: rows.map((n) => (readHere.has(n.id) ? { ...n, is_read: true } : n)), loaded: true, failed: false });
    } catch {
      if (useAuthStore.getState().session?.user.id === userId) set({ loaded: true, failed: true });
    } finally {
      if (useAuthStore.getState().session?.user.id === userId) set({ loading: false });
    }
  },
  markRead: async (id) => {
    if (!get().notifications.some((n) => n.id === id && !n.is_read)) return;
    setRead([id], true);
    try {
      await markNotificationRead(id);
    } catch {
      setRead([id], false);
    }
  },
  markAllRead: async () => {
    const userId = useAuthStore.getState().session?.user.id;
    if (!userId) return;
    const { notifications } = get();
    if (notifications.every((n) => n.is_read)) return;
    const ids = notifications.filter((n) => !n.is_read).map((n) => n.id);
    setRead(ids, true);
    try {
      await markAllNotificationsRead(userId);
    } catch (err) {
      setRead(ids, false);
      throw err;
    }
  },
}));
