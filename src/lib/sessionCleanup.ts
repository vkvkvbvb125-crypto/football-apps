// 로그인한 사람이 바뀌는 순간(로그아웃·계정 삭제·만료·다른 계정으로 바로 전환) 이전 사용자의 자료를 비운다.
// 화면이 다시 그려지기 전에 store 구독에서 바로 지운다 — effect 로 지우면 이전 사람의 화면이 한 번 그려진다.
// 일정·예약·기록·경기 당일은 activeTeam 이 비면 스스로 비운다. 점검: node scripts/check-auth.mjs
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useAnnouncementsStore } from '../features/announcements/stores/announcementsStore';
import { useAssignmentStore } from '../features/assignment/stores/assignmentStore';
import { useOpenMatchStore } from '../features/discover/openMatchStore';
import { usePollsStore } from '../features/polls/stores/pollsStore';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { useAuthStore } from '../features/auth/stores/authStore';
import { useTeamStore } from '../features/team/stores/teamStore';
import { clearInvite } from '../features/team/stores/pendingInviteStore';
import { rememberVisit } from '../features/booking/bookingVisit';
import { forgetTours } from '../features/tour/tourStore';
import { clearSchedule } from './savedSchedule';
import { commitDeletes, undoDeletes } from './deferredDelete';
import { clearPushToken } from '../features/notifications/services/pushService';

const resetStore = <T,>(store: { setState: (s: T, replace: true) => void; getInitialState: () => T }) =>
  store.setState(store.getInitialState(), true);

/** 이 계정이 기기에 남긴 것 — 마지막으로 연 팀, 열어 본 예약, 홈 안내, 일정. 올리지 못한 경기 기록은 잃지 않게 그 계정 이름으로 둔다 */
export function clearTraces() {
  useTeamStore.getState().reset();
  rememberVisit(null);
  void forgetTours();
  void clearSchedule();
}

function clearSessionData() {
  clearTraces();
  clearInvite();
  undoDeletes(); // 이 계정으로 지우기로 한 것을 다음 계정으로 보내지 않는다
  resetStore(useAnnouncementsStore);
  resetStore(useAssignmentStore);
  resetStore(usePollsStore);
  resetStore(useOpenMatchStore);
  resetStore(useSettlementStore);
  resetStore(useNotificationsStore);
  if (Platform.OS !== 'web') {
    Notifications.dismissAllNotificationsAsync().catch(() => {});
    Notifications.setBadgeCountAsync(0).catch(() => {});
  }
}

let owner = useAuthStore.getState().session?.user.id;
useAuthStore.subscribe((s) => {
  if (s.unreachable && !s.session) return; // 연결이 끊겨 확인하지 못한 것이지 나간 것이 아니다
  const id = s.session?.user.id;
  if (id === owner) return;
  const was = owner;
  owner = id;
  if (was) clearSessionData();
});

/** 로그아웃 버튼용: 이 기기 푸시 토큰을 계정에서 떼고 로그아웃 (토큰 정리는 실패해도 로그아웃은 진행) */
export async function signOutWithCleanup() {
  const userId = useAuthStore.getState().session?.user.id;
  if (userId) {
    // 지우기로 한 것도 로그인이 살아 있을 때 마저 보낸다
    await Promise.race([Promise.all([clearPushToken(userId).catch(() => {}), commitDeletes()]), new Promise((r) => setTimeout(r, 3000))]);
  }
  await useAuthStore.getState().signOut();
}
