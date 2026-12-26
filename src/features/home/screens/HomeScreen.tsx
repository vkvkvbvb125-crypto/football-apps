// src/features/home/screens/HomeScreen.tsx — Kickday 시안 20(팀장)·21(팀원)·22(첫 경기)·23(오류)·24(로딩)·26(참석 후)·90(구장 정보)
// 값: docs/kickday-kit/web/theme.css. 데이터·투표 규칙은 attendanceStore·resolveCapacity·voteWithToast 그대로 쓴다.
import { useEffect, useMemo, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View, type ImageStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useHandoff } from '../../../lib/handoff';
import { Appear, SkipAppear } from '../../../components/Appear';
import { EmptyState } from '../../../components/EmptyState';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ProgressBar } from '../../../components/ProgressBar';
import { Pulse, Skeleton, SkeletonCards } from '../../../components/Skeleton';
import { StatusNote } from '../../../components/StatusNote';
import { TabHeader } from '../../../components/TabHeader';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { useOnline } from '../../../lib/online';
import { useRefresh } from '../../../lib/useRefresh';
import { sportOf } from '../../../lib/sport';
import { EvenIcon, Icon, type IconName } from '../../../kickday/Icon';
import { alpha, colors, font, radius, raised, size } from '../../../theme';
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
import { MyAnswer } from '../../attendance/components/MyAnswer';
import { SeatProgress } from '../../attendance/components/SeatProgress';
import { VoteButtons } from '../../attendance/components/VoteButtons';
import { ScheduleRow, matchTypeChip } from '../../attendance/components/ScheduleRow';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { attendButtonLabel, resolveCapacity } from '../../attendance/utils/capacity';
import { isVoteClosed } from '../../attendance/utils/matchWhen';
import { SavedScheduleScreen } from '../../offline/SavedScheduleScreen';
import { useLiveMatch } from '../../matchday/useLiveMatch';
import { openMatches } from '../../discover/openMatchService';
import { homeScroll, targets } from '../../tour/tourStore';
import { useHomeTour } from '../../tour/useHomeTour';
import { InviteSheet } from '../../team/components/InviteSheet';
import { MatchHero } from '../components/MatchHero';
import { VenueInfoSheet } from '../components/VenueInfoSheet';

const art = { ball: require('../../../kickday/assets/ball.png'), venue: require('../../../kickday/assets/venue.png') };

const NEXT_MATCH_GRACE_MS = 3 * 60 * 60 * 1000;

// 세 글자 한글 이름이고 첫 글자가 흔한 성이면 이름만 부른다(김범준 → 범준). 별명·외자·복성은 그대로 둔다.
const SURNAMES = '김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진지엄채원천방공현함변염여추';
const givenName = (name: string) => (/^[가-힣]{3}$/.test(name) && SURNAMES.includes(name[0]) ? name.slice(1) : name);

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
        <Skeleton width="44%" height={16} style={styles.skBlock} />
        <Skeleton width="56%" height={56} style={styles.skTime} />
        <Skeleton width="72%" height={12} style={styles.skBlock} />
        <View style={styles.skLine} />
        <Skeleton height={48} round={13} style={styles.skBlock} />
      </Pulse>
      <Text style={styles.skText}>다음 경기를 불러오고 있어요</Text>
    </View>
  );
}

