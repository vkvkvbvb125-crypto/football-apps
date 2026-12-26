// 알림 (시안 68). 누르면 그 알림만 읽음이 되고 관련 화면으로 간다. 앱의 알림은 서버가 최근 30개까지 준다.
import { useEffect } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LoadingState } from '../../components/EmptyState';
import { ErrorRetry } from '../../components/ErrorRetry';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StackHeader } from '../../components/StackHeader';
import { showToast } from '../../components/Toast';
import { Text } from '../../components/nativeText';
import { errorText, useLock } from '../../lib/useLock';
import { useRefresh } from '../../lib/useRefresh';
import { colors, font, size } from '../../theme';
import { useTeamStore } from '../team/stores/teamStore';
import { NoNotices } from './NoticeSheet';
import type { NotificationRow } from './services/notificationsService';
import { useNotificationsStore } from './stores/notificationsStore';
import { describeNotice, groupNotices, noticeTime, type NoticeScreen } from './utils/notice';

export function NotificationsScreen({ navigation }: any) {
  const { notifications, loaded, failed, load, markRead, markAllRead } = useNotificationsStore();
  const team = useTeamStore((s) => s.activeTeam?.team);
  const lock = useLock();
  const { refreshing, onRefresh } = useRefresh(load);

  useEffect(() => {
    load();
  }, []);

  const unread = notifications.some((n) => !n.is_read);
  const settings = () => navigation.navigate('AppSettings');
  const readAll = () =>
    lock.run('all', async () => {
      await markAllRead().catch((e) => showToast({ message: errorText(e, '읽음으로 바꾸지 못했어요. 다시 눌러 주세요') }));
    });
  const open = (n: NotificationRow, screen: NoticeScreen | null) => {
    void markRead(n.id);
    if (screen === 'Announcements') navigation.navigate(screen);
    else if (screen) navigation.popTo('Main', { screen });
  };

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader
        title="알림"
        onBack={navigation.goBack}
        right={unread && (
          <Pressable onPress={readAll} disabled={lock.busy('all')} accessibilityRole="button" style={styles.readAll}>
            <Text style={styles.readAllText}>모두 읽음</Text>
          </Pressable>
        )}
      />
      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}
      >
        {notifications.length === 0 ? (
          <View style={[styles.none, loaded && styles.center]}>{loaded ? <NoNotices failed={failed} onRetry={onRefresh} onSettings={settings} /> : <LoadingState />}</View>
        ) : (
          <>
            {failed && <ErrorRetry message="새 알림을 불러오지 못했어요" onRetry={onRefresh} />}
            {groupNotices(notifications).map((g) => (
              <View key={g.title}>
                <SectionTitle title={g.title} />
                <ListGroup>
                  {g.items.map((n) => {
                    const { icon, title, screen } = describeNotice(n, team);
                    return (
                      <ListRow
                        key={n.id}
                        icon={icon}
                        title={title}
                        sub={`${n.body} · ${noticeTime(n.created_at)}`}
                        right={!n.is_read && <View style={styles.dot} accessible accessibilityLabel="안 읽음" />}
                        onPress={screen || !n.is_read ? () => open(n, screen) : undefined}
                      />
                    );
                  })}
                </ListGroup>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      {notifications.length > 0 && (
        <View style={styles.foot}><PrimaryButton quiet icon="settings" label="알림 설정" onPress={settings} /></View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  none: { flex: 1, marginHorizontal: -16, paddingTop: 8 },
  center: { justifyContent: 'center', paddingBottom: 72 },
  readAll: { minHeight: size.touch, minWidth: size.touch, justifyContent: 'center', alignItems: 'flex-end' },
  readAllText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.green },
  foot: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
});
