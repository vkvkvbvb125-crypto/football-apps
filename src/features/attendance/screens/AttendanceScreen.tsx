// 월간 일정 — Kickday 시안 27(목록)·32(그날 경기 없음)·33(불러오기 오류)
// 날짜를 고르지 않으면 보이는 달의 경기, 고르면 그날 경기만 아래에 나온다. 상세·만들기·수정은 따로 여는 화면이다.
// 파라미터 date(ISO): 그 날짜를 고른 채 연다 (경기를 만든 뒤).
import { useEffect, useMemo, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Appear } from '../../../components/Appear';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Pulse, Skeleton } from '../../../components/Skeleton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { useRefresh } from '../../../lib/useRefresh';
import { colors, font, raised, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import { useTeamStore } from '../../team/stores/teamStore';
import { CalendarGrid, dateKey } from '../components/CalendarGrid';
import { MonthNavigator } from '../components/MonthNavigator';
import { ScheduleRow } from '../components/ScheduleRow';
import { useAttendanceStore } from '../stores/attendanceStore';
import { matchWhen } from '../utils/matchWhen';

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function AttendanceScreen({ navigation, route }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const matches = useAttendanceStore((s) => s.matches);
  const loaded = useAttendanceStore((s) => s.loaded);
  const loading = useAttendanceStore((s) => s.loading);
  const error = useAttendanceStore((s) => s.error);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const { refreshing, onRefresh } = useRefresh(() => loadMatches());

  const today = startOfDay(new Date());
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [day, setDay] = useState<Date | null>(null);

  useEffect(() => {
    if (activeTeam) {
      loadMatches();
      loadMembers();
    }
    setDay(null);
  }, [activeTeam?.team.id]);

  const show = (d: Date) => {
    setDay(startOfDay(d));
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
  };
  const date = (route.params as { date?: string } | undefined)?.date;
  useEffect(() => {
    if (!date) return;
    show(new Date(date));
    navigation.setParams({ date: undefined });
  }, [date]);

  const marked = useMemo(() => new Set(matches.map((m) => dateKey(new Date(m.match_date)))), [matches]);
  const sorted = useMemo(() => [...matches].sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date)), [matches]);

  if (!activeTeam) {
    return (
      <ScreenGradient>
        <TabHeader title="일정" hideTeam />
        <EmptyState large icon="calendar-days" title="팀에 가입하면 일정이 보여요" subtitle="먼저 팀을 만들거나 가입해 주세요." actionLabel="팀 만들기 / 가입" onAction={() => navigation.navigate('Team')} />
      </ScreenGradient>
    );
  }

  const isAdmin = activeTeam.role === 'admin';
  const create = (on?: Date | null) => navigation.navigate('MatchForm', on ? { date: on.toISOString() } : undefined);
  const inMonth = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
  };
  const pastMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= today;
  const list = day
    ? sorted.filter((m) => dateKey(new Date(m.match_date)) === dateKey(day))
    : sorted.filter((m) => inMonth(m.match_date) && (pastMonth || new Date(m.match_date) >= today));
  // 이 달에 남은 경기가 없을 때만 — 다음 달 경기를 놓치지 않게 알려 준다
  const later = !day && !pastMonth && list.length === 0 ? sorted.find((m) => new Date(m.match_date) >= today && !inMonth(m.match_date)) : undefined;

  const waiting = !loaded || (loading && matches.length === 0 && !error);
  const failed = !waiting && !!error && matches.length === 0;
  const canCreateOnDay = isAdmin && !!day && day >= today;
  const heading = day ? matchWhen(day.toISOString()).date : pastMonth ? '지난 경기' : '예정 경기';

  return (
    <ScreenGradient>
      <TabHeader title="일정" hideTeam hideBell right={isAdmin ? <PrimaryButton compact icon="plus" label="경기 만들기" onPress={() => create(day && day >= today ? day : null)} /> : undefined} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}
      >
        <View style={styles.calendar}>
          <MonthNavigator
            year={month.getFullYear()}
            month={month.getMonth()}
            onMove={(step) => {
              setMonth(new Date(month.getFullYear(), month.getMonth() + step, 1));
              setDay(null);
            }}
            onToday={() => show(today)}
          />
          <CalendarGrid
            year={month.getFullYear()}
            month={month.getMonth()}
            selectedDate={day}
            markedDates={marked}
            onSelectDate={(d) => setDay(day && dateKey(d) === dateKey(day) ? null : d)}
          />
        </View>

        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.heading}>
            {heading}{!waiting && !failed && list.length > 0 && <Text style={styles.count}> {list.length}</Text>}
          </Text>
          {!!day && (
            <Pressable onPress={() => setDay(null)} accessibilityRole="button" style={styles.all}>
              <Text style={styles.allText}>한 달 보기</Text>
              <Icon name="chevron-right" size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        {waiting ? (
          <RowsSkeleton />
        ) : failed ? (
          <View style={styles.scene}>
            <EmptyState large icon="cloud-off" title="일정을 확인할 수 없어요" subtitle="날짜를 유지한 채 다시 불러올 수 있어요." actionLabel="다시 불러오기" quiet={isAdmin /* 주 버튼은 머리 줄의 경기 만들기 */} onAction={() => loadMatches()} />
          </View>
        ) : (
          <>
            {!!error && <ErrorRetry message={error} onRetry={() => loadMatches()} />}
            {list.length > 0 ? (
              list.map((m, i) => (
                <Appear key={m.id} index={i} style={i > 0 && styles.line}>
                  <ScheduleRow match={m} memberCount={members.length} myId={activeTeam.membershipId} onPress={() => navigation.navigate('MatchDetail', { matchId: m.id })} />
                </Appear>
              ))
            ) : day ? (
              <View style={styles.scene}>
                <EmptyState
                  large
                  icon={canCreateOnDay ? 'calendar-plus' : 'calendar-days'}
                  title="이날은 경기가 없어요"
                  subtitle={canCreateOnDay ? '이 날짜로 경기를 만들 수 있어요.' : '점이 있는 날짜를 누르면 경기가 보여요.'}
                  actionLabel={canCreateOnDay ? '경기 만들기' : undefined}
                  quiet
                  onAction={() => create(day)}
                />
              </View>
            ) : (
              <View style={styles.none}>
                <Text style={styles.noneText}>{pastMonth ? '이 달에는 경기가 없었어요.' : '예정된 경기가 없어요.'}</Text>
                {later && (
                  <Pressable onPress={() => show(new Date(later.match_date))} accessibilityRole="button" style={styles.later}>
                    <Text style={styles.laterText}>다음 경기는 {matchWhen(later.match_date).date}이에요</Text>
                    <Icon name="chevron-right" size={16} color={colors.green} />
                  </Pressable>
                )}
              </View>
            )}
          </>
        )}
        <TabBarSpace />
      </ScrollView>
    </ScreenGradient>
  );
}

/** 경기 줄과 같은 높이 — 다 불러와도 줄 자리가 움직이지 않는다 */
function RowsSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="일정을 불러오고 있어요">
      <Pulse>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.skRow, i > 0 && styles.line]}>
            <Skeleton width={48} height={48} round={11} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width="48%" height={16} />
              <Skeleton width="72%" height={8} />
            </View>
            <Skeleton width={56} height={24} round={8} />
          </View>
        ))}
      </Pulse>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: size.tabBarClearance },
  calendar: { ...raised, backgroundColor: colors.card, borderRadius: 19, paddingHorizontal: 6 /* 360 폭에서 칸 44 */, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, marginTop: 8 },
  heading: { color: colors.text, ...font.section, ...font.num },
  count: { color: colors.green },
  all: { top: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  allText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  // 안내의 안쪽 여백만큼 되밀어 버튼이 카드 폭과 같다
  scene: { marginHorizontal: -16 },
  none: { alignItems: 'center', paddingVertical: 24 },
  noneText: { color: colors.textMuted, ...font.body, lineHeight: 24, textAlign: 'center' },
  later: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  laterText: { color: colors.green, ...font.sub, ...font.num, lineHeight: 24, fontWeight: '700' },
  skRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64 },
});
