// src/features/home/screens/HomeScreen.tsx — Kickday 시안 20(팀장)·21(팀원)·22(첫 경기)·23(오류)·24(로딩)·26(참석 후)·90(구장 정보)
// 값: docs/kickday-kit/web/theme.css. 데이터·투표 규칙은 attendanceStore·resolveCapacity·voteWithToast 그대로 쓴다.
import { useEffect, useMemo, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions, type ImageStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Appear } from '../../../components/Appear';
import { AvatarStack } from '../../../components/Avatar';
import { EmptyState } from '../../../components/EmptyState';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { Pulse, Skeleton, SkeletonCards } from '../../../components/Skeleton';
import { StatusNote } from '../../../components/StatusNote';
import { TabHeader } from '../../../components/TabHeader';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { useOnline } from '../../../lib/online';
import { useRefresh } from '../../../lib/useRefresh';
import { sportOf } from '../../../lib/sport';
import { EvenIcon, Icon, type IconName } from '../../../kickday/Icon';
import { colors, font, raised, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import { voteWithToast } from '../../attendance/voteToast';
import { useTeamStore } from '../../team/stores/teamStore';
import { isActiveTeamMatch, useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { useHidden } from '../../../lib/deferredDelete';
import { usePollsStore } from '../../polls/stores/pollsStore';
import { fetchMatchWeather } from '../../attendance/services/weatherService';
import { rainChance } from '../../attendance/utils/matchWeather';
import { VoteButtons } from '../../attendance/components/VoteButtons';
import { ScheduleRow, matchTypeChip } from '../../attendance/components/ScheduleRow';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { attendButtonLabel, resolveCapacity } from '../../attendance/utils/capacity';
import { daysUntil, isVoteClosed, matchWhen } from '../../attendance/utils/matchWhen';
import { SavedScheduleScreen } from '../../offline/SavedScheduleScreen';
import { useLiveMatch } from '../../matchday/useLiveMatch';
import { openMatches } from '../../discover/openMatchService';
import { homeScroll, targets } from '../../tour/tourStore';
import { useHomeTour } from '../../tour/useHomeTour';
import { VenueInfoSheet } from '../components/VenueInfoSheet';

const art = { ball: require('../../../kickday/assets/ball.png'), venue: require('../../../kickday/assets/venue.png') };

const NEXT_MATCH_GRACE_MS = 3 * 60 * 60 * 1000;

// 세 글자 한글 이름이고 첫 글자가 흔한 성이면 이름만 부른다(김범준 → 범준). 별명·외자·복성은 그대로 둔다.
const SURNAMES = '김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진지엄채원천방공현함변염여추';
const givenName = (name: string) => (/^[가-힣]{3}$/.test(name) && SURNAMES.includes(name[0]) ? name.slice(1) : name);

export function ddayLabel(iso: string) {
  const d = daysUntil(iso);
  return d === 0 ? 'TODAY' : d > 0 ? `D-${d}` : `D+${-d}`;
}

/** 다음 경기의 '비 올 확률 60%'. 값이 없거나 못 읽었으면 null — 문구 판단은 경기 상세와 같은 rainChance */
function useRainChance(match: MatchWithVotes | null) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    setText(null);
    if (match?.latitude == null || match.longitude == null) return;
    const hours = (Date.parse(match.match_date) - Date.now()) / 3_600_000;
    if (hours > 240 || hours < -3) return;
    let cancelled = false;
    fetchMatchWeather(match.latitude, match.longitude, match.match_date)
      .then((weather) => !cancelled && setText(rainChance(weather, match.match_date)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match?.id, match?.latitude, match?.longitude, match?.match_date]);
  return text;
}

/** .tinyball — 공 그림을 글자 크기 원으로 확대·흑백 */
function TinyBall({ size: s }: { size: number }) {
  return (
    <View style={{ width: s, height: s, borderRadius: s / 2, overflow: 'hidden', transform: [{ translateY: s * 0.14 }] }}>
      <Image
        source={art.ball}
        accessible={false}
        style={{ position: 'absolute', width: s * 1.85, height: (s * 1.85 * 544) / 624, left: -s * 0.425, top: -s * 0.32, filter: 'grayscale(1)' } as never}
      />
    </View>
  );
}

/** 시안 24 — 카드 224, 줄 높이·사이는 시안 PNG 에서 잰 값 */
function HeroSkeleton() {
  return (
    <View style={styles.skeleton} accessibilityRole="progressbar" accessibilityLabel="다음 경기를 불러오고 있어요">
      <Pulse>
        <Skeleton width="40%" height={12} />
        <Skeleton width="60%" height={45} style={styles.skTime} />
        <Skeleton width="75%" height={12} />
        <View style={styles.skLine} />
        <Skeleton height={43} round={13} />
      </Pulse>
      <Text style={styles.skText}>다음 경기를 불러오고 있어요</Text>
    </View>
  );
}

export function HomeScreen({ navigation }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);

  const matches = useAttendanceStore((s) => s.matches);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const matchesLoaded = useAttendanceStore((s) => s.loaded);
  const matchesError = useAttendanceStore((s) => s.error);

  const current = useSettlementStore((s) => s.current);
  const duesLoaded = useSettlementStore((s) => s.loaded);
  const noticesLoaded = useAnnouncementsStore((s) => s.loaded);
  const pollsLoaded = usePollsStore((s) => s.loaded);
  const loadSettlements = useSettlementStore((s) => s.load);
  const announcements = useAnnouncementsStore((s) => s.announcements);
  const loadAnnouncements = useAnnouncementsStore((s) => s.loadAnnouncements);
  const polls = usePollsStore((s) => s.polls);
  const hidden = useHidden((s) => s.ids);
  const loadPolls = usePollsStore((s) => s.loadPolls);
  const { width } = useWindowDimensions();

  // 시안의 시각 글자는 화면 폭을 따라 커진다 (theme.css clamp(45px, 폭 15%, 58px)). 52 = 360 폭에서 시안 PNG 와 같은 높이가 되는 크기
  const timeSize = Math.min(56, Math.max(45, (width * 52) / 360));

  const live = useLiveMatch();
  const [venueOpen, setVenueOpen] = useState(false);
  const loadAll = () =>
    activeTeam
      ? Promise.all([loadMatches(), loadMembers(), loadSettlements(activeTeam.team.id, activeTeam.membershipId), loadAnnouncements(), loadPolls()])
      : Promise.resolve();
  const { refreshing, onRefresh } = useRefresh(loadAll);

  // 끊겼다가 다시 연결되면 저장된 일정 대신 새 자료로
  const online = useOnline((s) => s.online);
  useEffect(() => {
    if (online) loadAll();
  }, [activeTeam?.team.id, online]);

  const [next = null, ...upcoming] = useMemo(() => {
    const now = Date.now();
    return matches
      .filter((m) => new Date(m.match_date).getTime() >= now - NEXT_MATCH_GRACE_MS)
      .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime());
  }, [matches]);
  const rain = useRainChance(next);
  // 처음 안내는 짚을 버튼이 다 놓인 뒤에 — 늦게 온 배너와 소식이 버튼을 밀지 않을 때
  const ready = !!activeTeam && online && matchesLoaded && !(matchesError && matches.length === 0);
  useHomeTour(!ready ? null : !next ? 'empty' : !(noticesLoaded && duesLoaded && pollsLoaded) ? null : isVoteClosed(next) ? 'closed' : 'match');

  // 모든 훅 호출 뒤에 둬야 한다 (팀 이탈 등으로 activeTeam이 null이 되어도 훅 순서가 바뀌지 않게)
  if (!activeTeam) return null;
  if (!online) return <SavedScheduleScreen teamId={activeTeam.team.id} />;

  const isAdmin = activeTeam.role === 'admin';
  const capacity = next?.capacity ?? sportOf(activeTeam.team).capacity;
  // 일정 화면과 같은 규칙: 정원을 넘긴 참석자는 대기로 빠진다
  const cap = next ? resolveCapacity(next.votes, capacity, members.length, activeTeam.membershipId) : null;
  const myVote = next?.votes.find((v) => v.team_member_id === activeTeam.membershipId)?.status ?? null;
  const me = members.find((m) => m.id === activeTeam.membershipId);
  const locked = !!next && isVoteClosed(next);
  // 아직 안 눌렀고 오늘·내일 닫히면 참석 수 옆에 짧게 알린다 (정확한 시각은 경기 상세)
  const closing = next?.vote_deadline && !locked && !myVote ? ['오늘 마감', '내일 마감'][daysUntil(next.vote_deadline)] : undefined;
  const voteNote = locked ? '투표 마감' : closing;
  const people = (cap?.confirmed ?? []).map((id) => ({ id, name: members.find((m) => m.id === id)?.displayName ?? '' }));
  // 참석했고 구장이 정해졌을 때만 공 대신 코트 (README: 장소가 비었거나 미정이면 공 유지)
  const showVenue = myVote === 'attend' && !!next?.location && !next.location_pending;

  const showLoading = !matchesLoaded && matches.length === 0;
  const showError = !showLoading && !!matchesError && matches.length === 0;
  const showEmpty = !showLoading && !showError && !next;

  const myShare = current?.shares.find((s) => s.isMe && !s.paid && !s.markedPaid) ?? null;
  const toConfirm = current?.shares.filter((s) => s.markedPaid && !s.paid).length ?? 0;
  const topNotice = announcements[0] ?? null;

  // 배너와 소식은 늦게 온다. 다 알기 전에는 그 아래를 그리지 않는다 — 나중에 끼어들어 누르려던 버튼을 밀지 않게(못 읽어도 loaded 는 켜진다)
  const newsKnown = noticesLoaded && duesLoaded;
  const belowBanner = isAdmin || (noticesLoaded && (!!topNotice || duesLoaded));

  const banner: { icon: IconName; title: string; sub: string; go: () => void } | null = isAdmin
    ? { icon: 'users-round', title: '지금, 함께할 팀원을 모집해보세요!', sub: '모집 글을 써서 다른 앱으로 보내요.', go: () => navigation.navigate('Hiring') }
    : topNotice
      ? { icon: 'megaphone', title: topNotice.title, sub: '팀 공지 확인하기', go: () => navigation.navigate('Announcement', { id: topNotice.id }) }
      : myShare
        ? { icon: 'wallet', title: `${current?.memo || '회비'} · ${myShare.amount.toLocaleString()}원`, sub: '내 납부 상태 보기', go: () => navigation.navigate('Settlement') }
        : null;

  const hello = (
    <Text style={styles.hello}>
      {me ? `${givenName(me.displayName)}님,` : '안녕하세요,'}{'\n'}오늘도 <GradientText>{`${sportOf(activeTeam.team).label} 한 게임`}</GradientText> 어때요? <TinyBall size={21} />
    </Text>
  );

  // 배너에 이미 나온 소식은 아래 '팀 소식'에 또 쓰지 않는다
  const news = (inBanner?: { notice: boolean; share: boolean }) => {
    const notice = announcements[inBanner?.notice ? 1 : 0];
    // 시안 23·24 에는 정산·공지 두 줄뿐이라 투표는 본 화면에서만
    const poll = inBanner && polls.find((p) => !hidden.includes(p.id) && (!p.deadline || Date.parse(p.deadline) > Date.now()));
    return [
      current && (isAdmin || (myShare && !inBanner?.share)) && (
        <ListRow
          key="dues"
          icon="wallet"
          title={isAdmin
            ? <>{current.memo || '회비'} {toConfirm > 0 ? <>입금 확인 <Text style={styles.mint}>{toConfirm}건</Text></> : '정산 현황'}</>
            : `${current.memo || '회비'} · ${myShare!.amount.toLocaleString()}원`}
          onPress={() => navigation.navigate('Settlement')}
        />
      ),
      notice && <ListRow key="notice" icon="megaphone" title={notice.title} onPress={() => navigation.navigate('Announcement', { id: notice.id })} />,
      poll && <ListRow key="poll" icon="circle-check" title={poll.question} sub={`투표 진행 중 · ${poll.responses.length}명 참여`} onPress={() => navigation.navigate('Announcements', { poll: poll.id })} />,
    ].filter(Boolean);
  };

  const lastNews = newsKnown && pollsLoaded ? news({ notice: !isAdmin && !!topNotice, share: !isAdmin && !topNotice && !!myShare }) : [];

  // 시안 23·24 아래쪽 — 경기를 못 불러와도 다른 소식과 화면으로는 갈 수 있다
  const newsAndLinks = (
    <>
      <SectionTitle title="팀 소식" action="전체 보기" onAction={() => navigation.navigate('Notifications')} />
      {!newsKnown ? <SkeletonCards count={1} /> : (
        <>
          <ListGroup>
            {news()}
            {!topNotice && <ListRow icon="megaphone" title="아직 올라온 공지가 없어요" />}
          </ListGroup>
          <SectionTitle title="바로가기" />
          <ListGroup>
            <ListRow icon="calendar-days" title="월간 일정" onPress={() => navigation.navigate('Attendance')} />
            <ListRow icon="users" title="팀 멤버" onPress={() => navigation.navigate('Members')} />
          </ListGroup>
        </>
      )}
    </>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <TabHeader title="홈" brand onTeamPress={showLoading || showError ? () => navigation.navigate('Team') : undefined} />
      <ScrollView
        ref={homeScroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}
      >
        {showLoading && (
          <>
            <HeroSkeleton />
            {newsAndLinks}
          </>
        )}

        {showError && (
          <>
            <View style={styles.card}>
              <EmptyState icon="cloud-off" title="경기를 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" actionIcon="refresh-cw" onAction={loadAll} />
            </View>
            {newsAndLinks}
          </>
        )}

        {showEmpty && (
          <>
            <Appear index={0} style={styles.emptyTop}>
              <EmptyState
                large
                art={<Image source={art.venue} accessible={false} resizeMode="contain" style={styles.emptyArt as ImageStyle} />}
                title={!isAdmin ? '아직 잡힌 경기가 없어요' : matches.length === 0 ? '첫 경기를 잡아 볼까요?' : '다음 경기를 잡아 볼까요?'}
                subtitle={isAdmin ? '시간만 정해도 참석 투표를 시작할 수 있어요.\n구장은 나중에 골라도 돼요.' : '팀장이 경기를 만들면\n여기서 바로 참석 투표를 할 수 있어요.'}
                actionLabel={isAdmin ? '경기 만들기' : undefined}
                actionIcon="plus"
                onAction={() => navigation.navigate('MatchForm')}
                spotRef={targets.attend}
              />
            </Appear>
            {isAdmin && <Appear index={1}>
              <SectionTitle title="팀 준비" />
              <ListGroup>
                <ListRow icon="user-plus" title="팀원 초대" sub="초대 코드를 전달해 보세요." onPress={() => navigation.navigate('Team')} />
                <ListRow icon="shield" title="팀 설정" sub="팀 이름과 지역을 확인해 보세요." onPress={() => navigation.navigate('TeamSettings')} />
                <ListRow icon="calendar-days" title="정기 경기" sub="매주 같은 시간에 반복해요." onPress={() => navigation.navigate('MatchForm', { repeat: true })} />
              </ListGroup>
            </Appear>}
          </>
        )}

        {next && cap && (
          <>
            {/* 로딩(시안 24)에는 인사말이 없어 카드가 아래로 옮겨 간다 — 새 자리에서 다른 카드처럼 떠오르게 해 튀어 보이지 않게 */}
            <Appear index={0}>{hello}</Appear>
            {/* 경기 중에 다른 화면을 봐도 돌아갈 수 있게 — 진행 중일 때만 */}
            {live && (
              <Appear index={0} style={styles.live}>
                <ListGroup>
                  <ListRow icon="timer" title={activeTeam.role === 'admin' ? '진행 중인 경기 기록하기' : '진행 중인 경기 보기'} sub={live.line ?? '지금 경기가 진행 중이에요'} onPress={() => navigation.navigate('Matchday')} />
                </ListGroup>
              </Appear>
            )}
            <Appear index={0}><ForestSurface kind="hero">
              {showVenue ? (
                <Pressable onPress={() => setVenueOpen(true)} accessibilityRole="button" accessibilityLabel="구장 정보 보기" style={styles.venueBtn}>
                  <Image source={art.venue} accessible={false} resizeMode="contain" style={styles.venueArt as ImageStyle} />
                  <View style={styles.venueLabel}>
                    <Text style={styles.venueText}>구장 정보</Text>
                    <Icon name="chevron-right" size={14} color={colors.text} />
                  </View>
                </Pressable>
              ) : (
                <View pointerEvents="none" style={styles.ball}><Image source={art.ball} accessible={false} resizeMode="contain" style={styles.fill as ImageStyle} /></View>
              )}
              <Pressable onPress={() => navigation.navigate('MatchDetail', { matchId: next.id })} accessibilityRole="button" accessibilityHint="경기 상세 열기" scaleOnPress={false} style={styles.heroTap}>
                <View style={styles.topRow}>
                  <View style={styles.dday}><Text style={styles.ddayText}>{ddayLabel(next.match_date)}</Text></View>
                  <Text style={styles.date}>{matchWhen(next.match_date).date}</Text>
                  <Text style={styles.kind}>{matchTypeChip(next).label}</Text>
                </View>
                <Text style={[styles.time, { fontSize: timeSize, lineHeight: Math.round(timeSize * 1.08), letterSpacing: timeSize * -0.09 }]} maxFontSizeMultiplier={1.2}>{matchWhen(next.match_date).time}</Text>
                <View style={styles.whereRow}>
                  <View style={styles.pin}><Icon name="map-pin" size={16} color={colors.text} /></View>
                  <Text style={styles.where}>{next.location || '장소 미정'}</Text>
                </View>
                {rain && <Text style={styles.rain} maxFontSizeMultiplier={1.3}>{rain}</Text>}
              </Pressable>
              <View style={styles.divider} />
              <View style={styles.attRow}>
                <View style={styles.attCounts} accessible accessibilityLiveRegion="polite" accessibilityLabel={`참석 ${cap.attendCount}명, 정원 ${capacity}명${voteNote ? `, 투표 ${voteNote.replace('투표 ', '')}` : ''}`}>
                  <Text style={styles.attLabel}>참석</Text>
                  <Text style={styles.attCount}>{cap.attendCount}<Text style={styles.attTotal}> / {capacity}명{voteNote ? ` · ${voteNote}` : ''}</Text></Text>
                </View>
                <AvatarStack people={people} max={voteNote && width < 350 ? 2 : 4} />
              </View>
              <VoteButtons
                myVote={myVote}
                attendLabel={attendButtonLabel(cap, myVote)}
                waiting={cap.myWaitPosition > 0}
                disabled={locked}
                attendRef={targets.attend}
                onVote={(status) => voteWithToast(next.id, status, status === 'attend')}
              />
            </ForestSurface></Appear>
            {myVote === 'attend' && (
              <View style={styles.note}>
                <StatusNote
                  text={cap.myWaitPosition > 0
                    ? `대기 ${cap.myWaitPosition}번으로 저장했어요. 자리가 나면 참석으로 바뀌어요.`
                    : `참석으로 저장했어요.${showVenue ? ' 코트를 누르면 구장 정보를 볼 수 있어요.' : ''}`}
                />
              </View>
            )}

            <Appear index={0} style={styles.quick}>
              {(
                [
                  // 탭과 같은 곳으로 가면 탭과 같은 그림을 쓴다. 공개 경기 서버가 생기기 전에는 찾을 경기가 없어 내 참여 경기로 보낸다
                  openMatches.ready ? ['search', '경기 찾기', () => navigation.navigate('Discover')] : ['shirt', '내 경기', () => navigation.navigate('Discover', { tab: 'mine' })],
                  ['users', '팀 관리', () => navigation.navigate(isAdmin ? 'Club' : 'Team')],
                  ['wallet', '정산', () => navigation.navigate(isAdmin ? 'Costs' : 'Settlement'), targets.settle],
                  ['calendar-days', '일정', () => navigation.navigate('Attendance'), targets.schedule],
                ] as [IconName, string, () => void, (typeof targets)['settle']?][]
              ).map(([icon, label, go, spot]) => (
                <Pressable key={label} ref={spot} style={styles.quickTile} onPress={go} accessibilityRole="button">
                  <EvenIcon name={icon} box={24} color={colors.green} />
                  <Text style={styles.quickText}>{label}</Text>
                </Pressable>
              ))}
            </Appear>

            {belowBanner && banner && (
              <Appear index={1}>
                <Pressable style={styles.cta} onPress={banner.go} accessibilityRole="button">
                  <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
                    <Defs>
                      <LinearGradient id="ctaLin" x1="0" y1="0" x2="1" y2="1">
                        <Stop offset="0" stopColor="#22312e" />
                        <Stop offset="1" stopColor="#1b2124" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#ctaLin)" />
                  </Svg>
                  {/* 배경 SVG 위로 올라오게 View 로 감싼다 (웹은 위치가 정해진 요소가 위) */}
                  <View><Icon name={banner.icon} size={29} color={colors.iconTint} /></View>
                  <View style={styles.ctaBody}>
                    <Text style={styles.ctaTitle} numberOfLines={2}>{banner.title}</Text>
                    <Text style={styles.ctaSub}>{banner.sub}</Text>
                  </View>
                  <View><Icon name="chevron-right" size={16} color={colors.text} /></View>
                </Pressable>
              </Appear>
            )}

            {belowBanner && <Appear index={2} style={styles.links}>
              {(
                [
                  ['timer', '매치데이', () => navigation.navigate('Matchday'), targets.split],
                  ['users', '참석 명단', () => navigation.navigate('Roster', { matchId: next.id })],
                  ['megaphone', '공지', () => navigation.navigate('Announcements')],
                ] as [IconName, string, () => void, (typeof targets)['split']?][]
              ).map(([icon, label, go, spot]) => (
                <Pressable key={label} ref={spot} style={styles.link} onPress={go} accessibilityRole="button">
                  <Icon name={icon} size={15} color={LINK} />
                  <Text style={styles.linkText}>{label}</Text>
                </Pressable>
              ))}
            </Appear>}

            {/* 시안에는 없는 아래쪽 — 실제 자료가 있을 때만 (CEO 결정: 빈 곳은 운영에 필요한 내용으로) */}
            {belowBanner && upcoming.length > 0 && (
              <>
                <SectionTitle title="이후 일정" action="전체 보기" onAction={() => navigation.navigate('Attendance')} />
                {upcoming.slice(0, 2).map((m, i) => (
                  <View key={m.id} style={i > 0 && styles.rowLine}>
                    <ScheduleRow match={m} memberCount={members.length} myId={activeTeam.membershipId} showMonth={new Date(m.match_date).getMonth() !== new Date().getMonth()} onPress={() => navigation.navigate('MatchDetail', { matchId: m.id })} />
                  </View>
                ))}
              </>
            )}
            {lastNews.length > 0 && (
              <>
                <SectionTitle title="팀 소식" action="전체 보기" onAction={() => navigation.navigate('Notifications')} />
                <ListGroup>{lastNews}</ListGroup>
              </>
            )}
          </>
        )}
        <TabBarSpace />
      </ScrollView>
      {next && showVenue && <VenueInfoSheet match={next} capacity={capacity} visible={venueOpen} onClose={() => setVenueOpen(false)} onRecord={isAdmin ? () => isActiveTeamMatch(next.id) && navigation.navigate('Booking', { matchId: next.id }) : undefined} />}
    </SafeAreaView>
  );
}