export function HomeScreen({ navigation }: BottomTabScreenProps<any>) {
  // 자료가 늦게 와도 로그인 직후에는 카드가 따로 올라오지 않는다.
  const [fromLogin] = useState(() => useHandoff.getState().active);
  const compact = useWindowDimensions().height <= 680; // 짧은 화면 — 배너 제목이 탭바 위에 보이게 간격을 줄인다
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
  const live = useLiveMatch();
  const [venueOpen, setVenueOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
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
  const people = (cap?.confirmed ?? []).map((id) => ({ id, name: members.find((m) => m.id === id)?.displayName ?? '' }));
  // 참석했고 구장이 정해졌을 때만 공 대신 코트 (README: 장소가 비었거나 미정이면 공 유지)
  const showVenue = myVote === 'attend' && !!next?.location && !next.location_pending;

  const showLoading = !matchesLoaded && matches.length === 0;
  const showError = !showLoading && !!matchesError && matches.length === 0;
  const showEmpty = !showLoading && !showError && !next;
  // 막 만든 팀의 팀장 — 첫 경기까지 남은 일을 센다. 경기를 한 번이라도 만들었으면 보통의 빈 홈이다
  const starting = isAdmin && matches.length === 0;
  const invited = members.length > 1;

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
      <SkipAppear.Provider value={fromLogin}>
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
            <Appear index={0} style={isAdmin ? styles.emptyTop : styles.memberEmpty}>
              <EmptyState
                large
                art={<Image source={art.venue} accessible={false} resizeMode="contain" style={(isAdmin ? styles.emptyArt : styles.memberArt) as ImageStyle} />}
                title={!isAdmin ? '아직 잡힌 경기가 없어요' : matches.length === 0 ? '첫 경기를 잡아 볼까요?' : '다음 경기를 잡아 볼까요?'}
                subtitle={isAdmin ? '시간만 정해도 참석 투표를 시작할 수 있어요.\n구장은 나중에 골라도 돼요.' : '팀장이 경기를 만들면\n여기서 바로 참석 투표를 할 수 있어요.'}
                actionLabel={isAdmin ? '경기 만들기' : undefined}
                actionIcon="plus"
                onAction={() => navigation.navigate('MatchForm')}
                spotRef={targets.attend}
              />
            </Appear>
            {starting && <Appear index={1}>
              <SectionTitle title={`팀 준비 3단계 중 ${invited ? 2 : 1}단계 완료`} />
              <ProgressBar now={invited ? 2 : 1} max={3} />
              <Text style={styles.left}>{invited ? '첫 경기만 만들면 준비가 끝나요.' : '팀원 초대와 첫 경기 만들기가 남았어요.'}</Text>
              <ListGroup>
                <ListRow icon="circle-check" title="팀 만들기" value="완료" />
                <ListRow icon={invited ? 'circle-check' : 'user-plus'} title="팀원 초대" value={invited ? '완료' : '남음'} />
                <ListRow icon="calendar-plus" title="첫 경기 만들기" value="남음" />
              </ListGroup>
              {!invited && <PrimaryButton quiet icon="user-plus" label="이어서 팀원 초대하기" onPress={() => setInviting(true)} style={styles.go} />}
            </Appear>}
            {isAdmin && !starting && <Appear index={1}>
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
            <Appear index={0}><MatchHero
              home
              iso={next.match_date}
              kind={matchTypeChip(next).label}
              place={next.location || '장소 미정'}
              rain={rain}
              going={cap.attendCount}
              capacity={capacity}
              note={locked ? '투표 마감' : undefined}
              seats={<SeatProgress match={next} memberCount={members.length} />}
              people={people}
              onPress={() => navigation.navigate('MatchDetail', { matchId: next.id })}
              onVenue={showVenue ? () => setVenueOpen(true) : undefined}
            >
              {locked ? (
                <MyAnswer myVote={myVote} waitPosition={cap.myWaitPosition} spotRef={targets.attend} />
              ) : (
                <VoteButtons
                  myVote={myVote}
                  attendLabel={attendButtonLabel(cap, myVote)}
                  waiting={cap.myWaitPosition > 0}
                  attendRef={targets.attend}
                  onVote={(status) => voteWithToast(next.id, status, status === 'attend')}
                />
              )}
            </MatchHero></Appear>
            {/* 마감되면 카드의 '내 응답'이 대신한다 */}
            {myVote === 'attend' && !locked && (
              <View style={styles.note}>
                <StatusNote
                  text={cap.myWaitPosition > 0
                    ? `대기 ${cap.myWaitPosition}번이에요. 자리가 나면 참석으로 바뀌어요.`
                    : showVenue ? '참석이에요. 코트를 누르면 구장 정보가 나와요.' : '참석이에요.'}
                />
              </View>
            )}

            <Appear index={0} style={[styles.quick, compact && styles.quickCompact]}>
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
                  <EvenIcon name={icon} box={24} color={colors.text} />
                  <Text style={styles.quickText}>{label}</Text>
                </Pressable>
              ))}
            </Appear>

            {belowBanner && banner && (
              <Appear index={1}>
                <Pressable style={styles.cta} onPress={banner.go} accessibilityRole="button">
                  <Icon name={banner.icon} size={24} color={colors.textBody} />
                  <View style={styles.ctaBody}>
                    <Text style={styles.ctaTitle} numberOfLines={2}>{banner.title}</Text>
                    <Text style={styles.ctaSub}>{banner.sub}</Text>
                  </View>
                  <Icon name="chevron-right" size={16} color={colors.textBody} />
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
                  <Icon name={icon} size={16} color={colors.textMuted} />
                  <Text style={styles.linkText}>{label}</Text>
                  <Icon name="chevron-right" size={14} color={colors.textMuted} />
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
      </SkipAppear.Provider>
      {starting && <InviteSheet visible={inviting} onClose={() => setInviting(false)} />}
      {next && showVenue && <VenueInfoSheet match={next} capacity={capacity} visible={venueOpen} onClose={() => setVenueOpen(false)} onRecord={isAdmin ? () => isActiveTeamMatch(next.id) && navigation.navigate('Booking', { matchId: next.id }) : undefined} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  mint: { color: colors.green },
  card: { ...raised, backgroundColor: colors.cardForest, borderRadius: radius.card },

  live: { marginBottom: 16 },
  hello: { color: colors.text, fontSize: 21, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3, marginTop: 4, marginBottom: 16 },

  note: { marginTop: 12 },

  skeleton: { ...raised, backgroundColor: colors.heroMid, borderColor: colors.heroBorder, borderRadius: radius.hero, padding: 16 },
  skBlock: { backgroundColor: colors.fillMuted },
  skTime: { backgroundColor: alpha(colors.textBody, 0.18), marginTop: 16, marginBottom: 12 },
  skLine: { height: 1, backgroundColor: colors.heroBorder, marginVertical: 16 },
  skText: { color: colors.textBody, ...font.body, lineHeight: 24, marginTop: 16 },

  emptyTop: { flexGrow: 1, justifyContent: 'center', marginHorizontal: -16 },
  memberEmpty: { ...raised, marginVertical: 'auto', borderRadius: radius.hero, backgroundColor: colors.cardForest },
  memberArt: { width: '100%', maxWidth: 360, height: 168, marginBottom: 16 },
  left: { marginVertical: 8, color: colors.textBody, ...font.body, lineHeight: 24 },
  go: { marginTop: 16 },
  emptyArt: { width: 280, maxWidth: '89%', height: 144, marginBottom: 12 },

  quick: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 16 },
  quickCompact: { marginTop: 12, marginBottom: 12 },
  quickTile: { ...raised, flex: 1, minHeight: 72, borderRadius: 14, backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center', gap: 8 },
  quickText: { color: colors.textBody, fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: -0.3 },

  cta: { ...raised, minHeight: 72, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16, gap: 16, backgroundColor: colors.card },
  ctaBody: { flex: 1, minWidth: 0 },
  ctaTitle: { color: colors.text, ...font.cardTitle, fontSize: 16, lineHeight: 24 },
  ctaSub: { color: colors.textBody, fontSize: 13, lineHeight: 20, fontWeight: '500', letterSpacing: -0.4 },

  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', marginTop: 8 },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8 },
  linkText: { color: colors.textBody, fontSize: 13, lineHeight: 24, fontWeight: '500', letterSpacing: -0.4 },
});
