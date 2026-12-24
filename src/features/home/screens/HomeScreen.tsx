// src/features/home/screens/HomeScreen.tsx — 기존 홈 + Kickday-Kit 섞은 버전 (CEO 2026-12-24)
// 기존 그대로: 탭·행성 구·초록(#6EFF87)·다크그린 배경, 'D-2 다음 경기'·큰 시간·날짜·장소, 내 응답, 참석 게이지·미투표·마감·독촉, 팀 소식, 이후 일정.
// 패키지에서: 카드 질감(테두리 안쪽 옅은 초록 선 + 오른쪽 위 빛)·큰 모서리, 넓은 여백, 큰 글자 위계, 아바타 색(facePalette), 채운 초록 버튼은 화면에 하나.
// 노란 강조(colors.alert)는 마감·독촉·정산에만. 간격은 8의 배수, 누르는 곳은 44 이상.
import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SkeletonCards } from '../../../components/Skeleton';
import { useRefresh } from '../../../lib/useRefresh';
import { voteWithToast } from '../../attendance/voteToast';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import * as Clipboard from 'expo-clipboard';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { PlanetStill } from '../../../components/PlanetStill';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { colors, radius, alpha, size, statusTone, tones, facePalette } from '../../../theme';
import { StatStrip } from '../../../components/StatStrip';
import { VoteButtons } from '../../attendance/components/VoteButtons';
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
import { matchTypeChip, resolveBadge } from '../../attendance/components/ScheduleRow';
import { sportOf } from '../../../lib/sport';

const NEXT_MATCH_GRACE_MS = 3 * 60 * 60 * 1000;
const UPCOMING_LIMIT = 4;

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

/** 홈 안에서는 시각을 한 가지로 — '오후 8:00' */
const clock = (d: Date) => d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

/** 경기 날씨 한 줄 (기존 weatherService 그대로 사용) */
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

/** 패키지 .hero 질감 — 기존 다크그린(heroTop→heroMid→cardAlt) 선형 + 행성 쪽(오른쪽 위) 빛 */
function HeroTexture() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="homeHeroLin" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.heroTop} />
          <Stop offset="0.58" stopColor={colors.heroMid} />
          <Stop offset="1" stopColor={colors.cardAlt} />
        </LinearGradient>
        <RadialGradient id="homeHeroGlow" cx="0.86" cy="0.14" rx="0.66" ry="0.7" fx="0.86" fy="0.14">
          <Stop offset="0" stopColor={colors.green} stopOpacity="0.16" />
          <Stop offset="1" stopColor={colors.green} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#homeHeroLin)" />
      <Rect width="100%" height="100%" fill="url(#homeHeroGlow)" />
    </Svg>
  );
}

/** 참석자 묶음 — 패키지 아바타 색(facePalette)과 성 한 글자. 두 글자는 겹침(-8)에 가려 잘린다 */
function Faces({ people, max = 4 }: { people: { id: string; name: string }[]; max?: number }) {
  const rest = people.length - Math.min(people.length, max);
  return (
    <View style={styles.faces} accessibilityLabel={`참석자 ${people.length}명`}>
      {people.slice(0, max).map((p, i) => (
        <View key={p.id} style={[styles.face, i > 0 && styles.faceOverlap, { backgroundColor: facePalette[i % 5][0] }]}>
          <Text maxFontSizeMultiplier={1} style={[styles.faceText, { color: facePalette[i % 5][1] }]}>{Array.from(p.name.trim())[0]}</Text>
        </View>
      ))}
      {rest > 0 && (
        <View style={[styles.face, styles.faceOverlap, { backgroundColor: colors.modalRaised }]}>
          <Text maxFontSizeMultiplier={1} style={[styles.faceText, { color: colors.text }]}>+{rest}</Text>
        </View>
      )}
    </View>
  );
}

function MatchWeatherText({ match }: { match: MatchWithVotes }) {
  const text = useMatchWeather(match);
  if (!text) return null;
  return <Text style={styles.rowMeta}>{text}</Text>;
}

