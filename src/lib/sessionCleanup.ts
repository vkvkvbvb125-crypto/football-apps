// 로그아웃(또는 계정 삭제)으로 세션이 사라졌을 때 이전 사용자·팀 데이터 정리.
// 팀 목록(teamStore)은 RootNavigator 가 reset 하고, 일정·예약은 activeTeam 이 비면 스스로 비운다.
// 여기서는 그 외 팀 데이터 store 와 기기에 남은 알림을 지운다.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useAnnouncementsStore } from '../features/announcements/stores/announcementsStore';
import { useAssignmentStore } from '../features/assignment/stores/assignmentStore';
import { usePollsStore } from '../features/polls/stores/pollsStore';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { useAuthStore } from '../features/auth/stores/authStore';
import { clearSchedule } from './savedSchedule';
import { clearPushToken } from '../features/notifications/services/pushService';

const resetStore = <T,>(store: { setState: (s: T, replace: true) => void; getInitialState: () => T }) =>
  store.setState(store.getInitialState(), true);

export function clearSessionData() {
  resetStore(useAnnouncementsStore);
  resetStore(useAssignmentStore);
  resetStore(usePollsStore);
  resetStore(useSettlementStore);
  resetStore(useNotificationsStore);
  void clearSchedule();
  if (Platform.OS !== 'web') {
    Notifications.dismissAllNotificationsAsync().catch(() => {});
    Notifications.setBadgeCountAsync(0).catch(() => {});
  }
}

/** 로그아웃 버튼용: 이 기기 푸시 토큰을 계정에서 떼고 로그아웃 (토큰 정리는 실패해도 로그아웃은 진행) */
export async function signOutWithCleanup() {
  const userId = useAuthStore.getState().session?.user.id;
  if (userId) {
    await Promise.race([clearPushToken(userId).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  }
  await useAuthStore.getState().signOut();
}
