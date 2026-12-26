// 경기 상세 — Kickday 시안 28, 오른쪽 위 메뉴는 29(경기 관리). 투표·취소 규칙은 attendanceStore 그대로다.
import { useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarStack } from '../../../components/Avatar';
import { EmptyState } from '../../../components/EmptyState';
import { ForestSurface } from '../../../components/ForestSurface';
import { IconButton } from '../../../components/IconButton';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { useLock } from '../../../lib/useLock';
import { colors, font, radius, size } from '../../../theme';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { openBookingUrl } from '../../booking/bookingLink';
import { recordedHere } from '../../booking/bookingRecord';
import { useBookingVisit, visitOf } from '../../booking/bookingVisit';
import { useBookingStore } from '../../booking/bookingStore';
import { VenueInfoSheet } from '../../home/components/VenueInfoSheet';
import { useLiveMatch } from '../../matchday/useLiveMatch';
import { canOpenMatchday, isMatchOver } from '../../matchday/utils/matchday';
import { notifyTeam } from '../../notifications/services/pushService';
import { notifyMessage } from '../../notifications/utils/notifyResult';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { useTeamStore } from '../../team/stores/teamStore';
import { matchTypeChip } from '../components/ScheduleRow';
import { SeatProgress } from '../components/SeatProgress';
import { VoteButtons } from '../components/VoteButtons';
import type { MatchWithVotes } from '../services/attendanceService';
import { fetchMatchWeather, type MatchWeather } from '../services/weatherService';
import { isActiveTeamMatch, useAttendanceStore } from '../stores/attendanceStore';
import { attendButtonLabel, resolveCapacity } from '../utils/capacity';
import { daysUntil, isVoteClosed, matchWhen, voteDeadlineText } from '../utils/matchWhen';
import { rainChance, shouldSuggestIndoor, weatherSummary } from '../utils/matchWeather';
import { voteWithToast } from '../voteToast';

const VOTE = { attend: '참석', undecided: '보류', absent: '불참' } as const;

/** 좌표가 있고 곧 열릴 경기의 예보. 'none' = 좌표가 없거나 지난 경기라 보여 줄 것이 없다 */
function useForecast(match?: MatchWithVotes): 'none' | 'early' | 'loading' | 'failed' | MatchWeather {
  const [weather, setWeather] = useState<'loading' | 'failed' | MatchWeather>('loading');
  const hours = match ? (Date.parse(match.match_date) - Date.now()) / 3_600_000 : -99;
  const place = match?.latitude != null && match.longitude != null && hours >= -3;
  const near = place && hours <= 240;
  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    setWeather('loading');
    fetchMatchWeather(match!.latitude!, match!.longitude!, match!.match_date)
      .then((w) => !cancelled && setWeather(w.available ? w : 'failed'))
      .catch(() => !cancelled && setWeather('failed'));
    return () => {
      cancelled = true;
    };
  }, [near, match?.latitude, match?.longitude, match?.match_date]);
  return !place ? 'none' : !near ? 'early' : weather;
}

// 우천 결정은 저장할 곳이 없어 앱을 켜 둔 동안만 기억한다 (팀에는 알림으로 전해진다)
const rainDecisions = new Map<string, 'keep' | 'indoor'>();

