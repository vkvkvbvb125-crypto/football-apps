// src/components/TabHeader.tsx — 리디자인 적용판
// 화면 제목 + 팀명 + 알림 벨(배지). 알림 목록 패널은 이 컴포넌트가 자체적으로 들고 있다
// (전용 알림함 화면이 생기기 전까지는 여기서 조회/표시/전체 읽음 처리까지 담당).
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from './Modal';
import { SkeletonCards } from './Skeleton';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { colors, shadow } from '../theme';
import { useTeamStore } from '../features/team/stores/teamStore';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { KickdayLogo } from '../kickday/KickdayLogo';
import { Icon } from '../kickday/Icon';
import { color as kd, layout as kdLayout } from '../kickday/tokens';

interface TabHeaderProps {
  title: string;
  /** 작은 제목 + 팀명 한 줄 (화면 본문이 큰 제목을 가질 때) */
  compact?: boolean;
  /** 좌우 여백 — 본문 여백과 맞출 때 */
  inset?: number;
  /** 본문이 팀 이름을 큰 제목으로 이미 보여 줄 때(팀 탭) 머리의 팀 이름을 뺀다 */
  hideTeam?: boolean;
  /** Kickday-Kit 홈 머리(.framehead): 제목 대신 로고, 벨은 원 + 안 읽음 점 */
  brand?: boolean;
}

export function TabHeader({ title, compact, inset, hideTeam, brand }: TabHeaderProps) {
  const teamName = useTeamStore((s) => s.activeTeam?.team.name);
  const notifications = useNotificationsStore((s) => s.notifications);
  const loading = useNotificationsStore((s) => s.loading);
  const load = useNotificationsStore((s) => s.load);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const [panelVisible, setPanelVisible] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    load();
  }, []);

  const handleOpenBell = () => {
    load();
    setPanelVisible(true);
    markAllRead();
  };

  return (
    <View style={[styles.wrap, brand && styles.brandWrap, inset != null && { paddingHorizontal: inset }]}>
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

      <Pressable onPress={handleOpenBell} style={brand ? styles.brandBell : styles.bell} accessibilityRole="button" accessibilityLabel={unreadCount > 0 ? `알림 ${unreadCount}개 안 읽음` : "알림"}>
        {brand ? <Icon name="bell" size={22} color={kd.text} /> : <Ionicons name="notifications-outline" size={20} color={colors.textStrong} />}
        {brand && unreadCount > 0 && <View style={styles.dot} />}
        {!brand && unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        )}
      </Pressable>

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
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  titleRow: { flex: 1, gap: 3, minWidth: 0 },
  titleRowCompact: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { color: colors.text, fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.8 },
  titleCompact: { fontSize: 17 },
  team: { color: colors.textMuted, fontSize: 13, fontWeight: '600', flexShrink: 1 },

  bell: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.fillMuted, borderWidth: 1, borderColor: colors.borderSoft, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 3,
    borderRadius: 10,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.bgRoot,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: colors.bgRoot, fontSize: 11, fontWeight: '800' },
  // .framehead 높이 68 · 좌우 18, .ico 42 원 + .dot 6 (테두리 2)
  brandWrap: { minHeight: 68, paddingTop: 0, paddingBottom: 0, paddingHorizontal: kdLayout.inset },
  brandBell: { width: 42, height: 42, borderRadius: 21, backgroundColor: kd.card, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 7, right: 7, width: 10, height: 10, borderRadius: 5, backgroundColor: kd.accent, borderWidth: 2, borderColor: kd.card },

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
