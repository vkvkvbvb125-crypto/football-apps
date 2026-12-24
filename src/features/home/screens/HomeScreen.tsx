// src/features/home/screens/HomeScreen.tsx — Kickday-Kit 시안 20(팀장 홈)·21(팀원 홈)
// 시안: docs/kickday-kit/screens/20.png·21.png, 값: docs/kickday-kit/web/theme.css(.framehead·.hello·.hero·.quick·.ctaWide·.links), native/tokens.ts
// 데이터·투표 규칙은 기존 그대로: attendanceStore(정원·대기 resolveCapacity), voteWithToast, settlementStore, announcementsStore.
import { useEffect, useMemo, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { SkeletonCards } from '../../../components/Skeleton';
import { TabHeader } from '../../../components/TabHeader';
import { useRefresh } from '../../../lib/useRefresh';
import { sportOf } from '../../../lib/sport';
import { Icon, type IconName } from '../../../kickday/Icon';
import { color as c, layout as l } from '../../../kickday/tokens';
import { voteWithToast } from '../../attendance/voteToast';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAuthStore } from '../../auth/stores/authStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { usePollsStore } from '../../polls/stores/pollsStore';
import { notifyTeam } from '../../notifications/services/pushService';
import { fetchMatchWeather, weatherEmoji } from '../../attendance/services/weatherService';
import { RosterSheet, type RosterMember } from '../../attendance/components/RosterSheet';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { attendButtonLabel, resolveCapacity } from '../../attendance/utils/capacity';
import { matchTypeChip } from '../../attendance/components/ScheduleRow';
import type { AttendanceStatus } from '../../../types/database';

const art = { ball: require('../../../kickday/assets/ball.png') };

const NEXT_MATCH_GRACE_MS = 3 * 60 * 60 * 1000;
// 시안 아바타 5벌 (web/prototype.js colors) — [배경, 글자]
const FACE = [['#3c385d', '#cfc3ff'], ['#3b4125', '#def884'], ['#483036', '#ffb6a3'], ['#45324f', '#e3bef7'], ['#273d48', '#aadaef']] as const;
// 시안 버튼 순서: 참석·보류·불참 (tokens.responses) ↔ 기존 상태값
const RESPONSES: [string, AttendanceStatus][] = [['참석', 'attend'], ['보류', 'undecided'], ['불참', 'absent']];
const QUICK_TINT = '#7cdeb9';

function dayDiff(iso: string) {
  const a = new Date(iso);
  a.setHours(0, 0, 0, 0);
  const b = new Date();
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export function ddayLabel(iso: string) {
  const d = dayDiff(iso);
  return d === 0 ? 'TODAY' : d > 0 ? `D-${d}` : `D+${-d}`;
}

/** 경기 날씨 한 줄 (기존 weatherService 그대로 사용) — 일정 화면에서도 쓴다 */
export function useMatchWeather(match?: MatchWithVotes | null) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    setText(null);
    if (!match || match.latitude == null || match.longitude == null) return;
    const hours = (new Date(match.match_date).getTime() - Date.now()) / 3600000;
    if (hours > 240 || hours < -3) return;

    let cancelled = false;
    fetchMatchWeather(match.latitude, match.longitude, match.match_date)
      .then((weather) => {
        if (cancelled || !weather.available) return;
        if (weather.range === 'mid') {
          const rain = weather.amWeather?.includes('비') || weather.pmWeather?.includes('비');
          setText(`${rain ? '🌧️' : '⛅'} ${weather.minTemp}~${weather.maxTemp}°C`);
        } else {
          const emoji = weatherEmoji(weather.precipitationType ?? '0', weather.sky ?? '1');
          setText(`${emoji} ${weather.temperature}°C`);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [match?.id, match?.latitude, match?.longitude, match?.match_date]);

  return text;
}

/** .hero 배경: 오른쪽 위 원형 빛 + 139° 선형 (theme.css .page .hero 마지막 규칙) */
function HeroBackground() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="heroLin" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#123d30" />
          <Stop offset="0.58" stopColor="#0c3427" />
          <Stop offset="1" stopColor="#142823" />
        </LinearGradient>
        <RadialGradient id="heroGlow" cx="0.86" cy="0.14" rx="0.66" ry="0.7" fx="0.86" fy="0.14">
          <Stop offset="0" stopColor="#0d593a" stopOpacity="1" />
          <Stop offset="0.99" stopColor="#0d593a" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#heroLin)" />
      <Rect width="100%" height="100%" fill="url(#heroGlow)" />
    </Svg>
  );
}

