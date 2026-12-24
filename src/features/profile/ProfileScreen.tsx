// 내 정보 탭 (시안 87) — 숫자는 모두 지난 경기 기록에서 계산한다(records.ts). 자료가 없는 매칭 팀·관심 경기는 두지 않는다.
// '내 레벨' 줄은 레벨 서버(docs/server-approval/12)가 있을 때만 나온다.
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar } from '../../components/Avatar';
import { ErrorRetry } from '../../components/ErrorRetry';
import { IconButton } from '../../components/IconButton';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { Pressable } from '../../components/Pressable';
import { ScreenGradient } from '../../components/ScreenGradient';
import { Pulse, Skeleton } from '../../components/Skeleton';
import { StackHeader } from '../../components/StackHeader';
import { Text } from '../../components/nativeText';
import { useRefresh } from '../../lib/useRefresh';
import { Icon, type IconName } from '../../kickday/Icon';
import { colors, font, raised, size } from '../../theme';
import { TabBarSpace } from '../../navigation/TabBarSpace';
import { MySkillSheet } from '../skill/MySkillSheet';
import { LEVELS } from '../skill/skillLevel';
import { fetchMySkill, type MySkill } from '../team/services/teamService';
import { isActiveTeam, useTeamStore } from '../team/stores/teamStore';
import { useRecordsStore } from './recordsStore';

export function ProfileScreen({ navigation }: any) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const teams = useTeamStore((s) => s.memberships.length);
  const me = useTeamStore((s) => s.members.find((m) => m.id === s.activeTeam?.membershipId));
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const { data, failed, load } = useRecordsStore();
  const teamId = activeTeam?.team.id;
  const [skill, setSkill] = useState<(MySkill & { teamId: string }) | null>(null);
  const [choosing, setChoosing] = useState(false);
  // 못 읽으면 보던 값 그대로 — 레벨 때문에 내 정보에 오류를 띄우지 않는다
  const loadSkill = async () => {
    if (!teamId) return;
    try {
      const mine = await fetchMySkill(teamId);
      if (isActiveTeam(teamId)) setSkill(mine && { ...mine, teamId });
    } catch { /* 다시 들어오면 또 읽는다 */ }
  };
  const reload = () => Promise.all([load(), loadMembers(), loadSkill()]);
  const { refreshing, onRefresh } = useRefresh(reload);

  // 다른 화면에서 경기를 끝내거나 기록을 남기고 돌아왔을 때도 맞는 숫자가 되게 들어올 때마다 다시 센다
  useEffect(() => {
    if (!teamId) return;
    setChoosing(false);
    void reload();
    return navigation.addListener('focus', () => { void load(); void loadSkill(); });
  }, [teamId]);

  if (!activeTeam) return null;
  const name = me?.displayName ?? '';
  const month = data?.month;
  const mine = skill?.teamId === teamId ? skill : null; // 팀을 바꾼 직후 이전 팀의 레벨이 보이지 않게
  const level = mine && (mine.captain ?? mine.self);
  const stats: [IconName, string, string | null][] = [
    ['goal', '참여 경기', data && `${data.played}회`],
    ['target', '득점', data && (data.goals == null ? '—' : `${data.goals}골`)],
    ['users-round', '도움', data && (data.assists == null ? '—' : `${data.assists}개`)],
  ];

  return (
    <ScreenGradient>
      <StackHeader center title="내 정보" onBack={() => navigation.navigate('Home')} right={<IconButton bare icon="settings" label="설정" onPress={() => navigation.navigate('AppSettings')} />} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        <View style={styles.player}>
          <Avatar id={activeTeam.membershipId} name={name || activeTeam.team.name} size={78} />
          <View style={styles.grow}>
            {name ? <Text accessibilityRole="header" style={styles.name}>{name}</Text> : <Skeleton width="45%" height={20} />}
            <Text style={styles.small}>{activeTeam.team.name} · {activeTeam.role === 'admin' ? '팀장' : '팀원'}</Text>
            {!data && !failed && <Pulse><View style={styles.meter}><Skeleton height={8} /></View></Pulse>}
            {month && month.total > 0 && (
              <View style={styles.meter} accessible accessibilityLabel={`이번 달 ${month.total}경기 가운데 ${month.played}경기 참석`}>
                <View style={styles.track}><View style={[styles.fill, { width: `${(month.played / month.total) * 100}%` }]} /></View>
                <Text style={[styles.small, styles.right]}>이번 달 참석 {month.played} / {month.total}경기</Text>
              </View>
            )}
          </View>
        </View>

        {!data && failed ? (
          <View style={styles.stats}><View style={[styles.grow, styles.failed]}><ErrorRetry message="기록을 불러오지 못했어요" onRetry={load} /></View></View>
        ) : (
          <View style={styles.stats}>
            {stats.map(([icon, label, value], i) => (
              <Pressable key={label} onPress={() => navigation.navigate('Records')} accessibilityRole="button" accessibilityLabel={`${label} ${value === '—' ? '기록 없음' : value ?? '불러오는 중'}, 기록 보기`} style={[styles.stat, i > 0 && styles.line]}>
                <Icon name={icon} size={21} color={colors.iconTint} />
                <Text style={styles.small}>{label}</Text>
                {value ? <Text style={styles.value}>{value}</Text> : <Pulse><View style={styles.wait}><Skeleton width={40} height={16} /></View></Pulse>}
              </Pressable>
            ))}
          </View>
        )}
        {teams > 1 && <Text style={styles.note}>참여 중인 {teams}개 팀의 기록을 더해서 보여 드려요.</Text>}

        <SectionTitle title="내 활동" />
        <ListGroup>
          <ListRow icon="chart-no-axes-column" title="기록 · 통계" onPress={() => navigation.navigate('Records')} />
          <ListRow icon="calendar-days" title="참여 경기" onPress={() => navigation.navigate('Discover', { tab: 'mine' })} />
          {mine && <ListRow icon="shirt" title="내 레벨" value={level ? `${level} ${LEVELS[level - 1].name}` : '고르기'} onPress={() => setChoosing(true)} />}
        </ListGroup>
        <SectionTitle title="계정" />
        <ListGroup>
          <ListRow icon="circle-user-round" title="프로필과 팀 설정" onPress={() => navigation.navigate('MyPage')} />
        </ListGroup>
        <TabBarSpace />
      </ScrollView>
      {mine && <MySkillSheet visible={choosing} teamId={activeTeam.team.id} teamName={activeTeam.team.name} mine={mine} onSaved={(next) => { setSkill({ ...next, teamId: activeTeam.team.id }); void loadMembers(); }} onClose={() => setChoosing(false)} />}
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: size.inset, paddingBottom: size.tabBarClearance },
  player: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 24, minHeight: 80 },
  grow: { flex: 1, minWidth: 0 },
  name: { color: colors.text, ...font.sheetTitle, lineHeight: 24 },
  small: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 16 },
  right: { textAlign: 'right' },
  meter: { minHeight: 32, marginTop: 8, gap: 8 },
  track: { height: 8, borderRadius: 8, backgroundColor: '#FFFFFF22', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 8, backgroundColor: colors.green },
  stats: { ...raised, flexDirection: 'row', borderRadius: 16, paddingVertical: 12, backgroundColor: colors.card },
  stat: { flex: 1, minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 },
  failed: { minHeight: 80, justifyContent: 'center' },
  line: { borderLeftWidth: 1, borderLeftColor: '#FFFFFF0E' },
  value: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.6, ...font.num },
  wait: { height: 24, justifyContent: 'center' },
  note: { marginTop: 8, color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
});
