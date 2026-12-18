// src/features/attendance/screens/AttendanceScreen.tsx — 리디자인 v3 (캘린더 + 상세카드 + 이후 일정 목록)
// 캘린더/모달 컴포넌트(CalendarGrid, TimeWheelPicker, DeadlinePicker, PlaceSearchModal)와
// store API는 기존 그대로 사용합니다.
// 경기 만들기는 홈 화면 버튼 → openCreate 파라미터로만 진입한다 (이 화면 자체엔 FAB 없음).
//
// 정원은 matches.capacity, 대기명단은 utils/capacity.ts로 투표 순서에서 계산한다.
// 실내/실외 태그는 place_category 텍스트에 "실내"가 포함되는지로 추정한다 — 정확한 실내/실외 컬럼이
// 없어서 나온 최선의 근사치이며, 이전 로직(항상 실외로 간주)보다는 낫지만 완벽하지 않다.
// 날씨 실내구장 변경 "결정"은 이 세션 로컬 상태로만 유지되고(새로고침하면 사라짐), 결정 시
// 팀 전체에게 알림만 실제로 발송한다 — 다른 기기에 "이미 결정됨" 상태가 동기화되진 않는다.
import { useEffect, useMemo, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { colors, radius } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { useAttendanceStore } from '../stores/attendanceStore';
import { notifyTeam } from '../../notifications/services/pushService';
import { MonthNavigator } from '../components/MonthNavigator';
import { CalendarGrid } from '../components/CalendarGrid';
import { RosterSheet, toRosterMembers } from '../components/RosterSheet';
import { CreateMatchSheet, type CreateMatchPayload, type VenueOption } from '../components/CreateMatchSheet';
import { EditMatchSheet } from '../components/EditMatchSheet';
import { MatchActionPopover } from '../components/MatchActionPopover';
import { SelectedMatchSection } from '../components/SelectedMatchSection';
import { UpcomingScheduleList } from '../components/UpcomingScheduleList';
import { DEFAULT_CAPACITY } from '../utils/capacity';
import { buildMatchInputs, dateKey, monthOffsetFor } from '../utils/schedule';
import { useMatchWeatherMap } from '../hooks/useMatchWeather';
import { confirmAction } from '../../../lib/confirm';
import { ddayLabel, formatMatchHeadline } from '../../../lib/format';
import { fetchPartnerVenues, venueMeta } from '../services/venueService';
import type { MatchWithVotes } from '../services/attendanceService';

export function AttendanceScreen({ navigation, route }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const myUserId = useAuthStore((s) => s.session?.user.id);

  const matches = useAttendanceStore((s) => s.matches);
  const loaded = useAttendanceStore((s) => s.loaded);
  const loading = useAttendanceStore((s) => s.loading);
  const error = useAttendanceStore((s) => s.error);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const createMatch = useAttendanceStore((s) => s.createMatch);
  const createMatches = useAttendanceStore((s) => s.createMatches);
  const updateMatch = useAttendanceStore((s) => s.updateMatch);
  const deleteMatch = useAttendanceStore((s) => s.deleteMatch);
  const vote = useAttendanceStore((s) => s.vote);

  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [createSheetVisible, setCreateSheetVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [editingMatch, setEditingMatch] = useState<MatchWithVotes | null>(null);
  // 수정 시트를 열 때마다 바꿔서 시트 입력값을 새로 초기화한다
  const [editSession, setEditSession] = useState(0);
  const [actionMatch, setActionMatch] = useState<MatchWithVotes | null>(null);
  const [actionAnchorY, setActionAnchorY] = useState(160);
  const [rosterMatch, setRosterMatch] = useState<MatchWithVotes | null>(null);
  const [weatherDecisions, setWeatherDecisions] = useState<Record<string, 'keep' | 'indoor'>>({});
  const [partnerVenues, setPartnerVenues] = useState<VenueOption[]>([]);

  const isAdmin = activeTeam?.role === 'admin';

  useEffect(() => {
    if (activeTeam) loadMatches();
  }, [activeTeam?.team.id]);

  const visibleMonth = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return { year: d.getFullYear(), month: d.getMonth() };
  }, [monthOffset]);

  const markedDates = useMemo(() => new Set(matches.map((m) => dateKey(new Date(m.match_date)))), [matches]);

  // 경기별 상세 날씨 — 캘린더에는 표시하지 않고 MatchDetailCard/ScheduleRow에서만 쓴다.
  const { weatherById: matchWeatherById, weatherLoading } = useMatchWeatherMap(matches);

  const upcomingMatches = useMemo(() => {
    const startOfToday = new Date().setHours(0, 0, 0, 0);
    return matches
      .filter((m) => new Date(m.match_date).getTime() >= startOfToday)
      .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime());
  }, [matches]);

  const selectedMatch = useMemo(
    () => matches.find((m) => dateKey(new Date(m.match_date)) === dateKey(selectedDate)) ?? null,
    [matches, selectedDate]
  );

  const handleOpenCreate = () => {
    setCreateSheetVisible(true);
    // 제휴구장 테이블은 아직 데이터가 없어서 대부분 빈 배열로 돌아오지만, 실제 쿼리라서
    // 나중에 구장 데이터를 채워 넣으면 코드 변경 없이 바로 뜬다.
    fetchPartnerVenues(selectedDate)
      .then((venues) =>
        setPartnerVenues(
          venues.map((v) => ({
            id: v.id,
            name: v.name,
            isIndoor: v.isIndoor,
            isPartner: v.isPartner,
            meta: venueMeta(v),
            capacity: v.maxPlayers,
            slots: v.slots.map((s) => ({ timeRange: `${s.startTime}-${s.endTime}`, available: s.isAvailable })),
          }))
        )
      )
      .catch(() => setPartnerVenues([]));
  };

  useEffect(() => {
    if (isAdmin && (route.params as { openCreate?: boolean } | undefined)?.openCreate) {
      handleOpenCreate();
      navigation.setParams({ openCreate: undefined });
    }
  }, [route.params, isAdmin]);

  const handleOpenEdit = (match: MatchWithVotes) => {
    setSelectedDate(new Date(match.match_date));
    setEditingMatch(match);
    setEditSession((n) => n + 1);
    setEditVisible(true);
  };

  const handleDelete = (matchId: string) => {
    confirmAction({
      title: '경기 취소',
      message: '이 경기를 취소하시겠어요? 투표/정산/분배 기록도 함께 삭제됩니다.',
      confirmText: '취소하기',
      onConfirm: () => deleteMatch(matchId),
    });
  };

  const handleCreateSubmit = (payload: CreateMatchPayload) => {
    const inputs = buildMatchInputs(payload);
    if (inputs.length > 1) createMatches(inputs);
    else createMatch(inputs[0]);
  };

  const setWeatherDecision = (match: MatchWithVotes, decision: 'keep' | 'indoor') => {
    setWeatherDecisions((prev) => ({ ...prev, [match.id]: decision }));
    if (!activeTeam) return;
    const dateLabel = new Date(match.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    const body =
      decision === 'indoor'
        ? `${dateLabel} 경기 장소가 실내구장으로 변경될 예정이에요`
        : `${dateLabel} 경기는 예정대로 진행돼요`;
    notifyTeam(activeTeam.team.id, `${activeTeam.team.name} 우천 안내`, body, myUserId).catch(() => {
      // 알림 전송 실패는 조용히 무시 (화면에는 이미 결정이 반영됨)
    });
  };

  const rosterMembers = useMemo(
    () => (rosterMatch ? toRosterMembers(members, rosterMatch.votes, activeTeam?.membershipId) : []),
    [rosterMatch, members, activeTeam]
  );

  const rosterMatchLabel = useMemo(() => {
    if (!rosterMatch) return '';
    const base = formatMatchHeadline(new Date(rosterMatch.match_date));
    return rosterMatch.location ? `${base} · ${rosterMatch.location}` : base;
  }, [rosterMatch]);

  // activeTeam이 없으면 RootNavigator가 Main 탭을 띄우지 않는다 — 타입 좁히기용
  if (!activeTeam) return null;

  return (
    <ScreenGradient>
      <TabHeader title="일정" />

      <View style={{ flex: 1 }}>
        {weatherLoading && (
          <View style={styles.weatherLoading}>
            <ActivityIndicator size="small" color={colors.green} />
            <Text style={styles.weatherLoadingText}>날씨 조회 중…</Text>
          </View>
        )}

        <MonthNavigator offset={monthOffset} onChange={setMonthOffset} />
        {!!error && <Text style={styles.errorText}>{error}</Text>}

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.calendarCard}>
            <CalendarGrid
              year={visibleMonth.year}
              month={visibleMonth.month}
              selectedDate={selectedDate}
              markedDates={markedDates}
              onSelectDate={setSelectedDate}
            />
          </View>

          {loading && !loaded ? (
            <ActivityIndicator style={{ marginTop: 24 }} color={colors.green} />
          ) : selectedMatch ? (
            <SelectedMatchSection
              match={selectedMatch}
              members={members}
              membershipId={activeTeam.membershipId}
              isAdmin={isAdmin ?? false}
              weather={matchWeatherById[selectedMatch.id] ?? null}
              weatherDecision={weatherDecisions[selectedMatch.id] ?? null}
              onVote={(status) => vote(selectedMatch.id, status)}
              onOpenMenu={() => {
                setActionAnchorY(160);
                setActionMatch(selectedMatch);
              }}
              onPickVenue={() => handleOpenEdit(selectedMatch)}
              onKeepOutdoor={() => setWeatherDecision(selectedMatch, 'keep')}
              onFindIndoor={() => setWeatherDecision(selectedMatch, 'indoor')}
              onOpenRoster={() => setRosterMatch(selectedMatch)}
            />
          ) : (
            <View style={styles.noMatchHint}>
              <Text style={styles.noMatchHintText}>이 날짜엔 경기가 없어요</Text>
            </View>
          )}

          <UpcomingScheduleList
            matches={upcomingMatches}
            memberCount={members.length}
            membershipId={activeTeam.membershipId}
            weatherById={matchWeatherById}
            selectedDate={selectedDate}
            onSelect={(d) => {
              setSelectedDate(d);
              setMonthOffset(monthOffsetFor(d));
            }}
          />
        </ScrollView>
      </View>

      <EditMatchSheet
        key={editSession}
        visible={editVisible}
        match={editingMatch}
        onClose={() => setEditVisible(false)}
        onSubmit={updateMatch}
      />

      <MatchActionPopover
        match={actionMatch}
        anchorY={actionAnchorY}
        onClose={() => setActionMatch(null)}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      <RosterSheet
        visible={!!rosterMatch}
        onClose={() => setRosterMatch(null)}
        matchLabel={rosterMatchLabel}
        capacity={rosterMatch?.capacity ?? DEFAULT_CAPACITY}
        deadlineLabel={rosterMatch?.vote_deadline ? ddayLabel(rosterMatch.vote_deadline) : undefined}
        members={rosterMembers}
        isAdmin={isAdmin ?? false}
      />

      <CreateMatchSheet
        key={selectedDate.toISOString()}
        visible={createSheetVisible}
        onClose={() => setCreateSheetVisible(false)}
        selectedDate={selectedDate}
        defaults={undefined}
        venues={partnerVenues}
        onSubmit={handleCreateSubmit}
      />
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  errorText: { color: colors.danger, textAlign: 'center', marginTop: 8 },
  weatherLoading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 8 },
  weatherLoadingText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },

  scroll: { paddingBottom: 110 },
  calendarCard: {
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    overflow: 'hidden',
  },

  noMatchHint: {
    marginHorizontal: 20,
    marginTop: 16,
    padding: 16,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  noMatchHintText: { color: colors.textFaint, fontSize: 12.5, fontWeight: '600' },
});
