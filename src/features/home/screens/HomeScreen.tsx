// src/features/home/screens/HomeScreen.tsx — 리디자인 v3
// 히어로(D-day·행성·참석 현황) / 내 참석 투표(모두) + 총무 독촉·명단 / 내 회비 바로 처리 / 이후 일정.
// 자주 쓰는 세 가지(참석 체크·다음 일정·내 정산)를 탭 이동 없이 홈에서 끝낼 수 있게 한다.
import { useEffect, useMemo, useState } from 'react';
import { Modal, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SkeletonCards } from '../../../components/Skeleton';
import { useRefresh } from '../../../lib/useRefresh';
import { voteWithToast } from '../../attendance/voteToast';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import * as Clipboard from 'expo-clipboard';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { PlanetStill } from '../../../components/PlanetStill';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { glass, colors, radius, alpha, size, gradients, raised, statusTone, tones } from '../../../theme';
import { AvatarStack } from '../../../components/Avatar';
import { IconTile, ToneChip } from '../../../components/ToneChip';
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
import { BADGE_TONE, matchTypeChip, resolveBadge } from '../../attendance/components/ScheduleRow';
import type { AttendanceStatus } from '../../../types/database';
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

function ddayLabel(iso: string) {
  const d = dayDiff(iso);
  return d === 0 ? 'TODAY' : d > 0 ? `D-${d}` : `D+${-d}`;
}

