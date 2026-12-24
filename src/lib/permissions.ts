// 알림·위치 권한의 실제 상태를 읽고, 바꿀 수 있는 길로 보낸다 (시안 66).
// 앱은 이미 허용한 권한을 끌 수 없다 — 그럴 때와 다시 물을 수 없을 때는 기기 설정을 연다.
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';

export type PermissionState = 'on' | 'off' | 'unsupported' | 'unknown';
type Answer = { granted: boolean; canAskAgain: boolean };

const notice = (p: Notifications.NotificationPermissionsStatus): Answer => ({
  granted: p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL, // 조용히 받기도 받는 것이다
  canAskAgain: p.canAskAgain,
});
/** Android 푸시 채널. 높은 중요도여야 상단 배너로 보인다. 서버(notify-team)는 channelId 'default' 로 보낸다 */
export const pushChannel = async () => {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: '팀 알림', importance: Notifications.AndroidImportance.HIGH });
};

/** 기기 호출만 모은 곳 — 점검과 미리보기가 바꿔 끼운다 */
export const device = {
  notifications: {
    supported: Platform.OS !== 'web',
    get: async () => notice(await Notifications.getPermissionsAsync()),
    ask: async () => {
      await pushChannel(); // Android 13+ 는 채널이 있어야 권한 창이 뜬다
      return notice(await Notifications.requestPermissionsAsync());
    },
  },
  location: {
    supported: true,
    get: (): Promise<Answer> => Location.getForegroundPermissionsAsync(),
    ask: (): Promise<Answer> => Location.requestForegroundPermissionsAsync(),
  },
  openSettings: () => Linking.openSettings(),
};
export type PermissionKind = 'notifications' | 'location';

export async function readPermission(kind: PermissionKind): Promise<PermissionState> {
  if (!device[kind].supported) return 'unsupported';
  try {
    return (await device[kind].get()).granted ? 'on' : 'off';
  } catch {
    return 'unknown';
  }
}

// 물어봤는데도 꺼져 있으면 다음부터는 설정으로 — 안드로이드는 창을 띄우지 않고 바로 거절하면서 '다시 물을 수 있다'고 답하기도 한다
const asked = new Set<PermissionKind>();
/** 아직 허용하지 않았고, 물으면 기기 권한 창이 뜬다 */
export async function canAsk(kind: PermissionKind): Promise<boolean> {
  if (!device[kind].supported) return false;
  const now = await device[kind].get().catch(() => null);
  return !!now && !now.granted && now.canAskAgain;
}
/** 권한 안내(시안 9): 물을 수 있을 때만 묻는다. 기기 설정은 열지 않는다 */
export async function askPermission(kind: PermissionKind): Promise<PermissionState> {
  if (!(await canAsk(kind))) return readPermission(kind);
  asked.add(kind);
  return (await device[kind].ask()).granted ? 'on' : 'off';
}
/** 줄을 눌렀을 때: 아직 물을 수 있으면 묻고, 아니면 기기 설정을 연다. 켜졌으면 'on' */
export async function changePermission(kind: PermissionKind): Promise<PermissionState> {
  const now = await device[kind].get();
  if (!now.granted && now.canAskAgain && !asked.has(kind)) {
    asked.add(kind);
    return (await device[kind].ask()).granted ? 'on' : 'off';
  }
  await device.openSettings();
  return now.granted ? 'on' : 'off';
}
