// 벨을 눌렀는데 보여 줄 알림이 없을 때 — 없음(시안 69)·불러오지 못함(시안 70). 불러온 뒤 알림이 있으면 알림 화면으로 넘긴다.
import { useEffect } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { EmptyState, LoadingState } from '../../components/EmptyState';
import { Sheet } from '../../components/Sheet';
import { useNotificationsStore } from './stores/notificationsStore';

/** 알림 화면(68)과 시트가 같이 쓰는 빈 상태·오류 */
export function NoNotices({ failed, onRetry, onSettings }: { failed: boolean; onRetry: () => void; onSettings: () => void }) {
  return failed ? (
    <EmptyState icon="cloud-off" title="알림을 불러오지 못했어요" subtitle="인터넷 연결을 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={onRetry} />
  ) : (
    <EmptyState icon="bell-off" title="새로운 알림이 없어요" subtitle="경기와 팀 소식이 생기면 이곳에 알려드려요." actionLabel="알림 설정" onAction={onSettings} />
  );
}

export function NoticeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const navigation = useNavigation<any>();
  const count = useNotificationsStore((s) => s.notifications.length);
  const loading = useNotificationsStore((s) => s.loading);
  const loaded = useNotificationsStore((s) => s.loaded);
  const failed = useNotificationsStore((s) => s.failed);
  const load = useNotificationsStore((s) => s.load);

  useEffect(() => {
    if (!visible || count === 0) return;
    onClose();
    navigation.navigate('Notifications');
  }, [visible, count]);

  return (
    <Sheet visible={visible} onClose={onClose} title="알림">
      <View style={{ marginHorizontal: -16 }}>
        {loading || !loaded ? <LoadingState /> : <NoNotices failed={failed} onRetry={load} onSettings={() => { onClose(); navigation.navigate('AppSettings'); }} />}
      </View>
    </Sheet>
  );
}
