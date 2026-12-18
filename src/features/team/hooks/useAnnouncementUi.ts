// src/features/team/hooks/useAnnouncementUi.ts — 팀 탭 공지 모달(작성/목록/상세) 열림 상태
import { useState } from 'react';
import type { AnnouncementRow } from '../../announcements/services/announcementsService';

export function useAnnouncementUi() {
  const [formVisible, setFormVisible] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<AnnouncementRow | null>(null);
  const [listVisible, setListVisible] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementRow | null>(null);
  return {
    formVisible,
    setFormVisible,
    editingAnnouncement,
    setEditingAnnouncement,
    listVisible,
    setListVisible,
    selectedAnnouncement,
    setSelectedAnnouncement,
  };
}
