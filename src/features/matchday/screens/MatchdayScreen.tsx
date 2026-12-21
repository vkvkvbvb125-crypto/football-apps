// src/features/matchday/screens/MatchdayScreen.tsx — 가운데 행성 버튼 = 매치데이
// 경기 하나의 하루를 단계(경기 전 → 당일 → 종료 후)에 따라 자동으로 바꿔 보여 준다. 맨 위 "지금 할 일" 한 줄이 5초 안에 답.
// 기존 기능을 그대로 재사용: 참석 투표(attendanceStore·VoteButtons·capacity), 날씨(HomeScreen useMatchWeather),
// 팀 나누기(assignmentStore·TeamSplitCard), 타이머(TimerPanel), 정산(settlementStore → 정산 화면으로 이동).
// 새로 더한 것: 체크인·득점/도움·쿼터 종료·MVP 기록(matchdayStore, 서버에 테이블 없으면 기기 안에서만).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { PlanetStill } from '../../../components/PlanetStill';
import { ToneChip } from '../../../components/ToneChip';
import { glass, colors, radius, alpha, size, gradients, tones } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useAssignmentStore } from '../../assignment/stores/assignmentStore';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { voteWithToast } from '../../attendance/voteToast';
import { VoteButtons } from '../../attendance/components/VoteButtons';
import { matchTypeChip } from '../../attendance/components/ScheduleRow';
import { attendButtonLabel, resolveCapacity } from '../../attendance/utils/capacity';
import { TeamSplitCard } from '../../assignment/components/TeamSplitCard';
import { TimerPanel } from '../../timer/components/TimerPanel';
import { ddayLabel, useMatchWeather } from '../../home/screens/HomeScreen';
import { sportOf } from '../../../lib/sport';
import { flushStoredRecords, useMatchdayStore } from '../stores/matchdayStore';
import { GoalRecorder, sideLabel, type SidePlayer } from '../components/GoalRecorder';
import {
  OPP,
  US,
  currentQuarter,
  goalSides,
  matchdayPhase,
  mvpWinners,
  nextAction,
  pickMatchdayMatch,
  scoreBySide,
  splitMatches,
  type MatchdayPhase,
  type NextActionKey,
} from '../utils/matchday';

const PHASES: { key: MatchdayPhase; label: string }[] = [
  { key: 'pre', label: '경기 전' },
  { key: 'day', label: '경기 당일' },
  { key: 'post', label: '경기 후' },
];

const ACTION_COPY: Record<NextActionKey, { title: string; icon: 'hand-left-outline' | 'shuffle' | 'checkmark-circle-outline' | 'football-outline' | 'trophy-outline' | 'card-outline' | 'document-text-outline' | 'time-outline' }> = {
  vote: { title: '참석 여부를 알려주세요', icon: 'hand-left-outline' },
  split: { title: '팀을 나눠주세요', icon: 'shuffle' },
  checkin: { title: '도착했으면 체크인', icon: 'checkmark-circle-outline' },
  record: { title: '경기 기록 중', icon: 'football-outline' },
  mvp: { title: '오늘의 MVP를 뽑아주세요', icon: 'trophy-outline' },
  settle: { title: '정산을 만들어주세요', icon: 'card-outline' },
  report: { title: '경기 리포트', icon: 'document-text-outline' },
  wait: { title: '경기를 기다리는 중', icon: 'time-outline' },
};

const MINUTE = 60_000;

