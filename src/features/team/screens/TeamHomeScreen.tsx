// 팀 탭 — Kickday 시안 53(팀장)·54(팀원). 관리 기능(설정·초대·멤버 관리)은 팀장에게만 보인다.
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Appear } from '../../../components/Appear';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ForestSurface } from '../../../components/ForestSurface';
import { IconButton } from '../../../components/IconButton';
import { SectionTitle } from '../../../components/ListGroup';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { SearchField } from '../../../components/SearchField';
import { SkeletonCards } from '../../../components/Skeleton';
import { TabHeader } from '../../../components/TabHeader';
import { TeamCrest } from '../../../components/TeamCrest';
import { Text } from '../../../components/nativeText';
import { useRefresh } from '../../../lib/useRefresh';
import { colors, font, radius, raised, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { usePollsStore } from '../../polls/stores/pollsStore';
import { InviteSheet } from '../components/InviteSheet';
import { MemberRow, findMembers } from '../components/MemberRow';
import { MemberSheet } from '../components/MemberSheet';
import { TeamNews, useNewsKnown } from '../components/TeamNews';
import { useTeamStore } from '../stores/teamStore';
import { teamRegion } from '../utils/region';

export function TeamHomeScreen({ navigation }: any) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const membersFailed = useTeamStore((s) => s.membersFailed);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const loadAnnouncements = useAnnouncementsStore((s) => s.loadAnnouncements);
  const loadPolls = usePollsStore((s) => s.loadPolls);
  const newsKnown = useNewsKnown();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const teamId = activeTeam?.team.id;
  const load = () => Promise.all([loadAnnouncements(), loadMembers(), loadPolls()]);
  const { refreshing, onRefresh } = useRefresh(load);
  useEffect(() => {
    if (!teamId) return;
    setQuery('');
    setPicked(null);
    setInviting(false);
    void load();
  }, [teamId]);

  if (!activeTeam) return null;
  const { team, membershipId } = activeTeam;
  const isAdmin = activeTeam.role === 'admin';
  const found = findMembers(members, query);
  const shown = query.trim() ? found : found.slice(0, isAdmin ? 5 : 4); // 시안 53 은 5명, 54 는 4명
  const about = [teamRegion(team), members.length > 0 && `${isAdmin ? '멤버 ' : ''}${members.length}명`].filter(Boolean).join(' · ');
  const who = (
    <View style={styles.row}>
      <TeamCrest name={team.name} onForest={!isAdmin} />
      <View style={styles.grow}>
        <Text style={styles.teamName}>{team.name}</Text>
        {!!about && <Text style={[styles.about, !isAdmin && { color: colors.textBody }]}>{about}</Text>}
      </View>
      {isAdmin && <IconButton icon="settings" label="팀 설정" onPress={() => navigation.navigate('TeamSettings')} />}
    </View>
  );

  return (
    <ScreenGradient>
      <TabHeader title={isAdmin ? '팀 정보' : '우리 팀'} onBack={isAdmin ? () => navigation.navigate('Club') : undefined} hideTeam hideBell right={<PrimaryButton compact quiet icon={isAdmin ? 'circle-user-round' : undefined} label="내 정보" onPress={() => navigation.navigate('MyPage')} />} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        <Appear index={0}>
          {isAdmin ? (
            <View style={styles.panel}>
              {who}
              <View style={styles.rule} />
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Text style={styles.about}>초대 코드</Text>
                  <Text style={styles.code}>{team.invite_code ?? '불러오지 못했어요'}</Text>
                </View>
                <PrimaryButton compact icon="user-plus" label="팀원 초대" onPress={() => setInviting(true)} />
              </View>
            </View>
          ) : (
            <ForestSurface>
              {who}
              <View style={[styles.rule, styles.ruleOnForest]} />
              <View style={styles.between}>
                <Text style={styles.roleLabel}>내 역할</Text>
                <Text style={styles.role}>팀원</Text>
              </View>
            </ForestSurface>
          )}
        </Appear>

        {!isAdmin && <TeamNews navigation={navigation} />}

        {(isAdmin || newsKnown) && <>
        <SectionTitle title={isAdmin ? '팀 멤버' : '함께 뛰는 멤버'} count={isAdmin && members.length > 0 ? members.length : undefined} action={isAdmin ? '관리' : '전체 보기'} onAction={() => navigation.navigate('Members')} />
        <SearchField value={query} onChangeText={setQuery} label={isAdmin ? '멤버 이름 검색' : '이름 검색'} placeholder={isAdmin ? '멤버 이름 검색' : '이름 검색'} />
        {members.length === 0 ? (
          <View style={styles.state}>{membersFailed ? <ErrorRetry message="멤버를 불러오지 못했어요" onRetry={loadMembers} /> : <SkeletonCards count={2} />}</View>
        ) : shown.length === 0 ? (
          <Text style={styles.none}>일치하는 멤버가 없어요.</Text>
        ) : (
          <View style={styles.list}>
            {shown.map((m, i) => <MemberRow key={m.id} member={m} isMe={m.id === membershipId} first={i === 0} onPress={() => setPicked(m.id)} />)}
          </View>
        )}
        {members.length === 1 && !query && <Text style={styles.none}>{isAdmin ? '아직 팀원이 없어요. 초대 코드를 보내 함께할 팀원을 모아 보세요.' : '아직 다른 팀원이 없어요.'}</Text>}

        </>}

        {/* 멤버 줄이 다 놓인 뒤에 */}
        {isAdmin && (members.length > 0 || membersFailed) && <TeamNews navigation={navigation} />}
        <TabBarSpace />
      </ScrollView>
      <MemberSheet id={picked} onClose={() => setPicked(null)} />
      {isAdmin && <InviteSheet visible={inviting} onClose={() => setInviting(false)} />}
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: size.inset, paddingBottom: 24 },
  panel: { ...raised, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  teamName: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '700', letterSpacing: -0.6 },
  about: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 16 },
  rule: { height: 1, marginVertical: 16, backgroundColor: colors.border },
  ruleOnForest: { backgroundColor: '#FFFFFF1F' },
  code: { color: colors.text, fontSize: 16, lineHeight: 24, fontWeight: '700', letterSpacing: 0.6 },
  roleLabel: { color: colors.textBody, ...font.body, lineHeight: 24 },
  role: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  state: { marginTop: 16 },
  list: { marginTop: 8 },
  none: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center', paddingVertical: 16 },
});
