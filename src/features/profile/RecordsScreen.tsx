// 기록 · 통계 (시안 89) — 계산 기준은 records.ts. '함께 뛴 팀'은 자료가 없어 도움으로 바꿨다.
import { useEffect } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../components/EmptyState';
import { ErrorRetry } from '../../components/ErrorRetry';
import { ForestSurface } from '../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { StackHeader } from '../../components/StackHeader';
import { Text } from '../../components/nativeText';
import { useRefresh } from '../../lib/useRefresh';
import { colors, font, raised, size } from '../../theme';
import { matchTypeChip } from '../attendance/components/ScheduleRow';
import { useAttendanceStore } from '../attendance/stores/attendanceStore';
import { matchWhen } from '../attendance/utils/matchWhen';
import { useTeamStore } from '../team/stores/teamStore';
import { useRecordsStore } from './recordsStore';

const BAR_MAX = 112;
const RECENT = 10;

export function RecordsScreen({ navigation }: any) {
  const { data, failed, load } = useRecordsStore();
  const memberships = useTeamStore((s) => s.memberships);
  const listed = useAttendanceStore((s) => s.matches);
  const { refreshing, onRefresh } = useRefresh(load);
  useEffect(() => {
    void load();
  }, []);

  const top = Math.max(1, ...(data?.months.map((m) => m.played) ?? []));
  const multi = memberships.length > 1;
  const goals = data && [data.goals != null && `득점 ${data.goals}골`, data.assists != null && `도움 ${data.assists}개`].filter(Boolean).join(' · ');

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader center title="기록 · 통계" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        {!data ? (
          <View style={[styles.state, failed && styles.center]}>
            {failed ? <EmptyState icon="cloud-off" title="기록을 불러오지 못했어요" subtitle="인터넷 연결을 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={onRefresh} /> : <LoadingState />}
          </View>
        ) : (
          <>
            {failed && <View style={styles.stale}><ErrorRetry message="새 기록을 불러오지 못했어요" onRetry={onRefresh} /></View>}
            <ForestSurface style={styles.banner}>
              <Text style={styles.kicker}>누적 경기</Text>
              <Text style={styles.metric} maxFontSizeMultiplier={1.3}>{data.played}회</Text>
              <Text style={styles.sub}>{goals || '득점 기록은 아직 볼 수 없어요'}</Text>
              {multi && <Text style={styles.kicker}>참여 중인 {memberships.length}개 팀을 더했어요</Text>}
            </ForestSurface>

            <SectionTitle title="최근 6개월" />
            <View style={styles.chart}>
              {data.months.map((m) => (
                <View key={m.label} style={styles.col} accessible accessibilityLabel={`${m.label} ${m.played}경기`}>
                  <Text style={styles.count} maxFontSizeMultiplier={1.3}>{m.played}</Text>
                  <View style={[styles.bar, m.played ? { height: Math.max(8, (m.played / top) * BAR_MAX) } : styles.zero]} />
                  <Text style={styles.month} maxFontSizeMultiplier={1.3}>{m.label}</Text>
                </View>
              ))}
            </View>

            <SectionTitle title="최근 경기" />
            {data.recent.length === 0 ? (
              <EmptyState icon="goal" title="아직 참여한 경기가 없어요" subtitle="참석한 경기가 끝나면 이곳에 기록이 쌓여요." />
            ) : (
              <ListGroup>
                {data.recent.slice(0, RECENT).map(({ match, score }) => (
                  <ListRow
                    key={match.id}
                    icon="goal"
                    title={`${matchWhen(match.match_date).monthDay} · ${matchTypeChip(match).label}`}
                    sub={[multi && memberships.find((t) => t.team.id === match.team_id)?.team.name, match.location ?? '장소 미정'].filter(Boolean).join(' · ')}
                    right={score && <Text style={styles.score}>{score}</Text>}
                    // 상세 화면은 지금 팀의 불러온 경기만 연다
                    onPress={listed.some((m) => m.id === match.id) ? () => navigation.navigate('MatchDetail', { matchId: match.id }) : undefined}
                  />
                ))}
              </ListGroup>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, paddingTop: 8, paddingHorizontal: size.inset, paddingBottom: 24 },
  state: { flex: 1, marginHorizontal: -16 },
  center: { justifyContent: 'center', paddingBottom: 72 },
  stale: { marginBottom: 16 },
  banner: { padding: 18 },
  kicker: { color: colors.textBody, ...font.sub, lineHeight: 16 },
  metric: { color: colors.text, fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -1.8, ...font.num },
  sub: { color: colors.text, ...font.body, ...font.num, lineHeight: 24 },
  chart: { ...raised, flexDirection: 'row', justifyContent: 'space-around', minHeight: 200, paddingVertical: 16, paddingHorizontal: 8, borderRadius: 18, backgroundColor: colors.card },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  count: { color: colors.text, ...font.sub, ...font.num, fontWeight: '700', lineHeight: 16 },
  bar: { width: 18, borderRadius: 5, marginVertical: 8, backgroundColor: colors.green },
  zero: { height: 2, backgroundColor: colors.borderControl },
  month: { color: colors.textMuted, ...font.sub, lineHeight: 16 },
  score: { color: colors.text, ...font.body, ...font.num, lineHeight: 24 },
});
