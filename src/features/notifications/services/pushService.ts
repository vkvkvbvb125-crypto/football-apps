import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '../../../lib/supabase';
import { showToast } from '../../../components/Toast';
import { allNotified, notifyMessage, toNotifyResult, type NotifyResult } from '../utils/notifyResult';
import type { PushScreen } from '../utils/pushTarget';

// 앱이 켜져 있을 때 온 푸시도 배너·목록·소리로 보여 준다. 핸들러가 없으면 포그라운드 알림은 조용히 버려진다.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** 성공하면 true. 권한 거부·시뮬레이터·네트워크 오류는 false (로그인 흐름을 막지 않는다) */
export async function registerForPushNotifications(userId: string): Promise<boolean> {
  if (Platform.OS === 'web') return false; // 웹은 푸시 알림 미지원
  try {
    // Android 13+ 는 채널이 있어야 권한 요청 창이 뜨고, 높은 중요도여야 상단 배너로 보인다.
    // 서버(notify-team)는 channelId 'default' 로 보낸다.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: '팀 알림',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return false;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return false;

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.from('profiles').update({ push_token: tokenData.data }).eq('id', userId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.warn('[push] 등록 실패', err);
    return false;
  }
}

/** 푸시를 받거나(포그라운드) 눌렀을 때 콜백. 해제 함수를 돌려준다. */
export function subscribeToPushEvents(onEvent: () => void) {
  if (Platform.OS === 'web') return () => {};
  const received = Notifications.addNotificationReceivedListener(onEvent);
  const response = Notifications.addNotificationResponseReceivedListener(onEvent);
  // 앱이 꺼진 상태에서 알림을 눌러 켠 경우
  if (Notifications.getLastNotificationResponse()) onEvent();
  return () => {
    received.remove();
    response.remove();
  };
}

/** 결과는 notifyMessage 로 사실대로 알린다. 알림함에도 남기지 못했으면 던진다 */
export async function notifyTeam(
  teamId: string,
  title: string,
  body: string,
  excludeUserId?: string,
  /** 지정하면 팀 전체가 아니라 이 user_id들에게만 보낸다 (예: 미투표자 독촉) */
  userIds?: string[],
  /** 알림을 눌렀을 때 열 탭 */
  screen?: PushScreen
): Promise<NotifyResult> {
  const asked = userIds ? userIds.filter((id) => id !== excludeUserId).length : null;
  if (asked === 0) return { total: 0, pushed: 0 }; // 빈 목록을 보내면 서버가 팀 전체로 읽는다
  const { data, error } = await supabase.functions.invoke('notify-team', {
    body: { teamId, title, body, excludeUserId, userIds, screen },
  });
  if (!error) return toNotifyResult(data, asked);
  // 502 = 앱 알림함에는 남겼고 푸시만 실패
  const reply = error.context instanceof Response ? await error.context.json().catch(() => null) : null;
  if (typeof reply?.sentInApp === 'number') return toNotifyResult(reply, asked);
  throw error;
}

/** 저장에 딸려 가는 알림 — 기다리지 않고, 다 가지 못했을 때만 토스트로 알린다 (저장은 이미 성공) */
export function notifyTeamOrTell(...args: Parameters<typeof notifyTeam>) {
  notifyTeam(...args)
    .then((r) => allNotified(r) || showToast({ message: notifyMessage(r), duration: 4000 }))
    .catch(() => showToast({ message: '저장했지만 팀원에게 알림은 보내지 못했어요', duration: 4000 }));
}

/** 참석 취소·멤버 내보내기 뒤 호출. 그 팀의 미발송 승격을 서버 기록(waitlist_promotions)으로만 골라 한 번만 보낸다. */
export async function notifyPromotion(target: { matchId: string } | { teamId: string }) {
  const { error } = await supabase.functions.invoke('notify-promotion', { body: target });
  if (error) throw error;
}

/** 로그아웃 전에 호출 — 이 기기 토큰이 이전 계정에 남아 다음 사용자에게 이전 팀 알림이 가지 않게 */
export async function clearPushToken(userId: string) {
  if (Platform.OS === 'web') return;
  await supabase.from('profiles').update({ push_token: null }).eq('id', userId);
}
