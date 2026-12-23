// 알림·위치 권한 상태 읽기/요청 — 권한 요청 화면(첫 실행)과 설정 화면이 같이 쓴다.
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { ensureNotificationPermission } from '../notifications/services/pushService';

export type PermState = 'granted' | 'denied' | 'undetermined' | 'unsupported';
export interface PermStates {
  notifications: PermState;
  location: PermState;
}

const asState = (status: string): PermState =>
  status === 'granted' || status === 'denied' ? status : 'undetermined';

export async function readPermissions(): Promise<PermStates> {
  const [notifications, location] = await Promise.all([
    Platform.OS === 'web'
      ? ('unsupported' as const)
      : Notifications.getPermissionsAsync().then((p) => asState(p.status), () => 'unsupported' as const),
    Location.getForegroundPermissionsAsync().then((p) => asState(p.status), () => 'unsupported' as const),
  ]);
  return { notifications, location };
}

export async function askNotifications(): Promise<PermState> {
  try {
    const s = await ensureNotificationPermission();
    return s === 'unsupported' ? s : asState(s);
  } catch {
    return 'unsupported';
  }
}

export async function askLocation(): Promise<PermState> {
  try {
    return asState((await Location.requestForegroundPermissionsAsync()).status);
  } catch {
    return 'unsupported';
  }
}

export const permLabel: Record<PermState, string> = {
  granted: '허용됨',
  denied: '꺼짐',
  undetermined: '아직 안 정함',
  unsupported: '이 기기에서 지원 안 함',
};
