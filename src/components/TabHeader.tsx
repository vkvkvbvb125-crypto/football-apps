// src/components/TabHeader.tsx — 리디자인 적용판
// 화면 제목 + 팀명 + 알림 벨(배지). 알림 목록 패널은 이 컴포넌트가 자체적으로 들고 있다
// (전용 알림함 화면이 생기기 전까지는 여기서 조회/표시/전체 읽음 처리까지 담당).
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from './Modal';
import { SkeletonCards } from './Skeleton';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { colors, font, shadow, size } from '../theme';
import { useTeamStore } from '../features/team/stores/teamStore';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { KickdayLogo } from '../kickday/KickdayLogo';
import { Icon } from '../kickday/Icon';
import { IconButton } from './IconButton';

interface TabHeaderProps {
  title: string;
  /** 작은 제목 + 팀명 한 줄 (화면 본문이 큰 제목을 가질 때) */
  compact?: boolean;
  /** 좌우 여백 — 본문 여백과 맞출 때 */
  inset?: number;
  /** 본문이 팀 이름을 큰 제목으로 이미 보여 줄 때(팀 탭) 머리의 팀 이름을 뺀다 */
  hideTeam?: boolean;
  /** 홈 머리(.framehead): 제목 대신 로고 */
  brand?: boolean;
  /** 로고 머리 오른쪽에 팀 이름을 보이고, 누르면 부른다 (시안 23·24) */
  onTeamPress?: () => void;
  /** 이 화면은 벨을 두지 않는다 (시안 27) */
  hideBell?: boolean;
  /** 벨 왼쪽에 놓는 화면 동작 버튼 */
  right?: ReactNode;
  /** 알림 목록을 화면에서도 열 수 있게 할 때 [열림, 바꾸기] */
  panel?: [boolean, (open: boolean) => void];
}

export function TabHeader({ title, compact, inset, hideTeam, brand, onTeamPress, hideBell, right, panel }: TabHeaderProps) {
  const teamName = useTeamStore((s) => s.activeTeam?.team.name);
  const notifications = useNotificationsStore((s) => s.notifications);
  const loading = useNotificationsStore((s) => s.loading);
  const load = useNotificationsStore((s) => s.load);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const own = useState(false);
  const [panelVisible, setPanelVisible] = panel ?? own;

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    load();
  }, []);

  // 벨이든 화면의 '전체 보기'든 열리는 순간 새로 불러오고 읽음으로 바꾼다
  useEffect(() => {
    if (!panelVisible) return;
    markAllRead();
    // 목록이 아직 없을 때 열었거나 새 알림이 더 왔으면, 보여 준 뒤 그것까지 읽음으로 (그 사이 닫았으면 안 본 것이다)
    let open = true;
    load().then(() => {
      if (open) markAllRead();
    });
    return () => {
      open = false;
    };
  }, [panelVisible]);

  return (
    <View style={[styles.wrap, brand && styles.wrapBrand, inset != null && { paddingHorizontal: inset }]}>
      {brand ? (
        <View style={styles.titleRow}>
          <KickdayLogo />
        </View>
      ) : (
        <View style={[styles.titleRow, compact && styles.titleRowCompact]}>
          <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
          {!!teamName && !hideTeam && <Text style={styles.team}>{teamName}</Text>}
        </View>
      )}

      {brand && onTeamPress && !!teamName && (
        <Pressable onPress={onTeamPress} style={styles.teamButton} accessibilityRole="button" accessibilityLabel={`${teamName} 팀 보기`}>
          <Text style={styles.teamButtonText} numberOfLines={1}>{teamName}</Text>
          <Icon name="chevron-down" size={16} color={colors.textBody} />
        </Pressable>
      )}
      {right}
      {!hideBell && <IconButton icon="bell" label={unreadCount > 0 ? `알림 ${unreadCount}개 안 읽음` : '알림'} onPress={() => setPanelVisible(true)}>
        {unreadCount > 0 && <View style={styles.dot} />}
      </IconButton>}

      <Modal visible={panelVisible} transparent animationType="fade" onRequestClose={() => setPanelVisible(false)}>
        <Pressable scaleOnPress={false} style={styles.overlay} onPress={() => setPanelVisible(false)}>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>알림</Text>
            <ScrollView contentContainerStyle={styles.panelList}>
              {loading && notifications.length === 0 ? (
                <SkeletonCards count={3} />
              ) : notifications.length === 0 ? (
                <Text style={styles.emptyText}>알림이 없어요</Text>
              ) : (
                notifications.map((n) => (
                  <View key={n.id} style={styles.item}>
                    <Text style={styles.itemTitle}>{n.title}</Text>
                    <Text style={styles.itemBody}>{n.body}</Text>
                    <Text style={styles.itemTime}>
                      {new Date(n.created_at).toLocaleString('ko-KR', {
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 72, paddingHorizontal: size.inset },
  wrapBrand: { minHeight: 68 }, // .framehead
  titleRow: { flex: 1, gap: 3, minWidth: 0 },
  titleRowCompact: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { color: colors.text, ...font.screenTitle },
  titleCompact: { fontSize: 17 },
  team: { color: colors.textMuted, fontSize: 13, fontWeight: '600', flexShrink: 1 },

  teamButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, maxWidth: 144 },
  teamButtonText: { flexShrink: 1, color: colors.textBody, fontSize: 12, lineHeight: 24, fontWeight: '600' },
  dot: { position: 'absolute', top: 7, right: 7, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green, borderWidth: 2, borderColor: colors.card },

  overlay: { flex: 1 },
  panel: {
    position: 'absolute',
    top: 56,
    right: 16,
    width: 300,
    maxHeight: 380,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    ...shadow.floating,
  },
  panelTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 10 },
  panelList: { gap: 12 },
  emptyText: { color: colors.textMuted, fontSize: 13, paddingVertical: 12, textAlign: 'center' },
  item: { borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12 },
  itemTitle: { color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  itemBody: { marginTop: 2, color: colors.textMuted, fontSize: 12 },
  itemTime: { marginTop: 4, color: colors.textFaint, fontSize: 11 },
});