export function MatchdayScreen({ navigation }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const isAdmin = activeTeam?.role === 'admin';
  const me = activeTeam?.membershipId;

  const matches = useAttendanceStore((s) => s.matches);
  const matchesLoaded = useAttendanceStore((s) => s.loaded);
  const matchesError = useAttendanceStore((s) => s.error);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const updateMatchStatus = useAttendanceStore((s) => s.updateMatchStatus);

  const assignments = useAssignmentStore((s) => s.assignments);
  const splitError = useAssignmentStore((s) => s.error);
  const loadAssignments = useAssignmentStore((s) => s.loadAssignments);
  const randomize = useAssignmentStore((s) => s.randomize);

  const settlementCurrent = useSettlementStore((s) => s.current);
  const settlementPast = useSettlementStore((s) => s.past);
  const loadSettlements = useSettlementStore((s) => s.load);

  const rec = useMatchdayStore();
  const scrollRef = useRef<ScrollView>(null);

  // 단계가 시간에 따라 저절로 넘어가도록 1분마다 다시 판정
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      // 통신이 끊겨 기기에 보관한 기록을 자동으로 다시 올린다
      const s = useMatchdayStore.getState();
      if (s.available === false && s.matchId) void s.load(s.matchId);
      void flushStoredRecords();
    }, MINUTE);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!activeTeam) return;
    (async () => {
      await loadMatches();
      await loadAssignments();
    })();
    loadMembers();
    loadSettlements(activeTeam.team.id, activeTeam.membershipId);
    // 지난 경기·다른 경기의 기기 보관 기록도 진입 때마다 올려 본다
    void flushStoredRecords();
  }, [activeTeam?.team.id]);

  const match = useMemo(() => pickMatchdayMatch(matches, now), [matches, now]);
  const phase = match ? matchdayPhase(match, now) : null;

  useEffect(() => {
    if (match) rec.load(match.id);
  }, [match?.id]);

  const weather = useMatchWeather(match && phase !== 'post' ? match : null);

  const capacity = match?.capacity ?? sportOf(activeTeam?.team).capacity;
  const cap = match ? resolveCapacity(match.votes, capacity, members.length, me) : null;
  const myVote = match?.votes.find((v) => v.team_member_id === me)?.status ?? null;
  const voteClosed = !!match && (match.status !== 'open' || (!!match.vote_deadline && Date.parse(match.vote_deadline) <= now));
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.displayName ?? '게스트';

  const recMine = rec.matchId === match?.id;
  const goals = recMine ? rec.goals : [];
  const quarters = recMine ? rec.quarters : [];
  const checkins = recMine ? rec.checkins : [];
  const mvpVotes = recMine ? rec.mvpVotes : [];
  const checkedIn = new Set(checkins.map((c) => c.team_member_id));
  const matchAssignments = assignments.filter((a) => a.match_id === match?.id);
  const otherSplits = splitMatches(matches, match?.id, now);
  const sides = match ? goalSides(match) : [];
  const score = scoreBySide(goals, sides, recMine ? rec.unlisted : {});
  const quarter = currentQuarter(quarters);
  const external = sides.includes(OPP);
  const players: SidePlayer[] = external
    ? (cap?.confirmed ?? []).map((id) => ({ id, name: nameOf(id), side: US }))
    : matchAssignments.map((a) => ({ id: a.team_member_id, name: nameOf(a.team_member_id), side: a.group_label }));
  const myMvp = mvpVotes.find((v) => v.voter_id === me)?.candidate_id ?? null;
  const settlement = [settlementCurrent, ...settlementPast].find((s) => s?.matchId === match?.id) ?? null;

  const action =
    match && phase
      ? nextAction({
          phase,
          isAdmin: !!isAdmin,
          myVote,
          voteClosed,
          hasAssignments: external || matchAssignments.length > 0,
          checkedIn: !!me && checkedIn.has(me),
          amConfirmed: !!me && !!cap?.confirmed.includes(me),
          myMvpVoted: !!myMvp,
          hasSettlement: !!settlement,
        })
      : null;

  if (!activeTeam) return null;

  const body = () => {
    if (!matchesLoaded && matches.length === 0) return <LoadingState />;
    if (matchesError && matches.length === 0)
      return <EmptyState title="경기 정보를 불러오지 못했어요" subtitle="네트워크 상태를 확인한 뒤 다시 시도해주세요" actionLabel="다시 시도" onAction={loadMatches} />;
    if (!match || !phase || !cap)
      return (
        <EmptyState
          title="예정된 경기가 없어요"
          subtitle={isAdmin ? '경기를 만들면 여기서 경기 하루를 이어서 진행해요' : '총무가 경기를 만들면 여기에 보여드릴게요'}
          actionLabel={isAdmin ? '경기 만들기' : '일정 보기'}
          onAction={() => navigation.navigate('Attendance', isAdmin ? { openCreate: true } : undefined)}
        />
      );

    const d = new Date(match.match_date);
    const timeLabel = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
    const dateLabel = d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
    const copy = ACTION_COPY[action!];
    const actionSub: Record<NextActionKey, string> = {
      vote: match.vote_deadline ? `투표 마감 ${ddayLabel(match.vote_deadline)}` : '정원이 차면 대기로 들어가요',
      split: `확정 ${cap.attendCount}명 · 실력 균형 자동 분배`,
      checkin: `${timeLabel} 킥오프 · ${match.location ?? '장소 미정'}`,
      record: isAdmin ? '득점자 → 도움 순서로 두 번 탭' : `${quarter}쿼터 · 실시간 스코어`,
      mvp: '함께 뛴 사람 중 한 명을 골라요',
      settle: `확정 참석 ${cap.attendCount}명 기준으로 나눠요`,
      report: settlement ? `정산 ${settlement.status === 'done' ? '완료' : '진행 중'}` : '정산은 총무가 만들어요',
      wait: myVote === 'attend' ? (cap.myWaitPosition > 0 ? `대기 ${cap.myWaitPosition}번` : '참석 확정') : '응답 완료',
    };
    const actionButton: Partial<Record<NextActionKey, { label: string; onPress: () => void }>> = {
      split: isAdmin ? { label: '랜덤 분배', onPress: () => randomize(match.id) } : undefined,
      checkin: me ? { label: '체크인', onPress: () => rec.toggleCheckin(me) } : undefined,
      settle: { label: '정산으로', onPress: () => navigation.navigate('Settlement') },
    };
    const btn = actionButton[action!];

    return (
      <View style={styles.stack}>
        {/* 단계 표시 — 상태에 따라 자동으로 넘어간다 */}
        <View style={styles.stepper} accessibilityRole="progressbar" accessibilityLabel={`매치데이 단계: ${PHASES.find((p) => p.key === phase)!.label}`}>
          {PHASES.map((p, i) => {
            const on = p.key === phase;
            const done = PHASES.findIndex((x) => x.key === phase) > i;
            return (
              <View key={p.key} style={[styles.step, on && styles.stepOn]}>
                <Ionicons name={done ? 'checkmark-circle' : on ? 'radio-button-on' : 'ellipse-outline'} size={14} color={on || done ? colors.green : colors.textFaint} />
                <Text style={[styles.stepText, (on || done) && { color: on ? colors.green : colors.textMuted }]}>{p.label}</Text>
              </View>
            );
          })}
        </View>

        {/* 지금 할 일 */}
        <LinearGradient colors={gradients.hero} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.ddayBadge}>
              <Text style={styles.ddayText}>{ddayLabel(match.match_date)}</Text>
            </View>
            <Text style={styles.heroMeta} numberOfLines={1}>
              {dateLabel} {timeLabel} · {match.location ?? '장소 미정'}
            </Text>
          </View>
          <View style={styles.heroMain}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.nowLabel}>지금 할 일</Text>
              <View style={styles.nowRow}>
                <Ionicons name={copy.icon} size={20} color={colors.green} />
                <Text style={styles.nowTitle}>{copy.title}</Text>
              </View>
              <Text style={styles.nowSub}>{actionSub[action!]}</Text>
            </View>
            <PlanetStill size={72} glow />
          </View>
          {action === 'vote' && (
            <VoteButtons myVote={myVote} attendLabel={attendButtonLabel(cap, myVote)} waiting={cap.myWaitPosition > 0} onVote={(st) => voteWithToast(match.id, st)} />
          )}
          {!!btn && (
            <Pressable onPress={btn.onPress} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Text style={styles.primaryText}>{btn.label}</Text>
            </Pressable>
          )}
        </LinearGradient>

        {rec.available === false && (
          <View style={styles.notice}>
            <Ionicons name="cloud-offline-outline" size={16} color={tones.amber.fg} />
            <Text style={styles.noticeText}>
              {rec.noTables
                ? `서버에 아직 기록 저장 공간이 없어요 · 기록 ${rec.pending}건은 이 기기에 보관돼요(앱을 다시 켜도 유지). 서버 업데이트 뒤 다시 시도하면 올라가요`
                : `서버에 아직 못 올린 기록 ${rec.pending}건이 이 기기에 보관돼 있어요(앱을 다시 켜도 유지). 연결되면 자동으로 올라가요`}
            </Text>
            <Pressable onPress={rec.retry} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.noticeAction}>다시 시도</Text>
            </Pressable>
          </View>
        )}
        {!!rec.error && <Text style={styles.errorText}>{rec.error}</Text>}
        {rec.stuckElsewhere > 0 && <Text style={styles.errorText}>다른 경기 기록 {rec.stuckElsewhere}건을 서버에 올리지 못했어요 · 이 기기에만 남아 있어요</Text>}
        {/* 서버가 거절한 기록은 자동으로 다시 보내지 않는다 — 선수·권한을 바로잡은 뒤 눌러서 보낸다 */}
        {rec.stuck + rec.stuckElsewhere > 0 && rec.available !== false && (
          <Pressable onPress={rec.retry} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
            <Text style={styles.noticeAction}>다시 시도</Text>
          </Pressable>
        )}
        {!!splitError && <Text style={styles.errorText}>{splitError}</Text>}

        {phase === 'pre' && (
          <>
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>참석 현황</Text>
                <ToneChip {...matchTypeChip(match)} />
              </View>
              <View style={styles.attendLine}>
                <Text style={styles.bigNum}>{cap.attendCount}</Text>
                <Text style={styles.capText}>/ {capacity}명 확정</Text>
                <View style={{ flex: 1 }} />
                {!!weather && <Text style={styles.weather}>{weather}</Text>}
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.min(1, cap.attendCount / Math.max(1, capacity)) * 100}%` }]} />
              </View>
              <View style={styles.statRow}>
                <Stat label="대기" value={`${cap.waitlist.length}명`} />
                <Stat label="불참" value={`${cap.absentCount}명`} />
                <Stat label="미응답" value={`${cap.pendingCount}명`} />
                <Stat label="마감" value={match.vote_deadline ? ddayLabel(match.vote_deadline) : '없음'} />
              </View>
              {cap.waitlist.length > 0 && (
                <Text style={styles.cardSub}>대기: {cap.waitlist.map((id, i) => `${i + 1}. ${nameOf(id)}`).join('  ')}</Text>
              )}
              {action !== 'vote' && !voteClosed && (
                <VoteButtons myVote={myVote} attendLabel={attendButtonLabel(cap, myVote)} waiting={cap.myWaitPosition > 0} onVote={(st) => voteWithToast(match.id, st)} />
              )}
            </View>
            {!external && <TeamSplitCard match={match} />}
          </>
        )}

        {phase === 'day' && (
          <>
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>체크인</Text>
                <Text style={styles.cardCount}>{cap.confirmed.filter((id) => checkedIn.has(id)).length} / {cap.confirmed.length}</Text>
              </View>
              <View style={styles.chips}>
                {cap.confirmed.map((id) => {
                  const on = checkedIn.has(id);
                  const can = isAdmin || id === me;
                  return (
                    <Pressable
                      key={id}
                      disabled={!can}
                      onPress={() => rec.toggleCheckin(id)}
                      accessibilityRole="checkbox"
                      aria-checked={on}
                      accessibilityLabel={`${nameOf(id)} 체크인`}
                      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
                    >
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={14} color={on ? colors.green : colors.textFaint} />
                      <Text style={[styles.chipText, on && { color: colors.text }]}>{nameOf(id)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {!!weather && <Text style={styles.cardSub}>경기 시각 날씨 {weather}</Text>}
            </View>

            {!external && <TeamSplitCard match={match} />}

            {/* 예전 경기운영 화면처럼 카드 없이 — 카드 안에선 링 폭이 모자라 글자가 잘린다 */}
            <TimerPanel
              key={match.id}
              initialQuarterMinutes={match.quarter_minutes}
              quarter={quarter}
              onQuarterEnd={() => {}}
              scoreA={score[sides[0]] ?? 0}
              scoreB={score[sides[1]] ?? 0}
              onPressScore={() => scrollRef.current?.scrollToEnd()}
              isAdmin={!!isAdmin}
            />

            <GoalRecorder
              sides={sides}
              score={score}
              scoreKey={`${match.id}:${recMine ? rec.available : null}`}
              players={players}
              goals={goals}
              quarter={quarter}
              isAdmin={!!isAdmin}
              opponentName={match.opponent_name}
              nameOf={nameOf}
              onGoal={(g) => rec.addGoal({ ...g, quarter })}
              onUndo={rec.removeGoal}
            />

            {isAdmin && (
              <View style={styles.row}>
                <Pressable onPress={() => rec.endQuarter(quarter)} style={({ pressed }) => [styles.secondary, styles.flex, pressed && styles.pressed]}>
                  <Text style={styles.secondaryText}>{quarter}쿼터 종료 저장</Text>
                </Pressable>
                <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={({ pressed }) => [styles.primary, styles.flex, pressed && styles.pressed]}>
                  <Text style={styles.primaryText}>경기 종료</Text>
                </Pressable>
              </View>
            )}
          </>
        )}

        {phase === 'post' && isAdmin && match.status !== 'completed' && (
          // 시간이 지나 자동으로 '종료 후'가 됐어도 총무가 종료 처리를 마칠 수 있게 (MVP 투표는 종료 처리 없이도 열려 있음)
          <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <Text style={styles.secondaryText}>경기 종료 처리</Text>
          </Pressable>
        )}
        {phase === 'post' && (
          <PostMatch
            sides={sides}
            score={score}
            external={external}
            opponentName={match.opponent_name}
            goals={goals}
            quarters={quarters.length}
            checkinCount={checkins.length}
            candidates={(checkins.length > 0 ? checkins.map((c) => c.team_member_id) : cap.confirmed).filter((id) => id !== me)}
            myMvp={myMvp}
            mvpVotes={mvpVotes}
            nameOf={nameOf}
            onVote={rec.voteMvp}
            settlementLabel={
              settlement
                ? `${settlement.status === 'done' ? '정산 완료' : '정산 진행 중'} · 1인 ${settlement.perPerson.toLocaleString()}원 · 미납 ${settlement.shares.filter((x) => !x.paid).length}명`
                : isAdmin
                  ? '아직 정산이 없어요 · 확정 참석자 기준으로 만들어요'
                  : '총무가 정산을 만들면 알려드릴게요'
            }
            onSettle={() => navigation.navigate('Settlement')}
            records={rec.memberRecords}
          />
        )}

        {/* 다른 경기도 미리 나눌 수 있게 (예전 경기운영 화면의 경기별 카드) */}
        {otherSplits.map((m) => (
          <TeamSplitCard
            key={m.id}
            match={m}
            title={new Date(m.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}
          />
        ))}
      </View>
    );
  };

  return (
    <ScreenGradient>
      <TabHeader title="매치데이" />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {body()}
      </ScrollView>
    </ScreenGradient>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

interface PostProps {
  sides: string[];
  score: Record<string, number>;
  external: boolean;
  opponentName?: string | null;
  goals: { scorer_id: string | null; assist_id: string | null; own_goal?: boolean }[];
  quarters: number;
  checkinCount: number;
  candidates: string[];
  myMvp: string | null;
  mvpVotes: { candidate_id: string }[];
  nameOf: (id: string | null) => string;
  onVote: (id: string) => void;
  settlementLabel: string;
  onSettle: () => void;
  records: { team_member_id: string; goals: number; assists: number; mvps: number }[];
}

function PostMatch(p: PostProps) {
  const winners = mvpWinners(p.mvpVotes);
  const count = (id: string) => p.mvpVotes.filter((v) => v.candidate_id === id).length;
  const top = Math.max(...p.sides.map((s) => p.score[s] ?? 0));
  const leaders = p.sides.filter((s) => (p.score[s] ?? 0) === top);
  const total = p.sides.reduce((n, s) => n + (p.score[s] ?? 0), 0); // 득점자 없이 점수만 적은 골도 포함
  const result = leaders.length > 1 ? '무승부' : `${sideLabel(leaders[0], p.external, p.opponentName)} 승리`;
  // 이번 경기 득점·도움 순위
  const tally = new Map<string, { g: number; a: number }>();
  p.goals.forEach((g) => {
    if (g.scorer_id && !g.own_goal) tally.set(g.scorer_id, { g: (tally.get(g.scorer_id)?.g ?? 0) + 1, a: tally.get(g.scorer_id)?.a ?? 0 });
    if (g.assist_id) tally.set(g.assist_id, { g: tally.get(g.assist_id)?.g ?? 0, a: (tally.get(g.assist_id)?.a ?? 0) + 1 });
  });
  const ranked = [...tally].sort((a, b) => b[1].g - a[1].g || b[1].a - a[1].a).slice(0, 5);
  const leaderboard = (key: 'goals' | 'assists' | 'mvps') =>
    [...p.records].filter((r) => r[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 3);

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>경기 리포트</Text>
        <View style={styles.reportScore}>
          {p.sides.map((s, i) => (
            <Text key={s} style={styles.reportNum}>
              {i > 0 ? ' : ' : ''}
              {p.score[s] ?? 0}
            </Text>
          ))}
        </View>
        <Text style={styles.reportResult}>{total === 0 ? '기록된 골이 없어요' : result}</Text>
        <View style={styles.statRow}>
          <Stat label="골" value={`${total}`} />
          <Stat label="저장된 쿼터" value={`${p.quarters}`} />
          <Stat label="체크인" value={`${p.checkinCount}명`} />
        </View>
        {ranked.map(([id, t]) => (
          <View key={id} style={styles.rankRow}>
            <Text style={styles.rankName}>{p.nameOf(id)}</Text>
            <Text style={styles.rankVal}>
              {t.g > 0 ? `${t.g}골` : ''}
              {t.g > 0 && t.a > 0 ? ' · ' : ''}
              {t.a > 0 ? `${t.a}도움` : ''}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>MVP 투표</Text>
          <Text style={styles.cardCount}>{p.mvpVotes.length}표</Text>
        </View>
        {winners.length > 0 && (
          <Text style={styles.mvpLead}>
            🏆 {winners.map(p.nameOf).join(', ')} {winners.length > 1 ? '공동 선두' : '선두'}
          </Text>
        )}
        <View style={styles.chips}>
          {p.candidates.map((id) => {
            const on = p.myMvp === id;
            return (
              <Pressable
                key={id}
                onPress={() => p.onVote(id)}
                accessibilityRole="radio"
                aria-checked={on}
                accessibilityLabel={`${p.nameOf(id)} MVP 투표`}
                style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
              >
                {on && <Ionicons name="trophy" size={13} color={colors.green} />}
                <Text style={[styles.chipText, on && { color: colors.text }]}>{p.nameOf(id)}</Text>
                {count(id) > 0 && <Text style={styles.chipCount}>{count(id)}</Text>}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>정산</Text>
        </View>
        <Text style={styles.cardSub}>{p.settlementLabel}</Text>
        <Pressable onPress={p.onSettle} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
          <Text style={styles.secondaryText}>정산 화면으로</Text>
        </Pressable>
      </View>

      {p.records.some((r) => r.goals + r.assists + r.mvps > 0) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>팀 누적 기록</Text>
          {(['goals', 'assists', 'mvps'] as const).map((k) => {
            const list = leaderboard(k);
            if (list.length === 0) return null;
            return (
              <View key={k} style={styles.rankRow}>
                <Text style={styles.rankKey}>{k === 'goals' ? '득점' : k === 'assists' ? '도움' : 'MVP'}</Text>
                <Text style={styles.rankName} numberOfLines={1}>
                  {list.map((r) => `${p.nameOf(r.team_member_id)} ${r[k]}`).join(' · ')}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: size.tabBarClearance },
  stack: { gap: 14 },
  pressed: { opacity: 0.8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  errorText: { color: colors.danger, fontSize: 12.5, textAlign: 'center' },

  stepper: {
    flexDirection: 'row', gap: 6, padding: 4, borderRadius: radius.button,
    backgroundColor: colors.cardAlt, borderWidth: 1, borderColor: colors.border,
  },
  step: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, borderRadius: 11, borderWidth: 1, borderColor: 'transparent' },
  stepOn: { backgroundColor: colors.greenSurface, borderColor: colors.greenDeep },
  stepText: { color: colors.textFaint, fontSize: 12.5, fontWeight: '800' },

  hero: { borderRadius: radius.hero, padding: 18, gap: 14, borderWidth: 1, borderColor: colors.heroBorder },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ddayBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.green },
  ddayText: { color: colors.bgRoot, fontSize: 11.5, fontWeight: '900' },
  heroMeta: { flex: 1, color: colors.textBody, fontSize: 12.5, fontWeight: '700' },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nowLabel: { color: colors.textMuted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.4 },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nowTitle: { flex: 1, color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.6 },
  nowSub: { color: colors.textBody, fontSize: 13, fontWeight: '600' },

  primary: { height: size.control, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  primaryText: { color: colors.bgRoot, fontSize: 14, fontWeight: '800' },
  secondary: {
    height: size.control, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl,
  },
  secondaryText: { color: colors.textStrong, fontSize: 13.5, fontWeight: '800' },

  notice: {
    flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.tile,
    backgroundColor: tones.amber.bg, borderWidth: 1, borderColor: tones.amber.line,
  },
  noticeText: { flex: 1, color: colors.textStrong, fontSize: 12.5, fontWeight: '600' },
  noticeAction: { color: tones.amber.fg, fontSize: 12.5, fontWeight: '800' },

  card: { ...glass, padding: 16, gap: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  cardSub: { color: colors.textMuted, fontSize: 12.5, fontWeight: '600' },
  cardCount: { color: colors.green, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },

  attendLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bigNum: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  capText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  weather: { color: colors.textBody, fontSize: 13, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.greenTrack, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.green },
  statRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.fillSubtle },
  statValue: { color: colors.textStrong, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '700' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 12, borderRadius: 12,
    backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl,
  },
  chipOn: { backgroundColor: colors.greenSurface, borderColor: colors.greenDeep },
  chipText: { color: colors.textBody, fontSize: 13, fontWeight: '700' },
  chipCount: { color: colors.green, fontSize: 12, fontWeight: '800', marginLeft: 2 },

  reportScore: { flexDirection: 'row', justifyContent: 'center' },
  reportNum: { color: colors.text, fontSize: 44, fontWeight: '800', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  reportResult: { color: colors.green, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  rankKey: { width: 34, color: colors.textFaint, fontSize: 12, fontWeight: '800' },
  rankName: { flex: 1, color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  rankVal: { color: colors.textMuted, fontSize: 12.5, fontWeight: '700' },
  mvpLead: { color: colors.gold, fontSize: 13.5, fontWeight: '800' },
});