/** .tinyball — 공 그림을 글자 크기 원으로 확대·흑백 */
function TinyBall({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', transform: [{ translateY: size * 0.14 }] }}>
      <Image
        source={art.ball}
        accessible={false}
        style={{ position: 'absolute', width: size * 1.85, height: (size * 1.85 * 544) / 624, left: -size * 0.425, top: -size * 0.32, filter: 'grayscale(1)' } as never}
      />
    </View>
  );
}

export function HomeScreen({ navigation }: BottomTabScreenProps<any>) {
  const { width } = useWindowDimensions();
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const myUserId = useAuthStore((s) => s.session?.user.id);

  const matches = useAttendanceStore((s) => s.matches);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const matchesLoaded = useAttendanceStore((s) => s.loaded);
  const matchesError = useAttendanceStore((s) => s.error);

  const current = useSettlementStore((s) => s.current);
  const loadSettlements = useSettlementStore((s) => s.load);
  const announcements = useAnnouncementsStore((s) => s.announcements);
  const loadAnnouncements = useAnnouncementsStore((s) => s.loadAnnouncements);
  const loadPolls = usePollsStore((s) => s.loadPolls);

  const [rosterOpen, setRosterOpen] = useState(false);
  const [remindState, setRemindState] = useState<'idle' | 'sent' | 'failed'>('idle');
  const { refreshing, onRefresh } = useRefresh(() =>
    activeTeam
      ? Promise.all([loadMatches(), loadMembers(), loadSettlements(activeTeam.team.id, activeTeam.membershipId), loadAnnouncements(), loadPolls()])
      : Promise.resolve(),
  );

  useEffect(() => {
    if (!activeTeam) return;
    loadMatches();
    loadMembers();
    loadSettlements(activeTeam.team.id, activeTeam.membershipId);
    loadAnnouncements();
    loadPolls();
  }, [activeTeam?.team.id]);

  const isAdmin = activeTeam?.role === 'admin';

  const next = useMemo(() => {
    const now = Date.now();
    return (
      matches
        .filter((m) => new Date(m.match_date).getTime() >= now - NEXT_MATCH_GRACE_MS)
        .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime())[0] ?? null
    );
  }, [matches]);

  const capacity = next?.capacity ?? sportOf(activeTeam?.team).capacity;
  // 일정 화면과 같은 규칙: 정원을 넘긴 참석자는 대기로 빠진다
  const nextCap = next ? resolveCapacity(next.votes, capacity, members.length, activeTeam?.membershipId) : null;
  const attend = nextCap?.attendCount ?? 0;
  const pending = nextCap?.pendingCount ?? 0;
  const myVote = next?.votes.find((v) => v.team_member_id === activeTeam?.membershipId)?.status ?? null;
  const me = members.find((m) => m.id === activeTeam?.membershipId);

  // 참석 확정자(대기 제외) 앞 4명 + 나머지 수 (시안: 김·이·최·강 +5)
  const faces = useMemo(
    () => (nextCap?.confirmed ?? []).slice(0, 4).map((id) => members.find((m) => m.id === id)?.displayName?.[0] ?? '팀'),
    [nextCap, members],
  );

  const rosterMembers: RosterMember[] = useMemo(() => {
    if (!next) return [];
    return members.map((m) => ({
      id: m.id,
      name: m.displayName,
      position: m.skillTag ? `실력 ${m.skillTag}` : null,
      role: m.role,
      status: next.votes.find((vv) => vv.team_member_id === m.id)?.status ?? 'pending',
      isMe: m.id === activeTeam?.membershipId,
    }));
  }, [next, members, activeTeam?.membershipId]);

  // 팀원 배너: 내가 낼 회비가 있으면 그것, 없으면 최신(고정) 공지 (시안 21 '참석 투표와 내 정산만 우선')
  const myShare = current?.shares.find((s) => s.isMe && !s.paid && !s.markedPaid) ?? null;
  const topNotice = announcements[0] ?? null;

  // 모든 훅 호출 뒤에 둬야 한다 (팀 이탈 등으로 activeTeam이 null이 되어도 훅 순서가 바뀌지 않게)
  if (!activeTeam) return null;

  const showLoading = !matchesLoaded && matches.length === 0;
  const showError = !!matchesError && matches.length === 0;

  const remindNotVoted = async () => {
    if (!next) return;
    const notVotedUserIds = members.filter((m) => !next.votes.some((v) => v.team_member_id === m.id)).map((m) => m.userId);
    if (notVotedUserIds.length === 0) return;
    const dateLabel = new Date(next.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    try {
      await notifyTeam(activeTeam.team.id, `${activeTeam.team.name} 참석 투표 독촉`, `${dateLabel} 경기 참석 투표를 아직 안 하셨어요 — 지금 투표해주세요`, myUserId, notVotedUserIds, 'Attendance');
      setRemindState('sent');
    } catch {
      setRemindState('failed');
    }
    setTimeout(() => setRemindState('idle'), 2000);
  };

  const d = next ? new Date(next.match_date) : null;
  const compact = width < 355; // theme.css @container(max-width:353px)
  const banner: { icon: IconName; title: string; sub: string; go: () => void } | null = isAdmin
    ? { icon: 'users-round', title: '지금, 함께할 팀원을 모집해보세요!', sub: '우리 팀에 딱 맞는 플레이어를 찾을 수 있어요.', go: () => navigation.navigate('Team') }
    : myShare
      ? { icon: 'wallet', title: `${current?.memo || '회비'} · ${myShare.amount.toLocaleString()}원`, sub: '내 납부 상태 보기', go: () => navigation.navigate('Settlement') }
      : topNotice
        ? { icon: 'megaphone', title: topNotice.title, sub: '팀 공지 확인하기', go: () => navigation.navigate('Team') }
        : null;

  return (
    <View style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <TabHeader title="홈" brand />
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.accent} colors={[c.accent]} />}
        >
          <Text style={styles.hello}>
            {me?.displayName ?? '팀원'}님,{'\n'}오늘도 {sportOf(activeTeam.team).label} 한 게임 어때요? <TinyBall size={21} />
          </Text>

          {showLoading ? (
            <SkeletonCards count={1} tall />
          ) : showError ? (
            <View style={styles.hero}>
              <HeroBackground />
              <Text style={styles.heroTitle}>일정을 불러오지 못했어요</Text>
              <Text style={styles.where}>네트워크 상태를 확인한 뒤 다시 시도해주세요</Text>
              <Pressable style={[styles.vote, styles.voteMain, styles.single]} onPress={() => loadMatches()} accessibilityRole="button">
                <Text style={[styles.voteText, { color: c.onAccent }]}>다시 시도</Text>
              </Pressable>
            </View>
          ) : next && d && nextCap ? (
            <View style={styles.hero}>
              <HeroBackground />
              <View pointerEvents="none" style={[styles.ball, compact && styles.ballCompact]}><Image source={art.ball} accessible={false} resizeMode="contain" style={styles.fill} /></View>
              <Pressable onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityHint="경기 상세 열기" scaleOnPress={false} style={styles.heroTap}>
                <View style={styles.topRow}>
                  <View style={styles.dday}>
                    <Text style={styles.ddayText}>{ddayLabel(next.match_date)}</Text>
                  </View>
                  <Text style={styles.date}>
                    {d.getMonth() + 1}월 {d.getDate()}일 ({d.toLocaleDateString('ko-KR', { weekday: 'short' })})
                  </Text>
                  <Text style={styles.kind}>{matchTypeChip(next).label}</Text>
                </View>
                <Text style={styles.time} numberOfLines={1}>
                  {d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}
                </Text>
                <View style={styles.whereRow}>
                  <Icon name="map-pin" size={16} color={c.text} />
                  <Text style={styles.where}>{next.location || '장소 미정'}</Text>
                </View>
              </Pressable>
              <View style={styles.divider} />
              <View style={styles.attRow}>
                <Text style={styles.attLabel} accessibilityLiveRegion="polite">
                  참석 <Text style={styles.attCount}>{attend}</Text>
                  <Text style={styles.attTotal}> / {capacity}명</Text>
                </Text>
                <View style={styles.faces}>
                  {faces.map((f, i) => (
                    <View key={i} style={[styles.face, i > 0 && styles.faceOverlap, { backgroundColor: FACE[i % 5][0] }]}>
                      <Text maxFontSizeMultiplier={1} style={[styles.faceText, { color: FACE[i % 5][1] }]}>{f}</Text>
                    </View>
                  ))}
                  {attend > 4 && (
                    <View style={[styles.face, styles.faceOverlap, { backgroundColor: c.raised }]}>
                      <Text maxFontSizeMultiplier={1} style={[styles.faceText, { color: c.text }]}>+{attend - 4}</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.buttons}>
                {RESPONSES.map(([label, status], i) => {
                  const selected = myVote === status;
                  const primary = selected || (!myVote && status === 'attend');
                  const text = status === 'attend' ? attendButtonLabel(nextCap, myVote) : label;
                  return (
                    <Pressable
                      key={status}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => voteWithToast(next.id, status)}
                      style={[styles.vote, i === 0 && styles.voteFirst, primary && styles.voteMain]}
                    >
                      {selected && <Icon name="check" size={16} color={c.onAccent} strokeWidth={2.6} />}
                      <Text style={[styles.voteText, primary && { color: c.onAccent }]}>{text}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={styles.hero}>
              <HeroBackground />
              <View pointerEvents="none" style={[styles.ball, compact && styles.ballCompact]}><Image source={art.ball} accessible={false} resizeMode="contain" style={styles.fill} /></View>
              <Text style={[styles.heroTitle, { maxWidth: '55%' }]}>예정된 경기가 없어요</Text>
              <Text style={[styles.where, { maxWidth: '55%' }]}>{isAdmin ? '새 경기를 만들어 참석 투표를 시작해보세요' : '팀장이 경기를 만들면 여기에 보여드릴게요'}</Text>
              {isAdmin && (
                <Pressable style={[styles.vote, styles.voteMain, styles.single]} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button">
                  <Text style={[styles.voteText, { color: c.onAccent }]}>경기 만들기</Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.quick}>
            {(
              [
                ['search', '경기 찾기', () => navigation.navigate('Attendance')],
                ['users', '팀 관리', () => navigation.navigate('Team')],
                ['circle-dollar-sign', '정산', () => navigation.navigate('Settlement')],
                ['calendar-days', '일정', () => navigation.navigate('Attendance')],
              ] as [IconName, string, () => void][]
            ).map(([icon, label, go]) => (
              <Pressable key={label} style={styles.quickTile} onPress={go} accessibilityRole="button">
                <Icon name={icon} size={24} color={QUICK_TINT} />
                <Text style={styles.quickText}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {banner && (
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
              <View style={styles.ctaIcon}>
                <Icon name={banner.icon} size={29} color={QUICK_TINT} />
              </View>
              <View style={styles.ctaBody}>
                <Text style={styles.ctaTitle} numberOfLines={2}>{banner.title}</Text>
                <Text style={styles.ctaSub} numberOfLines={1}>{banner.sub}</Text>
              </View>
              <View style={styles.chev}><Icon name="chevron-right" size={16} color={c.text} /></View>
            </Pressable>
          )}

          <View style={styles.links}>
            {(
              [
                ['timer', '매치데이', () => navigation.navigate('Matchday')],
                ['users', '참석 명단', () => (next ? setRosterOpen(true) : navigation.navigate('Attendance'))],
                ['megaphone', '공지', () => navigation.navigate('Team')],
              ] as [IconName, string, () => void][]
            ).map(([icon, label, go]) => (
              <Pressable key={label} style={styles.link} onPress={go} accessibilityRole="button">
                <Icon name={icon} size={15} color={LINK} />
                <Text style={styles.linkText}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {/* 시안에 없는 팀장 기능 — 경기 만들기 진입점과 미투표 독촉이 홈에만 있어 남겨 둔다 (계획 문서 '시안과 다른 점') */}
          {isAdmin && !!next && (
            <View style={styles.links}>
              <Pressable style={styles.link} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button">
                <Icon name="calendar-check" size={15} color={LINK} />
                <Text style={styles.linkText}>경기 만들기</Text>
              </Pressable>
              <Pressable style={[styles.link, pending === 0 && { opacity: 0.4 }]} disabled={pending === 0} onPress={remindNotVoted} accessibilityRole="button">
                <Icon name="bell" size={15} color={LINK} />
                <Text style={styles.linkText}>{remindState === 'sent' ? '알림을 보냈어요' : remindState === 'failed' ? '전송 실패 · 다시 시도' : `미투표 독촉 ${pending}명`}</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      {!!next && (
        <RosterSheet
          visible={rosterOpen}
          onClose={() => setRosterOpen(false)}
          matchLabel={`${new Date(next.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })} ${new Date(next.match_date).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}${next.location ? ` · ${next.location}` : ''}`}
          capacity={capacity}
          deadlineLabel={next.vote_deadline ? ddayLabel(next.vote_deadline) : undefined}
          members={rosterMembers}
          isAdmin={!!isAdmin}
        />
      )}
    </View>
  );
}

const LINK = '#c5d3cf';
const DIM = '#d5e5df'; // theme.css 포레스트 --dim

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: l.inset, paddingBottom: 24 },

  // .hello 19 · 800 · 1.38 · -.045em, 위 3 아래 17
  hello: { color: c.text, fontSize: 21, lineHeight: 29, fontWeight: '800', letterSpacing: -0.95, marginTop: 3, marginBottom: 15 },

  // .page .hero: 테두리 안쪽 1px #69ffab29, 모서리 23(theme.css .hero — 시안 PNG 기준, tokens.cardRadius 19보다 큼), 안쪽 17·16·15
  hero: { borderRadius: 23, overflow: 'hidden', borderWidth: 1, borderColor: '#69ffab29', paddingTop: 14, paddingHorizontal: 15, paddingBottom: 14 },
  // .proball: 오른쪽 위, 폭 47% 최대 158, 비율 156/136
  ball: { position: 'absolute', right: 0, top: 0, width: '47%', maxWidth: 158, aspectRatio: 156 / 136 },
  ballCompact: { width: '44%', top: 6 },
  fill: { width: '100%', height: '100%' },
  heroTap: { alignSelf: 'stretch' },
  chev: { width: 16, height: 16 },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 4, width: '62%' },
  dday: { backgroundColor: c.accent, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 7 },
  ddayText: { color: c.onAccent, fontSize: 12, lineHeight: 15, fontWeight: '800' },
  date: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  kind: { color: DIM, fontSize: 13, lineHeight: 20, fontWeight: '500' },
  // tokens.type.time 52/58/800 + theme.css skewX(-5deg)·-.07em, 위 10 아래 7
  time: { color: c.text, fontSize: 52, lineHeight: 58, fontWeight: '800', letterSpacing: -4.6, marginTop: 10, marginBottom: 5, transform: [{ skewX: '-5deg' }], alignSelf: 'flex-start', fontVariant: ['tabular-nums'] },
  whereRow: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '62%' },
  where: { color: DIM, fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: -0.7, flexShrink: 1 },
  heroTitle: { color: c.text, fontSize: 17, lineHeight: 24, fontWeight: '700', marginTop: 4, marginBottom: 6 },
  divider: { height: 1, backgroundColor: '#ffffff1b', marginTop: 16, marginBottom: 11 },
  attRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  attLabel: { color: c.text, fontSize: 15, lineHeight: 22, fontWeight: '700' },
  attCount: { color: c.accent, fontSize: 19, fontWeight: '800' },
  attTotal: { color: c.secondary, fontSize: 13, fontWeight: '500' },
  faces: { flexDirection: 'row', marginLeft: 'auto', paddingLeft: 8 },
  face: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#12261f', alignItems: 'center', justifyContent: 'center' },
  faceOverlap: { marginLeft: -6 },
  faceText: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
  buttons: { flexDirection: 'row', gap: 6, marginTop: 12 },
  // .hero .action: 높이 46, 모서리 13, 흰 9% 면 / .main 민트
  vote: { flex: 1, minHeight: 46, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: '#ffffff17', paddingHorizontal: 6 },
  voteFirst: { flex: 1.15 },
  voteMain: { backgroundColor: c.accent },
  single: { marginTop: 14, flex: 0 },
  voteText: { color: c.text, fontSize: 15, lineHeight: 20, fontWeight: '700' },

  // .quick: 4칸, 사이 9, 위 16 아래 14 / 칸 높이 81, 모서리 14, #1c2225
  quick: { flexDirection: 'row', gap: 9, marginTop: 16, marginBottom: 14 },
  quickTile: { flex: 1, minHeight: 81, borderRadius: 14, backgroundColor: '#1c2225', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  quickText: { color: c.text, fontSize: 13, lineHeight: 18, fontWeight: '700', marginTop: 6 },

  // .ctaWide: 높이 69, 모서리 16, 안쪽 12·13, 아이콘 29(오른쪽 6+11)
  cta: { minHeight: 69, borderRadius: 16, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 13, gap: 11 },
  ctaIcon: { marginRight: 6 },
  ctaBody: { flex: 1, minWidth: 0 },
  ctaTitle: { color: c.text, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  ctaSub: { color: '#c2cfca', fontSize: 12, lineHeight: 17, fontWeight: '500', marginTop: 4 },

  // .links: 위 14, 고르게, 글자 12 · 아이콘 15 · #c5d3cf
  links: { flexDirection: 'row', justifyContent: 'space-evenly', marginTop: 14 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6 },
  linkText: { color: LINK, fontSize: 12, lineHeight: 17, fontWeight: '500' },
});
