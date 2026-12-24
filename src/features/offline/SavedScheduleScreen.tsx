// 오프라인 (시안 72) — 기기에 보관한 마지막 일정. 투표·저장 버튼은 두지 않는다.
// 홈 탭은 연결이 끊긴 동안 이 화면으로 바뀌고, 전체 오류(71)의 '저장된 일정 보기'도 이리로 온다.
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../components/EmptyState';
import { ForestSurface } from '../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Text } from '../../components/nativeText';
import { probe, useOnline } from '../../lib/online';
import { loadSchedule, savedAtLabel, upcoming, useSavedSchedule } from '../../lib/savedSchedule';
import { useLock } from '../../lib/useLock';
import { Icon } from '../../kickday/Icon';
import { KickdayLogo } from '../../kickday/KickdayLogo';
import { chipTones, colors, font, radius, size } from '../../theme';
import { daysUntil, matchWhen } from '../attendance/utils/matchWhen';
import { reconnect } from './reconnect';

const ANSWER = { attend: '참석', absent: '불참', undecided: '보류' } as const;

/** teamId: 지금 보고 있는 팀의 일정만 보여 준다 (없으면 저장된 그대로) */
export function SavedScheduleScreen({ teamId }: { teamId?: string }) {
  const online = useOnline((s) => s.online);
  const stored = useSavedSchedule((s) => s.saved);
  const lock = useLock();
  useEffect(() => {
    void loadSchedule();
  }, []);

  const saved = stored && (!teamId || stored.teamId === teamId) ? stored : null;
  const [next, ...rest] = upcoming(saved?.matches ?? []);
  const dday = next && daysUntil(next.match_date);
  const when = next && matchWhen(next.match_date);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.head}>
        <View style={styles.grow}><KickdayLogo /></View>
        <View style={styles.chip}>
          {!online && <Icon name="wifi-off" size={16} color={colors.gold} />}
          <Text style={styles.chipText}>{online ? '저장된 일정' : '오프라인'}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.panel}>
          <Text style={styles.warn} accessibilityRole="alert">{online ? '새 일정을 불러오지 못했어요' : '인터넷 연결이 끊겼어요'}</Text>
          <Text style={styles.text}>
            {saved ? `${savedAtLabel(saved.savedAt)}에 저장한 일정을 보고 있어요. ` : ''}다시 연결하면 투표할 수 있어요.
          </Text>
          <PrimaryButton compact quiet icon="refresh-cw" label="다시 연결" loading={lock.busy('retry')} loadingLabel="연결하는 중" onPress={() => lock.run('retry', async () => { if (await probe()) await reconnect(); })} style={styles.retry} />
        </View>
        {stored === undefined ? (
          <View style={styles.wide}><LoadingState /></View>
        ) : !next || !when ? (
          <EmptyState icon="calendar-days" title="저장된 경기가 없어요" subtitle={saved ? '마지막으로 불러왔을 때 다가오는 경기가 없었어요.' : '연결된 상태에서 일정을 한 번 보면 이곳에 보관돼요.'} />
        ) : (
          <>
            <SectionTitle title="저장된 경기" />
            <ForestSurface style={styles.card}>
              <View style={styles.dday}><Text style={styles.ddayText}>{dday === 0 ? 'TODAY' : dday > 0 ? `D-${dday}` : `D+${-dday}`}</Text></View>
              <Text style={styles.time} maxFontSizeMultiplier={1.2}>{when.time}</Text>
              <Text style={styles.date}>{when.date}</Text>
              <Text style={styles.text}>{next.location ?? '장소 미정'}{next.opponent_name ? ` · ${next.opponent_name}` : ''}</Text>
              {next.myVote && <Text style={styles.text}>내 응답 {ANSWER[next.myVote]}</Text>}
            </ForestSurface>
            {rest.length > 0 && (
              <>
                <SectionTitle title="다음 일정" />
                <ListGroup>
                  {rest.map((m) => {
                    const w = matchWhen(m.match_date);
                    return <ListRow key={m.id} icon="calendar-days" title={`${w.date} ${w.time}`} sub={m.location ?? '장소 미정'} right={m.myVote && <Text style={styles.text}>{ANSWER[m.myVote]}</Text>} />;
                  })}
                </ListGroup>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 68, paddingHorizontal: size.inset },
  grow: { flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, paddingHorizontal: 8, borderRadius: radius.chip, backgroundColor: chipTones.gold.fill[0] },
  chipText: { color: colors.gold, ...font.meta, lineHeight: 16 },
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: size.tabBarClearance },
  panel: { backgroundColor: '#332E27', borderRadius: radius.card, padding: 14 },
  warn: { color: colors.gold, ...font.cardTitle, lineHeight: 24 },
  text: { color: colors.textBody, ...font.sub, lineHeight: 20 },
  retry: { alignSelf: 'flex-start', marginTop: 8 },
  wide: { marginHorizontal: -16, marginTop: 16 },
  card: { paddingHorizontal: 18, paddingVertical: 18 },
  dday: { alignSelf: 'flex-start', backgroundColor: colors.green, borderRadius: radius.chip, paddingHorizontal: 8 },
  ddayText: { color: colors.onGreen, fontSize: 12, lineHeight: 24, fontWeight: '800', ...font.num },
  time: { color: colors.text, fontSize: 36, lineHeight: 48, fontWeight: '800', letterSpacing: -1.8, marginVertical: 8, ...font.num },
  date: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
});
