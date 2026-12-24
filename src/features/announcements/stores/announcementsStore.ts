import { create } from 'zustand';
import { isActiveTeam, onTeamSwitch, useTeamStore } from '../../team/stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { notifyTeamOrTell } from '../../notifications/services/pushService';
import {
  createAnnouncement as createAnnouncementRequest,
  deleteAnnouncement as deleteAnnouncementRequest,
  fetchAnnouncements,
  updateAnnouncement as updateAnnouncementRequest,
  type AnnouncementRow,
  type UpdateAnnouncementInput,
} from '../services/announcementsService';

interface AnnouncementsState {
  announcements: AnnouncementRow[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  loadAnnouncements: () => Promise<void>;
  createAnnouncement: (input: { title: string; body: string; isPinned: boolean }) => Promise<void>;
  updateAnnouncement: (id: string, input: UpdateAnnouncementInput) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
}

export const useAnnouncementsStore = create<AnnouncementsState>((set, get) => ({
  announcements: [],
  loaded: false,
  loading: false,
  error: null,
  loadAnnouncements: async () => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    set({ loading: true, error: null });
    try {
      const announcements = await fetchAnnouncements(activeTeam.team.id);
      if (isActiveTeam(activeTeam.team.id)) set({ announcements, loaded: true });
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: err instanceof Error ? err.message : '공지사항을 불러오지 못했습니다.', loaded: true });
    } finally {
      if (isActiveTeam(activeTeam.team.id)) set({ loading: false });
    }
  },
  createAnnouncement: async (input) => {
    const activeTeam = useTeamStore.getState().activeTeam;
    if (!activeTeam) return;
    set({ loading: true, error: null });
    try {
      await createAnnouncementRequest({ ...input, teamId: activeTeam.team.id, authorId: activeTeam.membershipId });
      if (isActiveTeam(activeTeam.team.id)) await get().loadAnnouncements();

      const myUserId = useAuthStore.getState().session?.user.id;
      notifyTeamOrTell(activeTeam.team.id, `${activeTeam.team.name} 공지사항`, input.title, myUserId, undefined, 'Team');
    } catch (err) {
      if (isActiveTeam(activeTeam.team.id)) set({ error: err instanceof Error ? err.message : '공지사항 작성에 실패했습니다.', loading: false });
    }
  },
  updateAnnouncement: async (id, input) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    set({ loading: true, error: null });
    try {
      await updateAnnouncementRequest(id, input);
      if (isActiveTeam(teamId)) await get().loadAnnouncements();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '공지사항 수정에 실패했습니다.', loading: false });
    }
  },
  deleteAnnouncement: async (id) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    set({ loading: true, error: null });
    try {
      await deleteAnnouncementRequest(id);
      if (isActiveTeam(teamId)) await get().loadAnnouncements();
    } catch (err) {
      if (isActiveTeam(teamId)) set({ error: err instanceof Error ? err.message : '공지사항 삭제에 실패했습니다.', loading: false });
    }
  },
}));

// 이전 팀 자료가 새 팀 화면에 남지 않게
onTeamSwitch(() => useAnnouncementsStore.setState({ announcements: [], loaded: false, loading: false, error: null }));
