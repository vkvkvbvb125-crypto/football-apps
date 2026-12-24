// src/components/TabHeader.tsx — 리디자인 적용판
// 화면 제목 + 팀명 + 알림 벨(안 읽은 알림 점). 목록은 알림 화면(68)이 보여 준다.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NoticeSheet } from '../features/notifications/NoticeSheet';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { colors, font, size } from '../theme';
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
  /** 탭 첫 화면에서 한 단계 들어온 화면(45·53)의 뒤로 가기 */
  onBack?: () => void;
  /** 벨 왼쪽에 놓는 화면 동작 버튼 */
  right?: ReactNode;
}

export function TabHeader({ title, compact, inset, hideTeam, brand, onTeamPress, hideBell, onBack, right }: TabHeaderProps) {
  const teamName = useTeamStore((s) => s.activeTeam?.team.name);
  const navigation = useNavigation<any>();
  const load = useNotificationsStore((s) => s.load);
  const count = useNotificationsStore((s) => s.notifications.length);
  const unreadCount = useNotificationsStore((s) => s.notifications.filter((n) => !n.is_read).length);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    load();
  }, []);

  // 볼 알림이 있으면 알림 화면(68), 없으면 보던 화면 위에서 없음(69)·오류(70)를 알린다
  const openBell = () => {
    if (count > 0) return navigation.navigate('Notifications');
    void load();
    setSheet(true);
  };

  return (
    <View style={[styles.wrap, brand && styles.wrapBrand, inset != null && { paddingHorizontal: inset }]}>
      {onBack && <IconButton icon="chevron-left" label="뒤로 가기" onPress={onBack} />}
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
      {!hideBell && <IconButton icon="bell" label={unreadCount > 0 ? `알림 ${unreadCount}개 안 읽음` : '알림'} onPress={openBell}>
        {unreadCount > 0 && <View style={styles.dot} />}
      </IconButton>}

      {!hideBell && <NoticeSheet visible={sheet} onClose={() => setSheet(false)} />}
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

});