const LINK = '#c5d3cf';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  mint: { color: colors.green },
  card: { ...raised, backgroundColor: colors.card, borderRadius: 19 },

  live: { marginBottom: 16 },
  hello: { color: colors.text, fontSize: 21, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3, marginTop: 4, marginBottom: 16 },

  // 경기 카드 — 공은 카드 모서리에 붙는다(.proball 47% · 최대 158)
  ball: { position: 'absolute', right: 0, top: 0, width: '47%', maxWidth: 158, aspectRatio: 156 / 136 },
  fill: { width: '100%', height: '100%' },
  venueBtn: { position: 'absolute', top: 20, right: 8, width: '42%', height: 112, zIndex: 1, alignItems: 'center', justifyContent: 'center' },
  venueArt: { width: '98%', height: 80, transform: [{ rotate: '-6deg' }] },
  venueLabel: { flexDirection: 'row', alignItems: 'center' },
  venueText: { color: colors.text, fontSize: 12, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4 },
  heroTap: { alignSelf: 'stretch', paddingBottom: 12 },
  // 긴 상대 팀 이름은 공·코트와 겹치지 않게 다음 줄로
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, minHeight: 24, maxWidth: '64%' },
  dday: { backgroundColor: colors.green, borderRadius: 8, paddingHorizontal: 6 },
  // 날짜(14)와 크기가 달라 밑선을 1 내려 맞춘다
  ddayText: { top: 1, color: colors.onGreen, fontSize: 12, lineHeight: 24, fontWeight: '800', ...font.num },
  date: { color: colors.text, fontSize: 14, lineHeight: 24, fontWeight: '700', letterSpacing: -0.6, ...font.num },
  kind: { top: 1, color: colors.textBody, fontSize: 12, lineHeight: 24, fontWeight: '500', letterSpacing: -0.4 },
  time: { color: colors.text, fontWeight: '800', marginTop: 10, paddingRight: 8, /* 좁힌 자간만큼 끝 글자가 잘리지 않게 */ transform: [{ translateX: -2 }, { skewX: '-5deg' }], alignSelf: 'flex-start', ...font.num },
  pin: { height: 24, justifyContent: 'center' },
  whereRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minHeight: 24, maxWidth: '58%', marginTop: 3 },
  where: { color: colors.textBody, fontSize: 13, lineHeight: 24, fontWeight: '500', letterSpacing: -0.6, flexShrink: 1 },
  // 공·코트 아래 빈 곳. 늦게 와도 아래 투표 버튼을 밀지 않게 자리를 차지하지 않는다
  rain: { position: 'absolute', right: 0, bottom: 2, maxWidth: '42%', textAlign: 'right', color: colors.textBody, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: -0.4, ...font.num },
  divider: { height: 1, backgroundColor: '#ffffff1b' },
  attRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 51 },
  attCounts: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  attLabel: { color: colors.text, fontSize: 14, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  attCount: { color: colors.green, fontSize: 18, lineHeight: 32, fontWeight: '800', ...font.num },
  attTotal: { color: colors.textBody, fontSize: 13, fontWeight: '500', ...font.num },
  note: { marginTop: 12 },

  skeleton: { ...raised, backgroundColor: colors.card, borderRadius: 23, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12 },
  skTime: { marginTop: 18, marginBottom: 10 },
  skLine: { height: 1, backgroundColor: colors.border, marginVertical: 14 },
  skText: { color: colors.textMuted, ...font.sub, lineHeight: 16, marginTop: 13 },

  emptyTop: { flexGrow: 1, justifyContent: 'center', marginHorizontal: -16 },
  emptyArt: { width: 266, maxWidth: '89%', height: 136, marginBottom: 16 },

  quick: { flexDirection: 'row', gap: 9, marginTop: 16, marginBottom: 14 },
  quickTile: { ...raised, flex: 1, minHeight: 81, borderRadius: 14, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 8 },
  quickText: { color: colors.text, fontSize: 13, lineHeight: 16, fontWeight: '600', letterSpacing: -0.5 },

  cta: { minHeight: 69, borderRadius: 16, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, gap: 6, borderWidth: 1, borderColor: raised.borderColor },
  ctaBody: { flex: 1, minWidth: 0 },
  ctaTitle: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  ctaSub: { color: '#c2cfca', fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: -0.4 },

  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  links: { flexDirection: 'row', justifyContent: 'space-evenly', marginTop: 13 },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8 },
  linkText: { color: LINK, fontSize: 12, lineHeight: 24, fontWeight: '500', letterSpacing: -0.4 },
});
