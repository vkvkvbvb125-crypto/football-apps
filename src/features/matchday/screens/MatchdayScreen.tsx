// src/features/matchday/screens/MatchdayScreen.tsx — 가운데 행성 버튼 = 매치데이
// 경기 하나의 하루를 단계(경기 전 → 당일 → 종료 후)에 따라 자동으로 바꿔 보여 준다. 경기 중엔 점수·타이머가 맨 위, 카드는 누르는 곳에만.
// 기존 기능을 그대로 재사용: 참석 투표(attendanceStore·VoteButtons·capacity), 날씨(HomeScreen useMatchWeather),
// 팀 나누기(assignmentStore·TeamSplitCard), 타이머(TimerPanel), 정산(settlementStore → 정산 화면으로 이동).
// 새로 더한 것: 체크인·득점/도움·쿼터 종료·MVP 기록(matchdayStore, 서버에 테이블 없으면 기기 안에서만).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { PlanetStill } from '../../../components/PlanetStill';
import { glass, colors, radius, size, tones } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useAssignmentStore } from '../../assignment/stores/assignmentStore';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { voteWithToast } from '../../attendance/voteToast';
import { VoteButtons } from '../../attendance/components/VoteButtons';
import { matchTypeChip } from '../../attendance/components/ScheduleRow';
import { attendButtonLabel, resolveCapacity } from '../../attendance/utils/capacity';
import { GROUP_COLOR, TeamSplitCard } from '../../assignment/components/TeamSplitCard';
import { TimerPanel } from '../../timer/components/TimerPanel';
import { ddayLabel, useMatchWeather } from '../../home/screens/HomeScreen';
import { sportOf } from '../../../lib/sport';
import { flushStoredRecords, useMatchdayStore } from '../stores/matchdayStore';
import { GoalLog, GoalPad, sideLabel, type SidePlayer } from '../components/GoalRecorder';
import {
  OPP,
  US,
  currentQuarter,
  goalSides,
  localNotice,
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

    const tint = (s: string, i: number) => (s === OPP ? colors.blue : GROUP_COLOR[i % GROUP_COLOR.length]);
    const labels = sides.map((s) => sideLabel(s, external, match.opponent_name));
    const arrived = cap.confirmed.filter((id) => checkedIn.has(id)).length;
    const voteUi = (
      <VoteButtons large myVote={myVote} attendLabel={attendButtonLabel(cap, myVote)} waiting={cap.myWaitPosition > 0} onVote={(st) => voteWithToast(match.id, st)} />
    );
    const nowText = (
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.nowLabel}>지금 할 일</Text>
        <Text style={styles.nowTitle}>{copy.title}</Text>
        <Text style={styles.sub}>{actionSub[action!]}</Text>
      </View>
    );
    // 누를 것이 있으면 카드, 안내뿐이면 카드 없이 한 줄
    const nowCard = action === 'mvp' ? null : action === 'vote' || btn ? (
      <View style={styles.card}>
        {nowText}
        {action === 'vote' && voteUi}
        {!!btn && <Pressable onPress={btn.onPress} style={styles.solid}><Text style={styles.solidText}>{btn.label}</Text></Pressable>}
      </View>
    ) : nowText;

    return (
      <View style={styles.stack}>
        <View style={{ gap: 12 }}>
          <View style={styles.steps} accessibilityRole="progressbar" accessibilityLabel={`매치데이 단계: ${PHASES.find((p) => p.key === phase)!.label}`}>
            {PHASES.map((p, i) => {
              const at = PHASES.findIndex((x) => x.key === phase);
              return (
                <View key={p.key} style={[styles.step, { borderTopColor: i <= at ? colors.green : colors.border }]}>
                  {i < at && <Ionicons name="checkmark" size={14} color={colors.green} />}
                  <Text style={[styles.stepText, i <= at && { color: i === at ? colors.green : colors.textMuted }]}>{p.label}</Text>
                </View>
              );
            })}
          </View>
          {phase !== 'pre' && (
            <Text style={styles.sub}>
              <Text style={styles.today}>{ddayLabel(match.match_date)}</Text>  {dateLabel} {timeLabel} · {match.location ?? '장소 미정'}
            </Text>
          )}
        </View>

        {rec.available === false && (
          <View style={styles.notice}>
            <Ionicons name="cloud-offline-outline" size={16} color={tones.amber.fg} />
            <Text style={styles.noticeText}>{localNotice(rec)}</Text>
            <Pressable onPress={rec.retry} accessibilityRole="button"><Text style={styles.noticeAction}>다시 시도</Text></Pressable>
          </View>
        )}
        {rec.device === 'failed' && <Text style={styles.errorText}>기록이 아직 기기에 저장되지 않았어요 · 지금 앱을 닫으면 사라질 수 있어요</Text>}
        {!!rec.error && <Text style={styles.errorText}>{rec.error}</Text>}
        {rec.stuckElsewhere > 0 && <Text style={styles.errorText}>다른 경기 기록 {rec.stuckElsewhere}건을 서버에 올리지 못했어요 · 이 기기에만 남아 있어요</Text>}
        {rec.stuck + rec.stuckElsewhere > 0 && rec.available !== false && (
          <Pressable onPress={rec.retry} accessibilityRole="button" style={{ alignSelf: 'center' }}><Text style={styles.noticeAction}>다시 시도</Text></Pressable>
        )}
        {!!splitError && <Text style={styles.errorText}>{splitError}</Text>}

        {phase === 'pre' && (
          <>
            <View>
              <View style={styles.planet}><PlanetStill size={96} glow /></View>
              <View style={styles.badge}><Text style={styles.badgeText}>{ddayLabel(match.match_date)}</Text></View>
              <Text style={styles.poster}>{timeLabel}</Text>
              <Text style={styles.posterDate}>{dateLabel}</Text>
              <Text style={[styles.sub, { marginTop: 8 }]}>{match.location ?? '장소 미정'} · <Text style={{ color: tones[matchTypeChip(match).tone].fg }}>{matchTypeChip(match).label}</Text>{weather ? ` · ${weather}` : ''}</Text>
            </View>
            {nowCard}
            <View style={{ gap: 14 }}>
              <Text style={styles.h2}>참석 현황</Text>
              <View style={styles.baseline}>
                <Text style={styles.big}>{cap.attendCount}</Text>
                <Text style={styles.unit}>/ {capacity}명 확정</Text>
              </View>
              <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(1, cap.attendCount / Math.max(1, capacity)) * 100}%` }]} /></View>
              <Stats items={[['대기', `${cap.waitlist.length}명`], ['불참', `${cap.absentCount}명`], ['미응답', `${cap.pendingCount}명`], ['마감', match.vote_deadline ? ddayLabel(match.vote_deadline) : '없음']]} />
              {cap.waitlist.length > 0 && <Text style={[styles.sub, { color: colors.textMuted }]}>대기: {cap.waitlist.map((id, i) => `${i + 1}. ${nameOf(id)}`).join('  ')}</Text>}
            </View>
            {action !== 'vote' && !voteClosed && <View style={styles.card}>{voteUi}</View>}
            {!external && <TeamSplitCard match={match} />}
          </>
        )}

        {phase === 'day' && (
          <>
            {/* 점수·타이머를 맨 위에 — 세 팀 이상이면 시간 아래 점수 줄 */}
            <TimerPanel
              key={match.id}
              initialQuarterMinutes={match.quarter_minutes}
              quarter={quarter}
              onQuarterEnd={() => {}}
              sides={sides.map((s, i) => ({ key: s, label: labels[i], tint: tint(s, i), score: score[s] ?? 0, scorers: scorerNames(goals, s, nameOf) }))}
              isAdmin={!!isAdmin}
              scoreKey={`${match.id}:${recMine ? rec.available : null}`}
              onEndQuarter={() => rec.endQuarter(quarter)}
            />
            {nowCard}
            {isAdmin && <GoalPad sides={sides} players={players} opponentName={match.opponent_name} nameOf={nameOf} onGoal={(g) => rec.addGoal({ ...g, quarter })} />}
            <View style={{ gap: 12 }}>
              <GoalLog sides={sides} goals={goals} isAdmin={!!isAdmin} opponentName={match.opponent_name} nameOf={nameOf} onUndo={rec.removeGoal} />
              {isAdmin && (
                <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={[styles.ghost, { backgroundColor: colors.green, borderColor: colors.green }]}><Text style={[styles.ghostText, { color: colors.bgRoot }]}>경기 종료</Text></Pressable>
              )}
            </View>
            <View style={styles.card}>
              <View style={styles.between}>
                <Text style={styles.cardTitle}>체크인</Text>
                <Text style={styles.count}>{arrived} / {cap.confirmed.length}</Text>
              </View>
              <View style={styles.chips}>
                {cap.confirmed.map((id) => {
                  const on = checkedIn.has(id);
                  return (
                    <Pressable key={id} disabled={!(isAdmin || id === me)} onPress={() => rec.toggleCheckin(id)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`${nameOf(id)} 체크인`} style={[styles.chip, on && styles.chipOn]}>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={15} color={on ? colors.green : colors.textFaint} />
                      <Text style={[styles.chipText, on && { color: colors.text }]}>{nameOf(id)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {!!weather && <Text style={[styles.sub, { color: colors.textMuted }]}>경기 시각 날씨 {weather}</Text>}
            </View>
            {!external && <TeamSplitCard match={match} />}
          </>
        )}

        {phase === 'post' && (
          <PostMatch
            sides={sides} score={score} external={external} opponentName={match.opponent_name} goals={goals}
            quarters={quarters.length} checkinCount={checkins.length}
            candidates={(checkins.length > 0 ? checkins.map((c) => c.team_member_id) : cap.confirmed).filter((id) => id !== me)}
            myMvp={myMvp} mvpVotes={mvpVotes} nameOf={nameOf} onVote={rec.voteMvp}
            settlementLabel={
              settlement
                ? `${settlement.status === 'done' ? '정산 완료' : '정산 진행 중'} · 1인 ${settlement.perPerson.toLocaleString()}원 · 미납 ${settlement.shares.filter((x) => !x.paid).length}명`
                : isAdmin ? '아직 정산이 없어요 · 확정 참석자 기준으로 만들어요' : '총무가 정산을 만들면 알려드릴게요'
            }
            onSettle={() => navigation.navigate('Settlement')}
            records={rec.memberRecords}
            labels={labels}
            tints={sides.map(tint)}
            now={action === 'mvp' ? { title: copy.title, sub: actionSub.mvp } : null}
            nowCard={nowCard}
            finish={isAdmin && match.status !== 'completed' ? (
              <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={styles.ghost}><Text style={styles.ghostText}>경기 종료 처리</Text></Pressable>
            ) : null}
          />
        )}

        {otherSplits.map((m) => (
          <TeamSplitCard key={m.id} match={m} title={new Date(m.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })} />
        ))}
      </View>
    );
  };

  return (
    <ScreenGradient glow>
      <TabHeader title="매치데이" compact />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {body()}
      </ScrollView>
    </ScreenGradient>
  );
}

function Stats({ items }: { items: [string, string][] }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {items.map(([label, value], i) => (
        <View key={label} style={[styles.stat, i > 0 && styles.statLine]}>
          <Text style={styles.statValue}>{value}</Text>
          <Text style={[styles.sub, { color: colors.textFaint }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

interface PostProps {
  sides: string[]; score: Record<string, number>; external: boolean; opponentName?: string | null;
  goals: { side: string; scorer_id: string | null; scorer_guest?: string | null; assist_id: string | null; own_goal?: boolean }[];
  quarters: number; checkinCount: number; candidates: string[]; myMvp: string | null; mvpVotes: { candidate_id: string }[];
  nameOf: (id: string | null) => string; onVote: (id: string) => void; settlementLabel: string; onSettle: () => void;
  records: { team_member_id: string; goals: number; assists: number; mvps: number }[];
  labels: string[]; tints: string[]; now: { title: string; sub: string } | null; nowCard: React.ReactNode; finish: React.ReactNode;
}

// 점수 아래 팀별 득점자 (예: 박도윤 2 · 이서준) — 큰 숫자 아래가 비어 보이지 않게. 많이 넣은 순 3명까지
type GoalLike = { side: string; scorer_id: string | null; scorer_guest?: string | null; own_goal?: boolean };
function scorerNames(goals: GoalLike[], side: string, nameOf: (id: string) => string) {
  const n = new Map<string, number>();
  goals.filter((g) => g.side === side && (g.scorer_id || g.scorer_guest)).forEach((g) => {
    const name = `${g.scorer_guest ?? nameOf(g.scorer_id!)}${g.own_goal ? '(자책)' : ''}`;
    n.set(name, (n.get(name) ?? 0) + 1);
  });
  return [...n].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([name, c]) => (c > 1 ? `${name} ${c}` : name));
}

function PostMatch(p: PostProps) {
  const winners = mvpWinners(p.mvpVotes);
  const count = (id: string) => p.mvpVotes.filter((v) => v.candidate_id === id).length;
  const top = Math.max(...p.sides.map((s) => p.score[s] ?? 0));
  const leaders = p.sides.filter((s) => (p.score[s] ?? 0) === top);
  const total = p.sides.reduce((n, s) => n + (p.score[s] ?? 0), 0);
  const result = leaders.length > 1 ? '무승부' : `${sideLabel(leaders[0], p.external, p.opponentName)} 승리`;
  const tally = new Map<string, { g: number; a: number }>();
  p.goals.forEach((g) => {
    if (g.scorer_id && !g.own_goal) tally.set(g.scorer_id, { g: (tally.get(g.scorer_id)?.g ?? 0) + 1, a: tally.get(g.scorer_id)?.a ?? 0 });
    if (g.assist_id) tally.set(g.assist_id, { g: tally.get(g.assist_id)?.g ?? 0, a: (tally.get(g.assist_id)?.a ?? 0) + 1 });
  });
  const ranked = [...tally].sort((a, b) => b[1].g - a[1].g || b[1].a - a[1].a).slice(0, 5);
  const leaderboard = (key: 'goals' | 'assists' | 'mvps') => [...p.records].filter((r) => r[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 3);

  return (
    <>
      <View style={{ gap: 14 }}>
        <View style={styles.final}>
          {p.sides.map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              {i > 0 && <Text style={[styles.colon, { marginTop: 24 }]}>:</Text>}
              <View style={{ alignItems: 'center', minWidth: 92 }}>
                <Text style={{ color: p.tints[i], fontSize: 15, fontWeight: '800' }}>{p.labels[i]}</Text>
                <Text style={styles.finalNum}>{p.score[s] ?? 0}</Text>
                {scorerNames(p.goals, s, p.nameOf).map((t) => <Text key={t} style={styles.scorer} numberOfLines={1}>{t}</Text>)}
              </View>
            </View>
          ))}
        </View>
        <Text style={styles.result}>{total === 0 ? '기록된 골이 없어요' : result}</Text>
      </View>

      {p.finish}
      {p.nowCard}

      <View style={styles.card}>
        {!!p.now && (
          <View style={{ gap: 3 }}>
            <Text style={styles.nowLabel}>지금 할 일</Text>
            <Text style={styles.nowTitle}>{p.now.title}</Text>
            <Text style={styles.sub}>{p.now.sub}</Text>
          </View>
        )}
        <View style={styles.between}>
          <Text style={styles.cardTitle}>MVP 투표</Text>
          <Text style={styles.count}>{p.mvpVotes.length}표</Text>
        </View>
        {winners.length > 0 && <Text style={styles.lead}>🏆 {winners.map(p.nameOf).join(', ')} {winners.length > 1 ? '공동 선두' : '선두'}</Text>}
        <View style={styles.chips}>
          {p.candidates.map((id) => {
            const on = p.myMvp === id;
            return (
              <Pressable key={id} onPress={() => p.onVote(id)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${p.nameOf(id)} MVP 투표`} style={[styles.chip, on && styles.chipOn]}>
                {on && <Ionicons name="trophy" size={14} color={colors.green} />}
                <Text style={[styles.chipText, on && { color: colors.text }]}>{p.nameOf(id)}</Text>
                {count(id) > 0 && <Text style={styles.chipCount}>{count(id)}</Text>}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 14 }}>
        <Text style={styles.h2}>경기 리포트</Text>
        <Stats items={[['골', `${total}`], ['저장된 쿼터', `${p.quarters}`], ['체크인', `${p.checkinCount}명`]]} />
        <View>
          {ranked.map(([id, t]) => (
            <View key={id}>
              <View style={styles.rule} />
              <View style={styles.rank}>
                <Text style={styles.rankName}>{p.nameOf(id)}</Text>
                <Text style={styles.rankVal}>{t.g > 0 ? `${t.g}골` : ''}{t.g > 0 && t.a > 0 ? ' · ' : ''}{t.a > 0 ? `${t.a}도움` : ''}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>정산</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>{p.settlementLabel}</Text>
        <Pressable onPress={p.onSettle} style={styles.ghost}><Text style={styles.ghostText}>정산 화면으로</Text></Pressable>
      </View>

      {p.records.some((r) => r.goals + r.assists + r.mvps > 0) && (
        <View style={{ gap: 10 }}>
          <Text style={styles.h2}>팀 누적 기록</Text>
          <View>
            {(['goals', 'assists', 'mvps'] as const).map((k, i) => {
              const list = leaderboard(k);
              if (list.length === 0) return null;
              return (
                <View key={k}>
                  {i > 0 && <View style={styles.rule} />}
                  <View style={styles.rank}>
                    <Text style={styles.rankKey}>{k === 'goals' ? '득점' : k === 'assists' ? '도움' : 'MVP'}</Text>
                    <Text style={styles.rankName}>{list.map((r) => `${p.nameOf(r.team_member_id)} ${r[k]}`).join(' · ')}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingBottom: size.tabBarClearance },
  stack: { gap: 24 },
  rule: { height: 1, backgroundColor: colors.divider },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  sub: { color: colors.textBody, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  today: { color: colors.green, backgroundColor: colors.greenSoft, borderRadius: radius.chip, paddingHorizontal: 7, paddingVertical: 2, fontWeight: '800' },

  steps: { flexDirection: 'row', gap: 6 },
  step: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderTopWidth: 3, paddingTop: 7 },
  stepText: { color: colors.textFaint, fontSize: 13, fontWeight: '700' },

  planet: { position: 'absolute', right: 10, top: 10 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.chip, backgroundColor: colors.greenSoft },
  badgeText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  poster: { color: colors.text, fontSize: 50, lineHeight: 60, fontWeight: '800', letterSpacing: -2, marginTop: 8, fontVariant: ['tabular-nums'] },
  posterDate: { color: colors.textStrong, fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6 },

  nowLabel: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  nowTitle: { color: colors.text, fontSize: 21, lineHeight: 28, fontWeight: '800', letterSpacing: -0.6 },
  solid: { height: 52, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green },
  solidText: { color: colors.bgRoot, fontSize: 15.5, fontWeight: '800' },
  ghost: { height: 50, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  ghostText: { color: colors.textStrong, fontSize: 14.5, fontWeight: '800' },

  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tones.amber.line },
  noticeText: { flex: 1, color: colors.textStrong, fontSize: 13, fontWeight: '600' },
  noticeAction: { color: tones.amber.fg, fontSize: 13, fontWeight: '800', paddingVertical: 13 },

  card: { padding: 16, gap: 14, ...glass },
  cardTitle: { color: colors.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.5 },
  h2: { color: colors.text, fontSize: 24, lineHeight: 32, fontWeight: '800', letterSpacing: -0.8 },
  count: { color: colors.green, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  big: { color: colors.text, fontSize: 60, lineHeight: 66, fontWeight: '800', letterSpacing: -2.5, fontVariant: ['tabular-nums'] },
  unit: { color: colors.textMuted, fontSize: 16, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.greenTrack, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.green },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statLine: { borderLeftWidth: 1, borderLeftColor: colors.divider },
  statValue: { color: colors.textStrong, fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  chipOn: { backgroundColor: colors.greenSurface, borderColor: colors.greenDeep },
  chipText: { color: colors.textBody, fontSize: 14.5, fontWeight: '700' },
  chipCount: { color: colors.green, fontSize: 14, fontWeight: '800' },

  final: { flexDirection: 'row', justifyContent: 'center' },
  scorer: { color: colors.textMuted, fontSize: 13, fontWeight: '600', lineHeight: 19, maxWidth: 120 },
  finalNum: { color: colors.text, fontSize: 92, lineHeight: 98, fontWeight: '800', letterSpacing: -4, fontVariant: ['tabular-nums'] },
  colon: { color: colors.text, fontSize: 48, lineHeight: 92, fontWeight: '700' },
  result: { color: colors.green, fontSize: 24, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center' },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 },
  rankKey: { width: 40, color: colors.textFaint, fontSize: 13.5, fontWeight: '800' },
  rankName: { flex: 1, color: colors.textStrong, fontSize: 15, fontWeight: '700' },
  rankVal: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  lead: { color: colors.gold, fontSize: 15, fontWeight: '800' },
});