/** 경기 날씨 한 줄 (기존 weatherService 그대로 사용) */
function useMatchWeather(match?: MatchWithVotes | null) {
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

function MatchWeatherText({ match }: { match: MatchWithVotes }) {
  const text = useMatchWeather(match);
  if (!text) return null;
  return <Text style={styles.rowMeta}>{text}</Text>;
}

export function HomeScreen({ navigation }: BottomTabScreenProps<any>) {
  const [votingId, setVotingId] = useState<string | null>(null);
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
  const voteHint =
    myWait > 0
      ? `대기 ${myWait}번 · 참석자가 빠지면 자동으로 참석돼요`
      : myVote === 'attend'
      ? '참석으로 투표했어요 · 언제든 변경 가능'
      : myVote === 'absent'
        ? '불참으로 투표했어요'
        : myVote === 'undecided'
          ? '미정으로 표시했어요'
          : '아직 투표하지 않았어요';
  const voteHintColor =
    myWait > 0 ? tones[statusTone.waiting].fg : myVote ? (myVote === 'absent' ? colors.textBody : tones[statusTone[myVote]].fg) : colors.textBody;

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

  const voteRow = next ? (
    <VoteButtons
      myVote={myVote}
      attendLabel={nextCap ? attendButtonLabel(nextCap, myVote) : '참석'}
      waiting={myWait > 0}
      onVote={(status) => {
        voteWithToast(next.id, status);
        setVotingId(null);
      }}
    />
  ) : null;

  return (
    <ScreenGradient>
      <TabHeader title="홈" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        {showLoading ? (
          <SkeletonCards count={2} tall />
        ) : showError ? (
          <View style={styles.emptyHero}>
            <Text style={styles.emptyTitle}>일정을 불러오지 못했어요</Text>
            <Text style={styles.emptySubtitle}>네트워크 상태를 확인한 뒤 다시 시도해주세요</Text>
            <Pressable
              style={({ pressed }) => [styles.primaryButton, styles.emptyButton, pressed && styles.pressed]}
              onPress={() => loadMatches()}
            >
              <Text style={styles.primaryButtonText}>다시 시도</Text>
            </Pressable>
          </View>
        ) : next ? (
          <LinearGradient
            colors={gradients.hero}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >

            <View style={styles.heroTopRow}>
              <View style={styles.ddayBadge}>
                <Text style={styles.ddayText}>{ddayLabel(next.match_date)}</Text>
              </View>
              <Text style={styles.heroLabel}>다음 경기</Text>
              <View style={styles.spacer} />
              {!!nextWeather && (
                <View style={styles.weatherChip}>
                  <Text style={styles.weatherText}>{nextWeather}</Text>
                </View>
              )}
            </View>

            <Pressable
              style={({ pressed }) => [styles.heroMain, pressed && styles.pressed]}
              onPress={() => navigation.navigate('Attendance')}
              accessibilityRole="button"
              accessibilityLabel="다음 경기 일정 자세히 보기"
            >
              <View style={styles.heroMainLeft}>
                <Text style={styles.heroTime}>
                  {new Date(next.match_date).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}
                </Text>
                <Text style={styles.heroDate}>
                  {new Date(next.match_date).toLocaleDateString('ko-KR', {
                    month: 'long',
                    day: 'numeric',
                    weekday: 'long',
                  })}
                </Text>
                <View style={styles.heroPlaceRow}>
                  <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.heroPlace}>
                    {next.location ?? '장소 미정'}
                  </Text>
                </View>
                <ToneChip {...matchTypeChip(next)} />
              </View>

              <PlanetStill size={94} glow />
            </Pressable>

            <View style={styles.heroFooter}>
              <View style={styles.attendHead}>
                <View style={styles.attendanceLine}>
                  <Text style={styles.attendanceValue}>{attend}</Text>
                  <Text style={styles.capacityLabel}>/ {capacity}명 참석</Text>
                </View>
                {attendees.length > 0 && <AvatarStack people={attendees} max={4} size={30} />}
              </View>
              <View style={styles.attendanceTrack}>
                <View style={[styles.attendanceFill, { width: `${pct * 100}%` }]} />
              </View>
              <View style={styles.heroFooterRow}>
                <Text style={styles.heroFooterMeta}>
                  {isAdmin ? '이번 달 팀 참석률' : '이번 달 내 참석률'} <Text style={styles.monthRate}>{matchesLoaded && !showError ? `${monthRate}%` : '–'}</Text>
                </Text>
                <Text style={styles.heroFooterPct}>{Math.round(pct * 100)}% 모집</Text>
              </View>
              <Text style={[styles.voteStatus, { color: voteHintColor }]}>{voteHint}</Text>
              {voteRow}
            </View>
            {isAdmin && (
              <View style={styles.heroFooter}>
                <Text style={styles.heroFooterMeta}>
                  미투표 {pending}명
                  {next.vote_deadline ? ` · 투표 마감 ${ddayLabel(next.vote_deadline)}` : ''}
                </Text>
                <View style={styles.heroActionRow}>
                  <Pressable
                    disabled={pending === 0}
                    style={({ pressed }) => [styles.primaryButton, styles.fill, pending === 0 && { opacity: 0.4 }, pressed && styles.pressed]}
                    onPress={remindNotVoted}
                  >
                    <Text style={styles.primaryButtonText}>{remindState === 'sent' ? '알림을 보냈어요' : remindState === 'failed' ? '전송 실패 · 다시 시도' : '독촉 알림 보내기'}</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                    onPress={() => setRosterOpen(true)} accessibilityRole="button" accessibilityLabel="참석 명단">
                    <Ionicons name="people-outline" size={20} color={colors.textStrong} />
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                    onPress={() => navigation.navigate('Attendance', { openCreate: true })} accessibilityRole="button" accessibilityLabel="경기 만들기">
                    <Ionicons name="add" size={20} color={colors.textStrong} />
                  </Pressable>
                </View>
              </View>
            )}
          </LinearGradient>
        ) : (
          <View style={styles.emptyHero}>
            <Text style={styles.emptyTitle}>예정된 경기가 없어요</Text>
            <Text style={styles.emptySubtitle}>
              {isAdmin ? '새 경기를 만들어 참석 투표를 시작해보세요' : '총무가 경기를 만들면 여기에 보여드릴게요'}
            </Text>
            {isAdmin && (
              <Pressable
                style={({ pressed }) => [styles.primaryButton, styles.emptyButton, pressed && styles.pressed]}
                onPress={() => navigation.navigate('Attendance', { openCreate: true })}
              >
                <Text style={styles.primaryButtonText}>경기 만들기</Text>
              </Pressable>
            )}
          </View>
        )}

        {!!myShare && (
          <View style={styles.duesCard}>
            <View style={styles.duesHead}>
              <View style={{ gap: 2 }}>
                <Text style={styles.duesLabel}>
                  {myShare.markedPaid ? '입금 표시함 · 총무 확인 대기' : '내 회비'}
                  {current?.memo ? ` · ${current.memo}` : ''}
                </Text>
                <View style={styles.tileValueRow}>
                  <Text style={styles.duesAmount}>{myShare.amount.toLocaleString()}</Text>
                  <Text style={styles.tileUnit}>원</Text>
                </View>
              </View>
              {!!current?.accountNo && (
                <Text style={styles.duesAccount}>
                  {current.bankName}
                  {'\n'}
                  {current.accountNo}
                </Text>
              )}
            </View>
            <View style={styles.heroActionRow}>
              {!!current?.accountNo && (
                <Pressable
                  onPress={copyDuesAccount}
                  style={({ pressed }) => [styles.secondaryButton, styles.fill, pressed && styles.pressed]}
                >
                  <Ionicons name={duesState === 'copied' ? 'checkmark' : 'copy-outline'} size={14} color={colors.textStrong} />
                  <Text style={styles.secondaryButtonText}>{duesState === 'copied' ? '복사됐어요' : '계좌 복사'}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={handleDuesAction}
                style={({ pressed }) => [
                  myShare.markedPaid && !isAdmin ? styles.secondaryButton : styles.primaryButton,
                  styles.fill,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={myShare.markedPaid && !isAdmin ? styles.secondaryButtonText : styles.primaryButtonText}>
                  {duesState === 'failed'
                    ? '실패 · 다시 시도'
                    : isAdmin
                      ? '내 몫 입금 확인'
                      : myShare.markedPaid
                        ? '입금 표시 취소'
                        : '입금했어요'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>팀 소식</Text>
        </View>
        <View style={styles.newsCard}>
          <Pressable
            style={({ pressed }) => [styles.newsRow, pressed && styles.pressed]}
            onPress={() => navigation.navigate('Team')}
            accessibilityRole="button"
            accessibilityLabel="공지 보기"
          >
            <IconTile tone="blue" icon="megaphone-outline" />
            <View style={styles.rowBody}>
              <Text style={styles.newsLabel}>{topNotice?.is_pinned ? '고정 공지' : '공지'}</Text>
              <Text style={styles.newsTitle} numberOfLines={1}>{topNotice ? topNotice.title : '아직 공지가 없어요'}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.newsRow, styles.newsDivider, pressed && styles.pressed]}
            onPress={() => navigation.navigate('Team')}
            accessibilityRole="button"
            accessibilityLabel="투표 보기"
          >
            <IconTile tone="amber" icon="stats-chart-outline" />
            <View style={styles.rowBody}>
              <Text style={styles.newsLabel}>
                {openPoll ? `투표 진행 중 · ${openPoll.responses.length}명 참여` : '투표'}
              </Text>
              <Text style={styles.newsTitle} numberOfLines={1}>{openPoll ? openPoll.question : '진행 중인 투표가 없어요'}</Text>
            </View>
            {openPoll && !myPollAnswered ? (
              <View style={styles.newsChip}><Text style={styles.newsChipText}>참여하기</Text></View>
            ) : (
              <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
            )}
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.newsRow, styles.newsDivider, pressed && styles.pressed]}
            onPress={() => navigation.navigate('Settlement')}
            accessibilityRole="button"
            accessibilityLabel="정산 보기"
          >
            <IconTile tone="green" icon="wallet-outline" />
            <View style={styles.rowBody}>
              <Text style={styles.newsLabel} numberOfLines={1}>
                {current ? `정산 진행 중 · 1인당 ${current.perPerson.toLocaleString()}원` : '정산'}
              </Text>
              {duesSummary ? (
                <View style={styles.duesCounts}>
                  <Text style={[styles.duesCount, { color: tones[statusTone.paid].fg }]}>입금 {duesSummary.paid}</Text>
                  <Text style={[styles.duesCount, { color: tones[statusTone.unpaid].fg }]}>미납 {duesSummary.unpaid}</Text>
                  <Text style={[styles.duesCount, { color: tones[statusTone.marked].fg }]}>확인 대기 {duesSummary.marked}</Text>
                </View>
              ) : (
                <Text style={styles.newsTitle} numberOfLines={1}>진행 중인 정산이 없어요</Text>
              )}
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDim} />
          </Pressable>
        </View>

        {later.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>이후 일정</Text>
              <Pressable onPress={() => navigation.navigate('Attendance')}>
                <Text style={styles.sectionLink}>전체보기 ›</Text>
              </Pressable>
            </View>

            {later.map((m) => {
              const d = new Date(m.match_date);
              const cap = m.capacity ?? sportOf(activeTeam.team).capacity;
              const a = resolveCapacity(m.votes, cap, members.length, activeTeam.membershipId).attendCount;
              const badge = resolveBadge({ confirmed: a, capacity: cap, voteDeadline: m.vote_deadline, status: m.status });
              const chip = { text: badge, ...BADGE_TONE[badge] };

              return (
                <Pressable
                  key={m.id}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  onPress={() => navigation.navigate('Attendance')}
                >
                  <View style={styles.rowDate}>
                    <Text style={styles.rowMon}>{d.getMonth() + 1}월</Text>
                    <Text style={styles.rowDay}>{d.getDate()}</Text>
                    <Text style={styles.rowDow}>{d.toLocaleDateString('ko-KR', { weekday: 'short' }).replace('요일', '')}</Text>
                  </View>
                  <View style={styles.rowDivider} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTime}>
                      {d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </Text>
                    <View style={styles.rowMetaRow}>
                      <Text style={styles.rowMeta}>
                        {m.location ?? '장소 미정'}
                      </Text>
                      <MatchWeatherText match={m} />
                    </View>
                    <ToneChip {...matchTypeChip(m)} />
                  </View>
                  <View style={styles.rowRight}>
                    <Text style={styles.rowCount}>
                      {a}/{cap}
                    </Text>
                    <View style={[styles.rowChip, { backgroundColor: chip.bg }]}>
                      <Text style={[styles.rowChipText, { color: chip.fg }]}>{chip.text}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
      {next && votingId === next.id && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setVotingId(null)}>
          <View style={styles.voteOverlay}>
            <Pressable scaleOnPress={false} style={StyleSheet.absoluteFill} onPress={() => setVotingId(null)} accessibilityLabel="닫기" />
            <View style={styles.voteSheet}>
              <View style={styles.heroTopRow}>
                <Text style={[styles.emptyTitle, styles.spacer]}>참석 체크</Text>
                <Pressable onPress={() => setVotingId(null)} accessibilityRole="button" accessibilityLabel="닫기">
                  <Ionicons name="close" size={22} color={colors.text} />
                </Pressable>
              </View>
              <Text style={styles.heroDate}>{new Date(next.match_date).toLocaleString('ko-KR', {
                month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
              })}</Text>
              <Text style={styles.heroPlace}>{next.location ?? '장소 미정'}</Text>
              <Text style={styles.voteStatus}>{voteHint}</Text>
              {voteRow}
            </View>
          </View>
        </Modal>
      )}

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

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: size.tabBarClearance, gap: 16 },
  pressed: { opacity: 0.82 },
  spacer: { flex: 1 },

  newsCard: { ...glass, ...raised, paddingHorizontal: 16, paddingVertical: 4 },
  newsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  newsDivider: { borderTopWidth: 1, borderTopColor: colors.borderSoft },
  newsLabel: { color: colors.textDim, fontSize: 11.5, fontWeight: '700' },
  newsTitle: { color: colors.textStrong, fontSize: 14, fontWeight: '700' },
  newsChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: colors.greenSoft },
  newsChipText: { color: colors.green, fontSize: 12, fontWeight: '800' },
  duesCounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2 },
  duesCount: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  voteOverlay: { flex: 1, padding: 20, justifyContent: 'center', backgroundColor: colors.overlay },
  voteSheet: { ...glass, backgroundColor: colors.modal, padding: 20, gap: 12 },
  voteStatus: { color: colors.green, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  hero: {
    ...glass,
    borderRadius: radius.hero,
    borderWidth: 1,
    borderColor: colors.heroBorder,
    padding: 18,
    overflow: 'hidden',
    gap: 14,
  },
  heroTopRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  ddayBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.green },
  ddayText: { color: colors.bgRoot, fontSize: 15, fontWeight: '800', letterSpacing: -0.3 },
  heroLabel: { color: colors.textBody, fontSize: 12, fontWeight: '600' },
  weatherChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.fillMuted,
  },
  weatherText: { color: colors.textBody, fontSize: 12, fontWeight: '600' },

  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroMainLeft: { flex: 1, gap: 5 },
  heroTime: {
    color: colors.text,
    fontSize: 38, // 360px 폭에서 '오후 10:30'이 행성 옆에 한 줄로 들어가는 크기
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'],
  },
  heroDate: { color: colors.textStrong, fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  heroPlaceRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroPlace: { color: colors.textBody, fontSize: 12.5, fontWeight: '600', flexShrink: 1 },

  attendHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  attendanceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  attendanceValue: { color: colors.green, fontSize: 64, lineHeight: 64, fontWeight: '800', letterSpacing: -2.5, fontVariant: ['tabular-nums'] },
  capacityLabel: { color: colors.textBody, fontSize: 17, fontWeight: '800' },
  attendanceTrack: { height: 6, borderRadius: 3, backgroundColor: alpha(colors.text, 0.1), overflow: 'hidden' },
  attendanceFill: { height: '100%', backgroundColor: colors.green, borderRadius: 3 },

  heroFooter: {
    gap: 9,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: alpha(colors.text, 0.07),
  },
  heroFooterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' },
  heroFooterMeta: { color: colors.textBody, fontSize: 12, fontWeight: '600' },
  monthRate: { fontSize: 16, fontWeight: '800' },
  heroFooterPct: { color: colors.green, fontSize: 12, fontWeight: '700' },
  heroActionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  primaryButton: {
    minHeight: 44,
    borderRadius: radius.button,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },
  secondaryButton: {
    height: 44,
    borderRadius: radius.button,
    backgroundColor: colors.fillMuted,
    borderWidth: 1,
    borderColor: colors.borderControl,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: colors.textStrong, fontSize: 13.5, fontWeight: '800' },
  duesCard: {
    ...glass,
    borderColor: colors.goldLine,
    padding: 16,
    gap: 12,
  },
  duesHead: { gap: 8 },
  duesLabel: { color: colors.gold, fontSize: 12, fontWeight: '700' },
  duesAmount: { flexShrink: 1, color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  duesAccount: { color: colors.textMuted, fontSize: 12, fontWeight: '600', textAlign: 'left', lineHeight: 17 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.button,
    backgroundColor: alpha(colors.text, 0.07),
    borderWidth: 1,
    borderColor: colors.greenLine,
    alignItems: 'center',
    justifyContent: 'center',
  },


  emptyHero: {
    ...glass,
    borderRadius: radius.hero,
    padding: 20,
    gap: 6,
  },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  emptySubtitle: { color: colors.textMuted, fontSize: 12.5, fontWeight: '500', lineHeight: 19 },
  // flex: 0 으로 되돌리던 방식은 웹에서 flex-basis 0 이 되어 버튼 높이가 0으로 접혔다
  emptyButton: { marginTop: 10 },
  fill: { flex: 1 },

  tileValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  tileUnit: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: { color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.6 },
  sectionLink: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...glass,
    borderRadius: radius.tile,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  rowDate: { width: 44, alignItems: 'center', gap: 1 },
  rowMon: { color: colors.green, fontSize: 12, fontWeight: '800' },
  rowDay: {
    color: colors.text,
    fontSize: 26,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  rowDow: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  rowDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border },
  rowBody: { flex: 1, minWidth: 0, gap: 3 },
  rowTime: {
    color: colors.textStrong,
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowMeta: { color: colors.textBody, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  rowCount: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  rowChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  rowChipText: { fontSize: 12, fontWeight: '800' },
});
