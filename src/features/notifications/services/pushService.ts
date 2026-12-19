import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '../../../lib/supabase';
import type { PushScreen } from '../utils/pushTarget';

export async function registerForPushNotifications(userId: string) {
  if (Platform.OS === 'web') return; // 웹은 푸시 알림 미지원

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return;

  const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });

  await supabase.from('profiles').update({ push_token: tokenData.data }).eq('id', userId);
}

export async function notifyTeam(
  teamId: string,
  title: string,
  body: string,
  excludeUserId?: string,
  /** 지정하면 팀 전체가 아니라 이 user_id들에게만 보낸다 (예: 미투표자 독촉) */
  userIds?: string[],
  /** 알림을 눌렀을 때 열 탭 */
  screen?: PushScreen
) {
  const { error } = await supabase.functions.invoke('notify-team', {
    body: { teamId, title, body, excludeUserId, userIds, screen },
  });
  if (error) throw error;
}

/** 참석 취소로 정원 안에 들어온 대기자에게 알림. 서버가 "지금 정원 안인지"를 다시 확인한다. */
export async function notifyPromotion(matchId: string, teamMemberIds: string[]) {
  if (teamMemberIds.length === 0) return;
  const { error } = await supabase.functions.invoke('notify-promotion', {
    body: { matchId, teamMemberIds },
  });
  if (error) throw error;
}

/** 로그아웃 전에 호출 — 이 기기 토큰이 이전 계정에 남아 다음 사용자에게 이전 팀 알림이 가지 않게 */
export async function clearPushToken(userId: string) {
  if (Platform.OS === 'web') return;
  await supabase.from('profiles').update({ push_token: null }).eq('id', userId);
}