export function HomeScreen({ navigation }: BottomTabScreenProps<any>) {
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
  const markPaid = useSettlementStore((s) => s.markPaid);
  const confirmPaid = useSettlementStore((s) => s.confirmPaid);
  const [duesState, setDuesState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const announcements = useAnnouncementsStore((s) => s.announcements);
  const loadAnnouncements = useAnnouncementsStore((s) => s.loadAnnouncements);
  const polls = usePollsStore((s) => s.polls);
  const loadPolls = usePollsStore((s) => s.loadPolls);

  const { width } = useWindowDimensions();
  const [rosterOpen, setRosterOpen] = useState(false);
  const { refreshing, onRefresh } = useRefresh(() =>
    activeTeam
      ? Promise.all([loadMatches(), loadMembers(), loadSettlements(activeTeam.team.id, activeTeam.membershipId), loadAnnouncements(), loadPolls()])
      : Promise.resolve(),
  );
  const [remindState, setRemindState] = useState<'idle' | 'sent' | 'failed'>('idle');

  useEffect(() => {
    if (!activeTeam) return;
    loadMatches();
    loadMembers();
    loadSettlements(activeTeam.team.id, activeTeam.membershipId);
    loadAnnouncements();
    loadPolls();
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
  const nextWeather = useMatchWeather(next);

  const capacity = next?.capacity ?? sportOf(activeTeam?.team).capacity;
  const total = Math.max(1, capacity);
  // 일정 화면과 같은 규칙: 정원을 넘긴 참석자는 대기로 빠진다 (M3)
  const nextCap = next ? resolveCapacity(next.votes, capacity, members.length, activeTeam?.membershipId) : null;
  const attend = nextCap?.attendCount ?? 0;
  const pending = nextCap?.pendingCount ?? 0;
  const pct = Math.min(1, attend / total);
  const myVote = next?.votes.find((v) => v.team_member_id === activeTeam?.membershipId)?.status ?? null;

  // 이번 달 참석률 (내 기준 / 총무는 팀 평균)
  const monthRate = useMemo(() => {
    const thisMonth = matches.filter((m) => {
      const d = new Date(m.match_date);
      const t = new Date();
      return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth();
    });
    if (thisMonth.length === 0) return 0;
    if (isAdmin) {
      const sum = thisMonth.reduce(
        (acc, m) => acc + m.votes.filter((v) => v.status === 'attend').length / Math.max(1, members.length),
        0
      );
      return Math.round((sum / thisMonth.length) * 100);
    }
    const mine = thisMonth.filter((m) =>
      m.votes.some((v) => v.team_member_id === activeTeam?.membershipId && v.status === 'attend')
    ).length;
    return Math.round((mine / thisMonth.length) * 100);
  }, [matches, isAdmin, members.length, activeTeam?.membershipId]);

  // 정산 요약: 진행 중인 정산(current)의 입금·확인 대기·미납 인원
  const duesSummary = useMemo(() => {
    if (!current) return null;
    const paid = current.shares.filter((x) => x.paid).length;
    const marked = current.shares.filter((x) => !x.paid && x.markedPaid).length;
    return { paid, marked, unpaid: current.shares.length - paid - marked };
  }, [current]);

  // 이번 경기 참석 확정자 (대기 제외) — 아바타 묶음
  const attendees = useMemo(
    () => (nextCap?.confirmed ?? []).map((id) => ({ id, name: members.find((m) => m.id === id)?.displayName ?? '멤버' })),
    [nextCap, members]
  );

  const myWait = nextCap?.myWaitPosition ?? 0;
  // 고른 답은 버튼 면이 이미 보여 준다 — 제목에서 다시 말하지 않는다 (대기만 버튼으로 안 보여 따로 적는다)
  const voteHint =
    myWait > 0 ? `대기 ${myWait}번 · 참석자가 빠지면 자동으로 참석돼요` : myVote ? '내 응답 · 언제든 바꿀 수 있어요' : '내 응답 · 아직 투표하지 않았어요';
  const voteHintColor = myWait > 0 ? tones[statusTone.waiting].fg : colors.textBody;

  // 내 회비: 진행 중인 정산에서 아직 확인 안 된 내 몫 (총무 본인 몫 포함)
  const myShare = current?.shares.find((s) => s.isMe && !s.paid) ?? null;

  const flashDues = (state: 'copied' | 'failed') => {
    setDuesState(state);
    setTimeout(() => setDuesState('idle'), 1800);
  };
  const copyDuesAccount = async () => {
    if (!current?.accountNo) return;
    try {
      await Clipboard.setStringAsync(current.accountNo);
      flashDues('copied');
    } catch {
      flashDues('failed');
    }
  };
  const handleDuesAction = async () => {
    if (!myShare) return;
    try {
      // 총무는 자기 몫을 바로 확인 처리, 멤버는 "입금했어요" 표시(다시 누르면 취소)
      if (isAdmin) await confirmPaid([myShare.id]);
      else await markPaid(myShare.id, !myShare.markedPaid);
    } catch {
      flashDues('failed');
    }
  };

  const rosterMembers: RosterMember[] = useMemo(() => {
    if (!next) return [];
    return members.map((m) => {
      const v = next.votes.find((vv) => vv.team_member_id === m.id)?.status;
      return {
        id: m.id,
        name: m.displayName,
        position: m.skillTag ? `실력 ${m.skillTag}` : null,
        role: m.role,
        status: v ?? 'pending',
        isMe: m.id === activeTeam?.membershipId,
      };
    });
  }, [next, members, activeTeam?.membershipId]);

  // 팀 소식: 고정(또는 최신) 공지 1개 + 마감 전 투표 1개
  const topNotice = announcements[0] ?? null;
  const openPoll = polls.find((p) => !p.deadline || new Date(p.deadline).getTime() > now) ?? null;
  const myPollAnswered = !!openPoll?.responses.some((r) => r.team_member_id === activeTeam?.membershipId);

  // 모든 훅 호출 뒤에 둬야 한다 (팀 이탈 등으로 activeTeam이 null이 되어도 훅 순서가 바뀌지 않게)
  if (!activeTeam) return null;

  // 첫 로드 전/로드 실패 시 "예정된 경기가 없어요"로 오인되지 않도록 별도 상태를 보여준다
  const showLoading = !matchesLoaded && matches.length === 0;
  const showError = !!matchesError && matches.length === 0;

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
        notVotedUserIds,
        'Attendance'
      );
      setRemindState('sent');
    } catch {
      setRemindState('failed');
    }
    setTimeout(() => setRemindState('idle'), 2000);
  };

  const d = next ? new Date(next.match_date) : null;

  return (
    <ScreenGradient glow>
      <TabHeader title="홈" inset={16} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        {showLoading ? (
          <SkeletonCards count={2} tall />
        ) : showError ? (
          <View style={styles.hero}>
            <HeroTexture />
            <Text style={styles.date}>일정을 불러오지 못했어요</Text>
            <Text style={styles.meta}>네트워크 상태를 확인한 뒤 다시 시도해주세요</Text>
            <Pressable style={styles.solid} onPress={() => loadMatches()}><Text style={styles.solidText}>다시 시도</Text></Pressable>
          </View>
        ) : next && d ? (
          <>
            {/* 다음 경기 + 내 응답 — 패키지 히어로 카드 한 장에 (기존 구성·순서 그대로) */}
            <View style={styles.hero}>
            <HeroTexture />
            <Pressable style={styles.poster} scaleOnPress={false} onPress={() => navigation.navigate('Attendance')} accessibilityRole="button" accessibilityLabel="다음 경기 일정 자세히 보기">
              <View style={styles.planet}><PlanetStill size={88} glow /></View>
              <View style={styles.line}>
                <View style={styles.dday}><Text style={styles.ddayText}>{ddayLabel(next.match_date)}</Text></View>
                <Text style={styles.meta}>다음 경기</Text>
              </View>
              {/* 360보다 좁은 폭에서 '오후 10:30'이 행성 구와 겹치지 않게 한 단계 작게 */}
              <Text style={[styles.time, width < 360 && { fontSize: 40 }]}>{clock(d)}</Text>
              <Text style={styles.date}>{d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })}</Text>
              {/* 한 문단으로 이어 써서 장소 이름이 길어도 아이콘·구분선만 따로 떨어지지 않는다 */}
              <View style={styles.place}>
                <Ionicons name="location-outline" size={15} color={colors.textMuted} style={{ marginTop: 2 }} />
                <Text style={[styles.meta, { lineHeight: 20 }]}>
                  {next.location ?? '장소 미정'}
                  <Text style={styles.sep}>{'  |  '}</Text>
                  <Text style={{ color: tones[matchTypeChip(next).tone].fg }}>{matchTypeChip(next).label}</Text>
                  {!!nextWeather && <><Text style={styles.sep}>{'  |  '}</Text>{nextWeather}</>}
                </Text>
              </View>
            </Pressable>

            <View style={styles.heroRule} />
            <View style={styles.respond}>
              <Text style={[styles.cardTitle, { color: voteHintColor }]}>{voteHint}</Text>
              <VoteButtons
                large
                suggest
                myVote={myVote}
                attendLabel={nextCap ? attendButtonLabel(nextCap, myVote) : '참석'}
                waiting={myWait > 0}
                onVote={(status) => voteWithToast(next.id, status)}
              />
            </View>
            </View>

            {/* 참석 현황 — 패키지 패널 질감 */}
            <View style={[styles.panel, styles.section]}>
              <View style={[styles.between, { flexWrap: 'wrap' }]}>
                <View style={styles.baseline}>
                  <Text style={styles.big}>{attend}</Text>
                  <Text style={styles.bigUnit}>/ {capacity}명 참석</Text>
                </View>
                {attendees.length > 0 && <Faces people={attendees} />}
              </View>
              <View style={styles.track}><View style={[styles.trackFill, { width: `${pct * 100}%` }]} /></View>
              {/* 숫자 띠 — 라벨 위·숫자 아래 (운동 기록 앱식). 모집 %는 위 '10 / 10명'과 같은 정보라 뺐다 */}
              <StatStrip
                bare
                items={[
                  ['미투표', `${pending}명`],
                  next.vote_deadline ? ['투표 마감', ddayLabel(next.vote_deadline), colors.alert] : ['대기', `${nextCap?.waitlist.length ?? 0}명`],
                  [`${new Date().getMonth() + 1}월 ${isAdmin ? '팀' : '내'} 참석`, matchesLoaded && !showError ? `${monthRate}%` : '–'],
                ]}
              />
              {/* 총무 관리 — 참석 현황 바로 아래에 붙여 미투표 숫자와 독촉 버튼을 한 곳에. 주 버튼(내 응답)과 겹치지 않게 테두리 버튼 */}
              {isAdmin && (
                <View style={styles.actions}>
                  <Pressable disabled={pending === 0} style={[styles.ghost, styles.fill, pending === 0 && { opacity: 0.4 }]} onPress={remindNotVoted}>
                    <Ionicons name="notifications-outline" size={16} color={colors.alert} />
                    <Text style={[styles.ghostText, { color: colors.alert }]}>{remindState === 'sent' ? '알림을 보냈어요' : remindState === 'failed' ? '전송 실패 · 다시 시도' : '미투표 독촉'}</Text>
                  </Pressable>
                  <Pressable style={styles.icon} onPress={() => setRosterOpen(true)} accessibilityRole="button" accessibilityLabel="참석 명단">
                    <Ionicons name="people-outline" size={20} color={colors.textStrong} />
                  </Pressable>
                  <Pressable style={styles.icon} onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button" accessibilityLabel="경기 만들기">
                    <Ionicons name="add" size={22} color={colors.textStrong} />
                  </Pressable>
                </View>
              )}
            </View>
          </>
        ) : (
          <View style={styles.hero}>
            <HeroTexture />
            <Text style={styles.date}>예정된 경기가 없어요</Text>
            <Text style={styles.meta}>{isAdmin ? '새 경기를 만들어 참석 투표를 시작해보세요' : '총무가 경기를 만들면 여기에 보여드릴게요'}</Text>
            {isAdmin && (
              <Pressable style={styles.solid} onPress={() => navigation.navigate('Attendance', { openCreate: true })}><Text style={styles.solidText}>경기 만들기</Text></Pressable>
            )}
          </View>
        )}

        {!!myShare && (
          <View style={[styles.panel, styles.card]}>
            <Text style={[styles.cardTitle, { color: colors.alert }]}>
              {myShare.markedPaid ? '입금 표시함 · 총무 확인 대기' : '내 회비'}
              {current?.memo ? ` · ${current.memo}` : ''}
            </Text>
            <View style={styles.between}>
              <View style={styles.baseline}>
                <Text style={styles.amount}>{myShare.amount.toLocaleString()}</Text>
                <Text style={[styles.bigUnit, { color: colors.textMuted }]}>원</Text>
              </View>
              {!!current?.accountNo && <Text style={styles.account}>{current.bankName}{'\n'}{current.accountNo}</Text>}
            </View>
            <View style={styles.actions}>
              {!!current?.accountNo && (
                <Pressable onPress={copyDuesAccount} style={[styles.ghost, styles.fill]}>
                  <Ionicons name={duesState === 'copied' ? 'checkmark' : 'copy-outline'} size={15} color={colors.textStrong} />
                  <Text style={styles.ghostText}>{duesState === 'copied' ? '복사됐어요' : '계좌 복사'}</Text>
                </Pressable>
              )}
              <Pressable onPress={handleDuesAction} style={[styles.ghost, styles.fill]}>
                <Text style={styles.ghostText}>
                  {duesState === 'failed' ? '실패 · 다시 시도' : isAdmin ? '내 몫 입금 확인' : myShare.markedPaid ? '입금 표시 취소' : '입금했어요'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.list}>
          <Text style={styles.h2}>팀 소식</Text>
          <View style={styles.group}>
          <Pressable style={styles.news} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="공지 보기">
            <View style={styles.tile}><Ionicons name="megaphone-outline" size={20} color={colors.textMuted} /></View>
            <View style={styles.newsBody}>
              <Text style={styles.small}>{topNotice?.is_pinned ? '고정 공지' : '공지'}</Text>
              <Text style={styles.newsTitle} numberOfLines={2}>{topNotice ? topNotice.title : '아직 공지가 없어요'}</Text>
            </View>
            {/* 비어 있으면 총무에게 바로 할 일을 보여준다 (팀 화면에 같은 버튼이 있다) */}
            {!topNotice && isAdmin ? <Text style={styles.join}>공지 쓰기</Text> : <Ionicons name="chevron-forward" size={16} color={colors.textDim} />}
          </Pressable>
          <View style={styles.ruleSoft} />
          <Pressable style={styles.news} onPress={() => navigation.navigate('Team')} accessibilityRole="button" accessibilityLabel="투표 보기">
            <View style={styles.tile}><Ionicons name="stats-chart-outline" size={20} color={colors.textMuted} /></View>
            <View style={styles.newsBody}>
              <Text style={styles.small}>{openPoll ? `투표 진행 중 · ${openPoll.responses.length}명 참여` : '투표'}</Text>
              <Text style={styles.newsTitle} numberOfLines={2}>{openPoll ? openPoll.question : '진행 중인 투표가 없어요'}</Text>
            </View>
            {openPoll && !myPollAnswered ? <Text style={styles.join}>참여하기</Text> : !openPoll && isAdmin ? <Text style={styles.join}>투표 만들기</Text> : <Ionicons name="chevron-forward" size={16} color={colors.textDim} />}
          </Pressable>
          <View style={styles.ruleSoft} />
          <Pressable style={styles.news} onPress={() => navigation.navigate('Settlement')} accessibilityRole="button" accessibilityLabel="정산 보기">
            <View style={styles.tile}><Ionicons name="wallet-outline" size={20} color={colors.textMuted} /></View>
            <View style={styles.newsBody}>
              <Text style={styles.small}>{current ? `정산 진행 중 · 1인당 ${current.perPerson.toLocaleString()}원` : '정산'}</Text>
              {duesSummary ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
                  <Text style={[styles.newsTitle, { color: tones[statusTone.paid].fg }]}>입금 {duesSummary.paid}</Text>
                  <Text style={[styles.newsTitle, { color: tones[statusTone.unpaid].fg }]}>미납 {duesSummary.unpaid}</Text>
                  <Text style={[styles.newsTitle, { color: colors.alert }]}>확인 대기 {duesSummary.marked}</Text>
                </View>
              ) : (
                <Text style={styles.newsTitle}>진행 중인 정산이 없어요</Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
          </Pressable>
          </View>
        </View>

        {later.length > 0 && (
          <View style={styles.list}>
            <View style={styles.between}>
              <Text style={styles.h2}>이후 일정</Text>
              <Pressable onPress={() => navigation.navigate('Attendance')} style={styles.more}><Text style={[styles.meta, { color: colors.textMuted }]}>전체보기 ›</Text></Pressable>
            </View>
            <View style={styles.group}>
            {later.map((m, i) => {
              const at = new Date(m.match_date);
              const cap = m.capacity ?? sportOf(activeTeam.team).capacity;
              const a = resolveCapacity(m.votes, cap, members.length, activeTeam.membershipId).attendCount;
              const badge = resolveBadge({ confirmed: a, capacity: cap, voteDeadline: m.vote_deadline, status: m.status });
              return (
                <View key={m.id}>
                  {i > 0 && <View style={styles.rule} />}
                  <Pressable style={styles.match} onPress={() => navigation.navigate('Attendance')}>
                    <View style={{ width: 66 }}>
                      <Text style={styles.day}>{at.getDate()}</Text>
                      <Text style={[styles.small, { color: colors.textMuted }]}>{at.getMonth() + 1}월 {at.toLocaleDateString('ko-KR', { weekday: 'short' }).replace('요일', '')}</Text>
                    </View>
                    <View style={styles.newsBody}>
                      <Text style={styles.newsTitle}>{clock(at)}</Text>
                      <Text style={styles.meta}>{m.location ?? '장소 미정'}</Text>
                      <View style={styles.line}>
                        <Text style={[styles.small, { color: tones[matchTypeChip(m).tone].fg }]}>{matchTypeChip(m).label}</Text>
                        <MatchWeatherText match={m} />
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      <Text style={styles.count}>{a}/{cap}</Text>
                      <Text style={styles.small}>{badge}</Text>
                    </View>
                  </Pressable>
                </View>
              );
            })}
            </View>
          </View>
        )}
      </ScrollView>

      {!!next && (
        <RosterSheet
          visible={rosterOpen}
          onClose={() => setRosterOpen(false)}
          matchLabel={`${new Date(next.match_date).toLocaleDateString('ko-KR', {
            month: 'long',
            day: 'numeric',
            weekday: 'short',
          })} ${new Date(next.match_date).toLocaleTimeString('ko-KR', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })}${next.location ? ` · ${next.location}` : ''}`}
          capacity={capacity}
          deadlineLabel={next.vote_deadline ? ddayLabel(next.vote_deadline) : undefined}
          members={rosterMembers}
          isAdmin={!!isAdmin}
        />
      )}
    </ScreenGradient>
  );
}

// 간격은 8의 배수(CEO 2026-12-24). 모서리: 히어로 24 · 패널 20 (패키지 .hero 23 · .panel 19를 8 격자에 맞춤)
const panelFace = {
  backgroundColor: alpha(colors.card, 0.78),
  borderWidth: 1,
  borderColor: colors.borderSoft,
  borderTopColor: alpha(colors.text, 0.08),
  borderRadius: 20,
} as const;

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: size.tabBarClearance, gap: 24 },
  fill: { flex: 1 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  rule: { height: 1, backgroundColor: colors.divider },
  ruleSoft: { height: 1, backgroundColor: colors.borderSoft },
  place: { flexDirection: 'row', gap: 8, marginTop: 8 },
  sep: { color: colors.neutralLine },
  // 터치 영역 44는 두고 줄 높이만 제목(28)에 맞춘다 — '팀 소식'과 제목·카드 간격이 같게
  more: { justifyContent: 'center', marginVertical: -8 },

  // 패키지 히어로 질감: 테두리 안쪽 옅은 초록 선(#69ffab29 ≈ 초록 16%) + HeroTexture
  hero: { borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: alpha(colors.green, 0.16), padding: 16 },
  poster: { alignItems: 'stretch', justifyContent: 'flex-start' },
  planet: { position: 'absolute', right: -8, top: 24 },
  dday: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.chip, backgroundColor: colors.greenSoft },
  ddayText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  time: { color: colors.text, fontSize: 48, lineHeight: 56, fontWeight: '800', letterSpacing: -2, marginTop: 8, fontVariant: ['tabular-nums'] },
  date: { color: colors.textStrong, fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6 },
  meta: { color: colors.textBody, fontSize: 13.5, fontWeight: '600', flexShrink: 1 },
  small: { color: colors.textDim, fontSize: 12.5, fontWeight: '600' },
  heroRule: { height: 1, backgroundColor: alpha(colors.text, 0.1), marginVertical: 16 },
  respond: { gap: 16 },

  panel: { ...panelFace, padding: 16 },
  card: { gap: 16 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: -0.3 },
  actions: { flexDirection: 'row', gap: 8 },
  ghost: { minHeight: 48, borderRadius: radius.button, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillMuted, borderWidth: 1, borderColor: colors.borderControl },
  ghostText: { color: colors.textStrong, fontSize: 14.5, fontWeight: '800' },
  icon: { width: 48, height: 48, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderControl, backgroundColor: colors.fillMuted },
  solid: { minHeight: 48, marginTop: 16, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenFill },
  solidText: { color: colors.onGreen, fontSize: 15.5, fontWeight: '800' },

  section: { gap: 16 },
  big: { color: colors.text, fontSize: 60, lineHeight: 64, fontWeight: '800', letterSpacing: -2.5 },
  bigUnit: { color: colors.textBody, fontSize: 16, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: alpha(colors.text, 0.1), overflow: 'hidden' },
  trackFill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  faceOverlap: { marginLeft: -8 },
  faceText: { fontSize: 11, fontWeight: '800', letterSpacing: -0.3 },

  amount: { color: colors.text, fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -1 },
  account: { color: colors.textMuted, fontSize: 13, lineHeight: 19, fontWeight: '600', textAlign: 'right' },

  list: { gap: 8 },
  group: { ...panelFace, paddingHorizontal: 16 },
  h2: { color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  news: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 64, paddingVertical: 8 },
  // 패키지 .square — 목록 행 왼쪽 아이콘 자리
  tile: { width: 40, height: 40, borderRadius: radius.tile, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  newsBody: { flex: 1, minWidth: 0, gap: 4 },
  newsTitle: { color: colors.textStrong, fontSize: 16, fontWeight: '700', letterSpacing: -0.3, fontVariant: ['tabular-nums'] },
  // 목록 행 안 글자 버튼 — 초록은 주 버튼에만 쓰고 여기는 밝은 흰 글자
  join: { color: colors.text, fontSize: 14, fontWeight: '800', textDecorationLine: 'underline' },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 16 },
  day: { color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  count: { color: colors.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rowMeta: { color: colors.textBody, fontSize: 12.5, fontWeight: '600' },
});