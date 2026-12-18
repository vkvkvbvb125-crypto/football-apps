// src/features/home/screens/HomeScreen.tsx — 리디자인 v3
// 히어로(D-day·참석 링) / 총무 모집 현황+독촉+명단 / 멤버 투표·내 회비 / 이후 일정.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { colors, touch } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { notifyTeam } from '../../notifications/services/pushService';
import { useMatchWeatherText } from '../../attendance/hooks/useMatchWeather';
import { ddayLabel, formatMatchHeadline } from '../../../lib/format';
import { RosterSheet, toRosterMembers } from '../../attendance/components/RosterSheet';
import { DEFAULT_CAPACITY, resolveCapacity } from '../../attendance/utils/capacity';
import { NextMatchHero } from '../components/NextMatchHero';
import { EmptyNextMatch } from '../components/EmptyNextMatch';
import { StatTiles } from '../components/StatTiles';
import { UpcomingMatchRow } from '../components/UpcomingMatchRow';
import { useHomeStats } from '../hooks/useHomeStats';

const NEXT_MATCH_GRACE_MS = 3 * 60 * 60 * 1000;
const UPCOMING_LIMIT = 4;

export function HomeScreen({ navigation }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const myUserId = useAuthStore((s) => s.session?.user.id);

  const matches = useAttendanceStore((s) => s.matches);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const matchesLoaded = useAttendanceStore((s) => s.loaded);
  const matchesError = useAttendanceStore((s) => s.error);
  const vote = useAttendanceStore((s) => s.vote);

  const loadSettlements = useSettlementStore((s) => s.load);

  const [rosterOpen, setRosterOpen] = useState(false);
  const [remindState, setRemindState] = useState<'idle' | 'sent' | 'failed'>('idle');

  useEffect(() => {
    if (!activeTeam) return;
    loadMatches();
    loadMembers();
    loadSettlements(activeTeam.team.id, activeTeam.membershipId);
  }, [activeTeam?.team.id]);

  const isAdmin = activeTeam?.role === 'admin';
  const now = Date.now();

  const upcoming = useMemo(
    () =>
      matches
        .filter((m) => new Date(m.match_date).getTime() >= now - NEXT_MATCH_GRACE_MS)
        .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime()),
    [matches]
  );

  const next = upcoming[0] ?? null;
  const later = upcoming.slice(1, 1 + UPCOMING_LIMIT);
  const nextWeather = useMatchWeatherText(next);

  const capacity = next?.capacity ?? DEFAULT_CAPACITY;
  const total = Math.max(1, capacity);
  // 일정 화면과 같은 규칙: 정원을 넘긴 참석자는 대기로 빠진다 (M3)
  const nextCap = next ? resolveCapacity(next.votes, capacity, members.length, activeTeam?.membershipId) : null;
  const attend = nextCap?.attendCount ?? 0;
  const pending = nextCap?.pendingCount ?? 0;
  const pct = Math.min(1, attend / total);
  const myVote = next?.votes.find((v) => v.team_member_id === activeTeam?.membershipId)?.status ?? null;

  const stats = useHomeStats(isAdmin, activeTeam?.membershipId);

  const rosterMembers = useMemo(
    () => (next ? toRosterMembers(members, next.votes, activeTeam?.membershipId) : []),
    [next, members, activeTeam?.membershipId]
  );

  // 모든 hook 뒤에서만 조기 return 한다 (M1: Rules of Hooks)
  if (!activeTeam) return null;

  const remindNotVoted = async () => {
    if (!next) return;
    const notVotedUserIds = members
      .filter((m) => !next.votes.some((v) => v.team_member_id === m.id))
      .map((m) => m.userId);
    if (notVotedUserIds.length === 0) return;
    const dateLabel = new Date(next.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    try {
      await notifyTeam(
        activeTeam.team.id,
        `${activeTeam.team.name} 참석 투표 독촉`,
        `${dateLabel} 경기 참석 투표를 아직 안 하셨어요 — 지금 투표해주세요`,
        myUserId,
        notVotedUserIds
      );
      setRemindState('sent');
    } catch {
      setRemindState('failed');
    }
    setTimeout(() => setRemindState('idle'), 2000);
  };

  const goCreateMatch = () => navigation.navigate('Attendance', { openCreate: true });

  return (
    <ScreenGradient>
      <TabHeader title="홈" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!!matchesError && <ErrorRetry message={matchesError} onRetry={loadMatches} />}
        {!matchesLoaded ? (
          // 처음 불러오는 동안 "예정된 경기가 없어요"가 잠깐 보이지 않도록
          <ActivityIndicator style={styles.loading} color={colors.green} accessibilityLabel="경기 불러오는 중" />
        ) : next ? (
          <NextMatchHero
            match={next}
            weatherText={nextWeather}
            attend={attend}
            capacity={capacity}
            pct={pct}
            pending={pending}
            isAdmin={!!isAdmin}
            myVote={myVote}
            remindState={remindState}
            onRemind={remindNotVoted}
            onOpenRoster={() => setRosterOpen(true)}
            onCreateMatch={goCreateMatch}
            onVote={(status) => vote(next.id, status)}
          />
        ) : (
          <EmptyNextMatch isAdmin={!!isAdmin} onCreateMatch={goCreateMatch} />
        )}

        <StatTiles {...stats} isAdmin={!!isAdmin} onOpenSettlement={() => navigation.navigate('Settlement')} />

        {later.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>이후 일정</Text>
              <Pressable onPress={() => navigation.navigate('Attendance')} hitSlop={touch.linkSlop}>
                <Text style={styles.sectionLink}>전체보기 ›</Text>
              </Pressable>
            </View>

            {later.map((m) => (
              <UpcomingMatchRow
                key={m.id}
                match={m}
                memberCount={members.length}
                membershipId={activeTeam.membershipId}
                onPress={() => navigation.navigate('Attendance')}
              />
            ))}
          </>
        )}
      </ScrollView>

      {!!next && (
        <RosterSheet
          visible={rosterOpen}
          onClose={() => setRosterOpen(false)}
          matchLabel={`${formatMatchHeadline(new Date(next.match_date))}${next.location ? ` · ${next.location}` : ''}`}
          capacity={capacity}
          deadlineLabel={next.vote_deadline ? ddayLabel(next.vote_deadline) : undefined}
          members={rosterMembers}
          isAdmin={!!isAdmin}
        />
      )}
    </ScreenGradient>
  );
}
const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 110, gap: 14 },
  loading: { marginVertical: 40 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  sectionLink: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
});