export function MatchDetailScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const matchId = (route.params as { matchId?: string } | undefined)?.matchId;
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const matches = useAttendanceStore((s) => s.matches);
  const deleteMatch = useAttendanceStore((s) => s.deleteMatch);
  const booking = useBookingStore((s) => (matchId ? s.byMatch[matchId] : undefined));
  const visit = useBookingVisit((s) => s.visit);
  const settlement = useSettlementStore((s) => (s.current?.matchId === matchId ? s.current : s.past.find((x) => x.matchId === matchId)));
  const notice = useAnnouncementsStore((s) => s.announcements[0]);
  // 예약 기록과 공지를 읽은 뒤에 아래를 그린다 — 줄이 늘면서 '매치데이 열기'를 밀지 않게
  const bookingLoaded = useBookingStore((s) => s.loaded);
  const noticesLoaded = useAnnouncementsStore((s) => s.loaded);
  const known = bookingLoaded && noticesLoaded;
  const myUserId = useAuthStore((s) => s.session?.user.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const [venueOpen, setVenueOpen] = useState(false);
  const lock = useLock();
  const [deleting, setDeleting] = useState(false);
  const [, redraw] = useState(0);

  const found = matches.find((m) => m.id === matchId);
  // 취소하는 동안 목록에서 먼저 빠져도 '찾을 수 없어요'가 번쩍이지 않게 마지막 모습을 붙잡아 둔다
  const last = useRef(found);
  if (found) last.current = found;
  const match = found ?? (deleting && last.current?.team_id === activeTeam?.team.id ? last.current : undefined);
  const forecast = useForecast(match);
  const live = useLiveMatch()?.match.id === matchId;

  if (!activeTeam || !match) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="경기 상세" onBack={navigation.goBack} />
        <EmptyState icon="calendar-days" title="경기를 찾을 수 없어요" subtitle="취소됐거나 다른 팀의 경기예요." />
      </SafeAreaView>
    );
  }

  const isAdmin = activeTeam.role === 'admin';
  const when = matchWhen(match.match_date);
  const type = matchTypeChip(match).label;
  const cap = resolveCapacity(match.votes, match.capacity, members.length, activeTeam.membershipId);
  const myVote = match.votes.find((v) => v.team_member_id === activeTeam.membershipId)?.status ?? null;
  const closed = isVoteClosed(match);
  const locked = closed || deleting;
  const people = cap.confirmed.map((id) => ({ id, name: members.find((m) => m.id === id)?.displayName ?? '' }));
  const hasVenue = !!match.location && !match.location_pending;
  const weather = typeof forecast === 'object' ? forecast : null;
  const rainy = isAdmin && shouldSuggestIndoor({ weather, isOutdoor: hasVenue && !match.place_category?.includes('실내'), daysUntil: daysUntil(match.match_date) });
  const rainDecision = rainDecisions.get(match.id);

  // 전환 전에 그려진 버튼이 늦게 눌려도 다른 팀 경기로는 들어가지 않는다
  const go = (screen: string) => {
    setMenuOpen(false);
    if (isActiveTeamMatch(match.id)) navigation.navigate(screen, { matchId: match.id });
  };

  const cancelMatch = () => {
    setMenuOpen(false);
    if (!isActiveTeamMatch(match.id)) return;
    const message = `이 경기를 취소하시겠어요? 투표/정산/분배 기록도 함께 삭제됩니다.\n${isMatchOver(match, Date.now()) ? '끝난 경기라 알림은 보내지 않아요.' : '팀원 모두에게 취소 알림을 보내요.'}`;
    // 확인 창이 떠 있는 사이 팀을 바꿀 수 있으니 확인 뒤에 다시 검사
    const confirmed = () => lock.run('cancel', async () => {
      if (!isActiveTeamMatch(match.id)) return;
      setDeleting(true); // 성공하면 화면이 닫힐 때까지 켜 둔다
      if (await deleteMatch(match.id)) {
        navigation.goBack();
        showToast({ message: '경기를 취소했어요' });
      } else {
        setDeleting(false);
        showToast({ message: '경기를 취소하지 못했어요. 다시 시도해 주세요' });
      }
    });
    if (Platform.OS === 'web') {
      if (window.confirm(message)) void confirmed();
      return;
    }
    Alert.alert('경기 취소', message, [
      { text: '아니오', style: 'cancel' },
      { text: '취소하기', style: 'destructive', onPress: () => void confirmed() },
    ]);
  };

  const decideRain = (decision: 'keep' | 'indoor') => {
    if (!isActiveTeamMatch(match.id)) return;
    rainDecisions.set(match.id, decision);
    redraw((n) => n + 1);
    const body = decision === 'indoor' ? `${when.monthDay} 경기 장소가 실내구장으로 변경될 예정이에요` : `${when.monthDay} 경기는 예정대로 진행돼요`;
    notifyTeam(activeTeam.team.id, `${activeTeam.team.name} 우천 안내`, body, myUserId, undefined, 'Attendance')
      .then((r) => showToast({ message: notifyMessage(r), duration: 4000 }))
      .catch(() => {
        rainDecisions.delete(match.id);
        redraw((n) => n + 1);
        showToast({ message: '알림을 보내지 못했어요. 다시 눌러 주세요' });
      });
  };

  const weatherText = weather
    ? [weatherSummary(weather)!.text, rainChance(weather, match.match_date)].filter(Boolean).join(' · ')
    : { none: '', early: '경기 10일 전부터 예보를 볼 수 있어요', loading: '예보를 불러오고 있어요', failed: '지금은 예보를 볼 수 없어요' }[forecast as string];
  const recorded = recordedHere(booking, match);
  const bookingText = !booking
    ? visitOf(visit, match) ? '예약했다면 눌러서 기록해 주세요' : '대관비를 적어 두면 정산에 자동으로 들어가요'
    : [
        recorded ? '' : `'${booking.venue_name}' 기록이에요`,
        `대관비 ${booking.fee.toLocaleString()}원`,
        // 정산에 들어간 구장비는 팀장만 조회한다
        !isAdmin ? '' : !settlement
          ? '정산 만들 때 들어가요'
          : settlement.bookingFee === booking.fee
            ? '정산에 반영됨'
            : settlement.bookingFee == null
              ? '정산에 연결 안 됨'
              : `입금이 시작돼 정산은 ${settlement.bookingFee.toLocaleString()}원 그대로`,
      ].filter(Boolean).join(' · ');

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="경기 상세" onBack={navigation.goBack} right={isAdmin ? <IconButton icon="ellipsis" label="경기 관리" onPress={() => isActiveTeamMatch(match.id) && setMenuOpen(true)} /> : undefined} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ForestSurface>
          <View style={styles.top}>
            <View style={styles.stamp}><Text style={styles.stampText}>{type}</Text></View>
            <Text style={styles.date}>{when.date}</Text>
          </View>
          <Text style={styles.time} maxFontSizeMultiplier={1.2}>{when.time}</Text>
          <View style={styles.place}>
            <View style={styles.pin}><Icon name="map-pin" size={16} color={colors.text} /></View>
            <Text style={styles.placeText}>{match.location || '장소 미정'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.count}>
            <View style={styles.countText} accessible accessibilityLiveRegion="polite" accessibilityLabel={`참석 ${cap.attendCount}명, 정원 ${match.capacity}명${locked ? ', 투표 마감' : ''}`}>
              <Text style={styles.countLabel}>참석</Text>
              <Text style={styles.countNum}>{cap.attendCount}<Text style={styles.countTotal}> / {match.capacity}명{locked ? ' · 투표 마감' : ''}</Text></Text>
            </View>
            <AvatarStack people={people} max={locked ? 2 : 4} />
          </View>
          <SeatProgress match={match} memberCount={members.length} />
          {closed ? (
            <Text style={styles.mine}>{myVote ? `내 응답 · ${cap.myWaitPosition > 0 ? `대기 ${cap.myWaitPosition}번` : VOTE[myVote]}` : '이 경기에는 응답하지 않았어요'}</Text>
          ) : (
            <VoteButtons solid myVote={myVote} attendLabel={attendButtonLabel(cap, myVote)} waiting={cap.myWaitPosition > 0} disabled={locked} onVote={(status) => voteWithToast(match.id, status)} />
          )}
        </ForestSurface>

        <SectionTitle title="경기 안내" action="참석 명단" onAction={() => go('Roster')} />
        <ListGroup>
          <ListRow icon="alarm-clock" title="투표 마감" sub={voteDeadlineText(match)} />
          {forecast !== 'none' && <ListRow icon="cloud-sun" title="날씨" sub={weatherText} />}
          {hasVenue ? (
            <ListRow icon="map-pin" title="구장 정보" sub={match.location!} onPress={() => setVenueOpen(true)} />
          ) : (
            <ListRow icon="map-pin" title="구장 정보" sub={isAdmin ? '장소 미정 · 눌러서 구장을 정해 주세요' : '아직 정해지지 않았어요'} onPress={isAdmin ? () => go('MatchForm') : undefined} />
          )}
          {(isAdmin || booking) && <ListRow icon="calendar-check" title="구장 예약" sub={bookingText} onPress={isAdmin ? () => go('Booking') : undefined} />}
          {recorded && !!booking?.booking_url && <ListRow icon="link" title="예약 페이지 열기" sub="구장 예약 사이트로 나가요" onPress={() => openBookingUrl(booking.booking_url)} />}
        </ListGroup>

        {known && notice && (
          <>
            <SectionTitle title="팀 공지" />
            <ListGroup>
              <ListRow icon="megaphone" title={notice.title} onPress={() => navigation.navigate('Announcement', { id: notice.id })} />
            </ListGroup>
          </>
        )}
        {known && canOpenMatchday(match, Date.now()) && (
          // 투표를 받는 동안의 주 버튼은 위의 참석이다
          <PrimaryButton quiet={!locked} icon="timer" label={live ? '진행 중인 경기로 돌아가기' : '매치데이 열기'} onPress={() => isActiveTeamMatch(match.id) && navigation.popTo('Main', { screen: 'Matchday', params: { matchId: match.id } })} style={styles.matchday} />
        )}
        {/* 날씨는 늦게 온다. 누르면 바로 팀 전체에 알리는 버튼이라, 다른 버튼 자리에 끼어들지 않게 맨 아래에 둔다 */}
        {rainy && (
          <View style={styles.rain}>
            <Text style={styles.rainTitle}>경기 시간에 비나 눈 예보가 있어요</Text>
            {rainDecision ? (
              <Text style={styles.rainText}>{rainDecision === 'indoor' ? '실내구장으로 바꾼다고 알렸어요. 구장을 정하면 경기 수정에서 바꿔 주세요.' : '예정대로 진행한다고 알렸어요.'}</Text>
            ) : (
              <>
              <Text style={styles.rainText}>고르면 팀원 전체에게 알림으로 알려요.</Text>
              <View style={styles.rainRow}>
                {([['keep', '그대로 진행'], ['indoor', '실내로 변경']] as const).map(([key, label]) => (
                  <Pressable key={key} onPress={() => decideRain(key)} accessibilityRole="button" accessibilityHint="팀원 전체에게 알림을 보내요" style={styles.rainButton}>
                    <Text style={styles.rainButtonText}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              </>
            )}
          </View>
        )}
      </ScrollView>

      {hasVenue && <VenueInfoSheet match={match} capacity={match.capacity} visible={venueOpen} onClose={() => setVenueOpen(false)} onRecord={isAdmin ? () => go('Booking') : undefined} />}
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title="경기 관리">
        <Text style={styles.menuHint}>{when.date} {when.time} · {type}</Text>
        <ListGroup plain>
          <ListRow icon="pencil" tile={false} title="경기 수정" onPress={() => go('MatchForm')} />
          <ListRow icon="calendar-check" tile={false} title="구장 예약 기록" onPress={() => go('Booking')} />
          <ListRow icon="users" tile={false} title="참석자 보기" onPress={() => go('Roster')} />
        </ListGroup>
        <View style={styles.menuLine} />
        <Pressable onPress={cancelMatch} accessibilityRole="button" style={styles.danger}><Text style={styles.dangerText}>경기 취소</Text></Pressable>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { paddingHorizontal: size.inset, paddingBottom: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  stamp: { flexShrink: 1, backgroundColor: colors.fillMuted, borderRadius: 6, paddingHorizontal: 8 },
  stampText: { color: colors.text, fontSize: 12, lineHeight: 24, fontWeight: '800', fontStyle: 'italic' },
  date: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  time: { alignSelf: 'flex-start', marginTop: 16, paddingRight: 8, color: colors.text, fontSize: 40, lineHeight: 40, fontWeight: '800', letterSpacing: -2.4, ...font.num },
  place: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  pin: { height: 24, justifyContent: 'center' },
  placeText: { flexShrink: 1, color: colors.text, ...font.body, lineHeight: 24 },
  divider: { height: 1, marginTop: 16, backgroundColor: '#ffffff1b' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  countText: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  countLabel: { color: colors.text, fontSize: 14, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  countNum: { color: colors.green, fontSize: 18, lineHeight: 32, fontWeight: '800', ...font.num },
  countTotal: { color: colors.textBody, fontSize: 13, fontWeight: '500', ...font.num },
  mine: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  rain: { marginTop: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  rainTitle: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  rainText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  rainRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  rainButton: { flex: 1, minHeight: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.modalRaised },
  rainButtonText: { color: colors.text, ...font.button, lineHeight: 24 },
  matchday: { marginTop: 16 },
  menuHint: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24, marginBottom: 8 },
  menuLine: { height: 1, backgroundColor: colors.border, marginTop: 8, marginBottom: 16 },
  danger: { alignSelf: 'center', minHeight: 48, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  dangerText: { color: colors.danger, ...font.button, lineHeight: 24 },
});
