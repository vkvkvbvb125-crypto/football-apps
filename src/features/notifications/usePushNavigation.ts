// 푸시 알림을 누르면 data.screen 탭으로 이동 (앱이 꺼져 있다가 알림으로 열린 경우 포함)
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import { pushTarget } from './utils/pushTarget';

export function usePushNavigation(
  navRef: NavigationContainerRefWithCurrent<any>,
  navReady: boolean,
  activeTeamId: string | null | undefined
) {
  const [pending, setPending] = useState<unknown>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const take = (r: Notifications.NotificationResponse | null) => {
      if (r && r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) setPending(r.notification.request.content.data ?? {});
    };
    take(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(take);
    return () => sub.remove();
  }, []);

  // 로그인·팀 로딩이 끝나 Main 화면이 생긴 뒤에 이동한다
  useEffect(() => {
    if (!pending || !navReady || !activeTeamId) return;
    const screen = pushTarget(pending, activeTeamId);
    setPending(null);
    Notifications.clearLastNotificationResponse(); // 다시 열 때 같은 알림으로 또 이동하지 않게
    // pop: 상세 같은 화면이 위에 떠 있으면 닫고 돌아간다 (안 그러면 Main 이 하나 더 쌓인다)
    if (screen) navRef.navigate('Main', { screen }, { pop: true });
  }, [pending, navReady, activeTeamId]);
}
