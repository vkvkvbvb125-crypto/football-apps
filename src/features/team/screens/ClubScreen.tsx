// 팀 관리 — Kickday 시안 82. 팀장에게는 팀 탭의 첫 화면이다. 팀원이 열거나 팀장이 아니게 되면 팀 홈(54)이 보인다.
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Appear } from '../../../components/Appear';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ForestSurface } from '../../../components/ForestSurface';
import { IconButton } from '../../../components/IconButton';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { SkeletonCards } from '../../../components/Skeleton';
import { TabHeader } from '../../../components/TabHeader';
import { TeamCrest } from '../../../components/TeamCrest';
import { Text } from '../../../components/nativeText';
import { useRefresh } from '../../../lib/useRefresh';
import { colors, font, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import { ScheduleRow } from '../../attendance/components/ScheduleRow';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { recruiting } from '../../recruit/recruitService';
import { InviteSheet } from '../components/InviteSheet';
import { useTeamStore } from '../stores/teamStore';
import { TeamHomeScreen } from './TeamHomeScreen';

export function ClubScreen({ navigation }: any) {
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  return isAdmin ? <Club navigation={navigation} /> : <TeamHomeScreen navigation={navigation} />;
}

function Club({ navigation }: any) {
  const { team, membershipId } = useTeamStore((s) => s.activeTeam!);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const { matches, loaded, error, loadMatches } = useAttendanceStore();
  const [inviting, setInviting] = useState(false);
  const [requests, setRequests] = useState<number | null>(null);
  // 가입 신청은 서버가 생긴 뒤에만 센다. 못 세면 숫자만 비운다
  const countRequests = async () => {
    if (!recruiting.ready) return;
    const n = await recruiting.requests(team.id).then((list) => list.length, () => null);
    if (useTeamStore.getState().activeTeam?.team.id === team.id) setRequests(n);
  };
  const load = () => Promise.all([loadMatches(), loadMembers(), countRequests()]);
  const { refreshing, onRefresh } = useRefresh(load);
  useEffect(() => {
    setInviting(false);
    setRequests(null);
    void load();
    return navigation.addListener('focus', countRequests); // 신청을 처리하고 돌아오면 숫자가 줄어 있게
  }, [team.id]);

  const next = matches.filter((m) => Date.parse(m.match_date) >= Date.now()).sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date))[0];
  const inCard = { style: styles.action, quiet: true, compact: true } as const;

  return (
    <ScreenGradient>
      <TabHeader title="팀 관리" hideTeam />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        <Appear index={0}>
          <SectionTitle title="내 팀" />
          <ForestSurface kind="bar">
            <View style={styles.row}>
              <TeamCrest name={team.name} onForest />
              <View style={styles.grow}>
                <Text style={styles.teamName}>{team.name}</Text>
                {members.length > 0 && <Text style={styles.about}>멤버 {members.length}명</Text>}
              </View>
              <IconButton icon="settings" label="팀 설정" onPress={() => navigation.navigate('TeamSettings')} />
            </View>
            <View style={styles.actions}>
              <PrimaryButton {...inCard} label="팀원 관리" onPress={() => navigation.navigate('Members')} />
              <PrimaryButton {...inCard} label="팀 정보" onPress={() => navigation.navigate('Team')} />
              <PrimaryButton {...inCard} label="초대하기" onPress={() => setInviting(true)} />
            </View>
          </ForestSurface>
        </Appear>
        <Appear index={1}>
          <SectionTitle title="팀 일정" action="더보기" onAction={() => navigation.navigate('Attendance')} />
          {next ? (
            <ListGroup><ScheduleRow match={next} memberCount={members.length} myId={membershipId} onPress={() => navigation.navigate('MatchDetail', { matchId: next.id })} /></ListGroup>
          ) : error ? (
            <ErrorRetry message="일정을 불러오지 못했어요" onRetry={loadMatches} />
          ) : !loaded ? (
            <SkeletonCards count={1} />
          ) : (
            <ListGroup><ListRow icon="calendar-plus" title="잡힌 경기가 없어요" sub="시간만 정해도 참석 투표를 받을 수 있어요." onPress={() => navigation.navigate('MatchForm')} /></ListGroup>
          )}
          {/* 일정 칸의 높이가 정해진 뒤에 — 늦게 온 일정이 아래 줄을 밀지 않게 */}
          {(!!next || !!error || loaded) && <>
          <SectionTitle title="팀 운영" />
          <ListGroup>
            <ListRow icon="megaphone" title="팀 공지" onPress={() => navigation.navigate('Announcements')} />
            <ListRow icon="user-plus" title="팀원 모집" onPress={() => navigation.navigate('Hiring')} />
            {/* 신청을 받을 서버가 생기기 전에는 늘 비어 있을 화면이라 입구를 두지 않는다 */}
            {recruiting.ready && <ListRow icon="users" title="가입 신청" value={requests === null ? undefined : `${requests}건`} onPress={() => navigation.navigate('Applications')} />}
          </ListGroup>
          </>}
        </Appear>
        <View style={styles.space} />
        <PrimaryButton label="매치데이 열기" icon="timer" onPress={() => navigation.navigate('Matchday')} />
        <TabBarSpace />
      </ScrollView>
      <InviteSheet visible={inviting} onClose={() => setInviting(false)} />
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  teamName: { color: colors.text, ...font.section },
  about: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  action: { backgroundColor: '#FFFFFF16' },
  space: { flexGrow: 1, minHeight: 16 },
});
