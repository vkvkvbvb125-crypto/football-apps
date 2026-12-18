import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '../../../lib/supabase';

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

export async function notifyTeam(
  teamId: string,
  title: string,
  body: string,
  excludeUserId?: string,
  /** 지정하면 팀 전체가 아니라 이 user_id들에게만 보낸다 (예: 미투표자 독촉) */
  userIds?: string[]
) {
  const { error } = await supabase.functions.invoke('notify-team', {
    body: { teamId, title, body, excludeUserId, userIds },
  });
  if (error) throw error;
}
