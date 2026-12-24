// 매치데이 — Kickday 시안 38(경기 전 편성)·39(경기 기록)·40(경기 종료)·41(팀원 경기 화면)·42(자동 종료)·43(기록 복구)·44(경기 없는 날).
// 기록은 matchdayStore 가 기기에 먼저 보관하고 서버로 올린다. 이 화면은 어느 경기의 어느 단계를 보여 줄지만 정한다.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { ScrollView, StyleSheet, View } from 'react-native';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { ForestSurface } from '../../../components/ForestSurface';
import { SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { Sheet } from '../../../components/Sheet';
import { TabHeader } from '../../../components/TabHeader';
import { showToast } from '../../../components/Toast';
import { ToneChip } from '../../../components/ToneChip';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { useTopOnChange } from '../../../lib/useTopOnChange';
import { draftClearance } from '../../../kickday/navDraft';
import { colors, font, radius, size } from '../../../theme';
import { TeamBoard } from '../../assignment/components/TeamBoard';
import { useAssignmentStore } from '../../assignment/stores/assignmentStore';
import { ScheduleRow, matchTypeChip } from '../../attendance/components/ScheduleRow';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { resolveCapacity } from '../../attendance/utils/capacity';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { useSettlementStore } from '../../settlement/stores/settlementStore';
import { useTeamStore } from '../../team/stores/teamStore';
import { clockKey, useTimerStore } from '../../timer/timerStore';
import { AdminDay, FinishSheet } from '../components/AdminDay';
import { ArenaTop, ScoreBoard, type Side } from '../components/Arena';
import { GoalLog } from '../components/GoalLog';
import { GoalSheet } from '../components/GoalSheet';
import { ScoreFix, type RecordView } from '../components/RecordPanel';
import { ResultPanel } from '../components/ResultPanel';
import { flushStoredRecords, useMatchdayStore } from '../stores/matchdayStore';
import { US, canOpenMatchday, currentQuarter, goalSides, isNear, localNotice, matchdayPhase, pickMatchdayMatch, scoreBySide, sideLabel } from '../utils/matchday';

const MINUTE = 60_000;

export function MatchdayScreen({ navigation, route }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const { matches, loaded: matchesLoaded, error: matchesError, loadMatches } = useAttendanceStore();
  const assignments = useAssignmentStore((s) => s.assignments);
  const lineupLoaded = useAssignmentStore((s) => s.loaded);
  const loadAssignments = useAssignmentStore((s) => s.loadAssignments);
  const { current, others, past, load: loadSettlements, pick: pickSettlement } = useSettlementStore();
  const clocks = useTimerStore((s) => s.clocks);
  const setClock = useTimerStore((s) => s.set);
  const rec = useMatchdayStore();

  const teamId = activeTeam?.team.id;
  const me = activeTeam?.membershipId ?? '';
  const isAdmin = activeTeam?.role === 'admin';

  const [now, setNow] = useState(() => Date.now());
  // 1분마다 단계를 다시 보고, 못 올린 기록을 올린다. 팀원은 놓친 점수를 이때 메운다
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      const s = useMatchdayStore.getState();
      const watching = useTeamStore.getState().activeTeam?.role !== 'admin' && navigation.isFocused();
      if (s.matchId && (s.available !== true || watching)) void s.load(s.matchId);
      void flushStoredRecords();
    }, MINUTE);
    return () => clearInterval(id);
  }, []);

  const reload = async () => {
    if (!activeTeam) return;
    loadMembers();
    loadSettlements(activeTeam.team.id, activeTeam.membershipId);
    void flushStoredRecords(); // 지난 경기·다른 경기에 남은 기록도
    await loadMatches();
    await loadAssignments();
  };
  useEffect(() => void reload(), [teamId]);

  // 경기 상세에서 연 경기. 화면을 떠나면 잊고, 이 기기에서 타이머가 가는 동안에는 그 경기를 떠나지 않는다
  const asked = (route.params as { matchId?: string } | undefined)?.matchId;
  useEffect(() => navigation.addListener('blur', () => navigation.setParams({ matchId: undefined })), [navigation]);
  const picked = useMemo(() => pickMatchdayMatch(matches, now), [matches, now]);
  const running = !!teamId && !!picked && clocks[clockKey(teamId, picked.id)]?.endAt != null;
  const wanted = running ? undefined : matches.find((m) => m.id === asked && canOpenMatchday(m, now));
  // 득점자를 고르는 동안에는 그 경기를 붙잡는다 — 자동으로 끝나 다음 경기로 넘어갈 때도 고르던 골을 마저 넣을 수 있게.
  // 쿼터와 선수는 연 때의 것이다. 시트는 frame 이 단계와 상관없이 같은 자리에 그려, 단계가 바뀌어도 고르던 득점자가 남는다
  const [adding, setAdding] = useState<{ n: number; open: boolean; matchId: string; over: boolean; quarter: number; side: Side; players: { id: string; name: string }[] } | null>(null);
  const held = adding?.open ? matches.find((m) => m.id === adding.matchId) : undefined;
  const match = held ?? wanted ?? (picked && matchdayPhase(picked, now) === 'pre' && !isNear(picked, now) ? null : picked);
  const phase = match ? matchdayPhase(match, now) : null;

  useEffect(() => {
    if (match) void rec.load(match.id);
  }, [match?.id]);
  // 끝난 경기의 타이머는 이어 갈 일이 없다
  useEffect(() => {
    if (match && teamId && phase === 'post') setClock(clockKey(teamId, match.id), null);
  }, [match?.id, phase]);

  const [live, setLive] = useState(false);
  const [lineup, setLineup] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [fixing, setFixing] = useState(false);
  // 경기·역할이 바뀌면 열어 둔 것을 닫는다 — 다른 경기에 적거나, 팀장이 아닌데 고치는 일이 없게
  useEffect(() => {
    setLineup(false);
    setFinishing(false);
    setFixing(false);
    if (adding?.open && (!isAdmin || adding.matchId !== match?.id)) {
      setAdding({ ...adding, open: false });
      showToast({ message: `${isAdmin ? '경기가 바뀌어' : '이제 팀장이 아니라서'} 고르던 골은 기록하지 않았어요` });
    }
  }, [match?.id, isAdmin]);
  const nameOf = useCallback((id: string) => members.find((m) => m.id === id)?.displayName ?? '팀원', [members]);

  // 편성 → 기록 → 점수 수정·결과로 넘어가면 맨 위부터. 득점처럼 같은 단계 안의 변화에서는 보던 자리 그대로
  const scroll = useRef<ScrollView>(null);
  // 팀원에게는 첫 기록이 오거나 시작 시각이 되면 기록 화면이다
  const began = !!match && ((rec.matchId === match.id && (rec.goals.length > 0 || rec.quarters.length > 0)) || now >= Date.parse(match.match_date));
  useTopOnChange([match?.id, phase, phase === 'day' && (isAdmin ? live : began), fixing].join(), scroll);

  if (!activeTeam || !teamId) return null;

  const frame = (title: string, right: React.ReactNode, body: React.ReactNode, sheets?: React.ReactNode) => (
    <ScreenGradient>
      <TabHeader title={title} hideTeam hideBell right={right} />
      <ScrollView ref={scroll} contentContainerStyle={[styles.body, draftClearance()]} showsVerticalScrollIndicator={false}>{body}</ScrollView>
      {sheets}
      {adding && (
        <GoalSheet
          key={adding.n}
          visible={adding.open}
          side={adding.side.key}
          label={adding.side.label}
          players={adding.players}
          note={phase === 'post' && !adding.over ? `그사이 경기가 끝났어요. 이 골은 ${adding.quarter}쿼터에 기록돼요.` : phase === 'day' && currentQuarter(rec.quarters) !== adding.quarter ? `그사이 쿼터가 넘어갔어요. 이 골은 ${adding.quarter}쿼터에 기록돼요.` : undefined}
          onGoal={(g) => {
            void rec.addGoal({ ...g, quarter: adding.quarter });
            if (phase === 'post' && !adding.over) showToast({ message: `끝난 경기 ${adding.quarter}쿼터에 득점을 기록했어요` });
          }}
          onClose={() => setAdding((a) => a && { ...a, open: false })}
        />
      )}
    </ScreenGradient>
  );

  if (!match || !phase) {
    if (matches.length === 0 && !matchesLoaded) return frame('매치데이', null, <LoadingState />);
    if (matches.length === 0 && matchesError)
      return frame('매치데이', null, <View style={styles.scene}><EmptyState large icon="cloud-off" title="경기를 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" actionIcon="refresh-cw" onAction={reload} /></View>);
    // 시안 44
    const coming = matches.filter((m) => matchdayPhase(m, now) === 'pre').sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date));
    const next = coming[0];
    const when = next && matchWhen(next.match_date);
    const detail = (id: string) => navigation.navigate('MatchDetail', { matchId: id });
    return frame('매치데이', null, (
      <>
        <View style={styles.scene}>
          <EmptyState
            large
            icon="timer"
            title={next ? '오늘은 경기가 없어요' : '예정된 경기가 없어요'}
            subtitle={when ? `다음 경기는 ${when.monthDay} ${when.weekday}요일이에요.` : isAdmin ? '경기를 만들면 여기서 편성하고 기록해요.' : '팀장이 경기를 만들면 여기에 보여요.'}
            actionLabel={next ? '다음 경기 확인' : isAdmin ? '경기 만들기' : '일정 보기'}
            onAction={() => (next ? detail(next.id) : navigation.navigate(isAdmin ? 'MatchForm' : 'Attendance'))}
          />
        </View>
        {next && (
          <>
            <SectionTitle title="예정 경기" action={coming.length > 2 ? '전체 보기' : undefined} onAction={() => navigation.navigate('Attendance')} />
            {coming.slice(0, 2).map((m, i) => (
              <View key={m.id} style={i > 0 && styles.line}><ScheduleRow match={m} memberCount={members.length} myId={me} showMonth={matchWhen(m.match_date).month !== new Date(now).getMonth() + 1} onPress={() => detail(m.id)} /></View>
            ))}
          </>
        )}
      </>
    ));
  }

  const recMine = rec.matchId === match.id;
  const known = recMine && rec.available !== null;
  // 처음 읽는 중 — 0 : 0 이나 '시작 전'을 잠깐 보였다가 바뀌지 않게
  if (!known && !(recMine && rec.error) && phase !== 'pre') return frame(phase === 'post' ? '경기 결과' : '매치데이', null, <LoadingState />);

  // 편성이 늦게 오면 아래의 시작 버튼이 밀린다. 이미 기록 중이면 기다리게 하지 않는다
  const recording = running || (recMine && (rec.goals.length > 0 || rec.quarters.length > 0));
  if (!lineupLoaded && !recording && match.match_type !== 'external' && phase !== 'post') return frame('매치데이', null, <LoadingState />);

  const goals = recMine ? rec.goals : [];
  const quarters = recMine ? rec.quarters : [];
  const unlisted = recMine ? rec.unlisted : {};
  const external = match.match_type === 'external';
  const { confirmed } = resolveCapacity(match.votes, match.capacity, members.length, me);
  const groups = assignments.filter((a) => a.match_id === match.id);
  const keys = goalSides(match);
  const score = scoreBySide(goals, keys, unlisted);
  const sides: Side[] = keys.map((k) => ({ key: k, label: sideLabel(k, external, match.opponent_name), letter: external ? undefined : k, score: score[k] ?? 0 }));
  const sideOf = (id: string) => (external ? 0 : keys.indexOf(groups.find((a) => a.team_member_id === id)?.group_label ?? ''));
  const when = matchWhen(match.match_date);
  const type = matchTypeChip(match).label;
  const headcount = keys.map((k) => groups.filter((a) => a.group_label === k).length);
  const versus = !external && headcount.every((n) => n > 0) ? headcount.join(' vs ') : `참석 ${confirmed.length}명`;
  const lastQuarter = Math.max(1, ...quarters.map((q) => q.quarter), ...goals.map((g) => g.quarter));
  const view: RecordView = {
    sides, goals, unlisted, nameOf,
    quarter: phase === 'post' ? lastQuarter : currentQuarter(quarters),
    scoreKey: `${match.id}:${recMine ? rec.available : null}`,
    info: `${new Date(match.match_date).getMonth() + 1}.${when.day} · ${type}`,
    onScore: (side) => {
      const team = external ? (side.key === US ? confirmed : []) : groups.filter((a) => a.group_label === side.key).map((a) => a.team_member_id);
      const players = (team.length > 0 || side.key !== US && external ? team : confirmed).map((id) => ({ id, name: nameOf(id) })); // 아직 나누지 않았으면 참석자 전체에서
      setAdding((a) => ({ n: (a?.n ?? 0) + 1, open: true, matchId: match.id, over: phase === 'post', quarter: view.quarter, side, players }));
    },
  };

  const openDetail = () => navigation.navigate('MatchDetail', { matchId: match.id });
  const board = (edit: boolean, bare = false) => external ? (
    <View style={styles.squad}>
      <Text style={styles.squadTitle}>우리 팀 <Text style={styles.squadCount}>{confirmed.length}명</Text></Text>
      <Text style={styles.squadNames}>{confirmed.length > 0 ? confirmed.map(nameOf).join(' · ') : '아직 참석한 사람이 없어요'}</Text>
    </View>
  ) : (
    <TeamBoard key={match.id} match={match} confirmed={confirmed} edit={edit} bare={bare} scored={goals.map((g) => g.side)} />
  );
  const bar = (
    <ForestSurface kind="bar">
      <View style={styles.barTop}>
        <Text style={styles.barTime}>{when.date} {when.time}</Text>
        <Text style={styles.barTeams}>{versus.toUpperCase()}</Text>
      </View>
      <View style={styles.barPlace}>
        <View style={styles.pin}><Icon name="map-pin" size={16} color={colors.textBody} /></View>
        <Text style={styles.barPlaceText}>{match.location || '장소 미정'} · {type}</Text>
      </View>
    </ForestSurface>
  );
  const checkin = <Checkin confirmed={confirmed} me={me} isAdmin={isAdmin} nameOf={nameOf} />;
  const notice = <RecordNotice loadFailed={recMine && !known && !!rec.error} />;

  const infoButton = (
    <Pressable onPress={openDetail} accessibilityRole="button" style={styles.info}>
      <Icon name="info" size={16} color={colors.textBody} />
      <Text style={styles.infoText}>경기 정보</Text>
    </Pressable>
  );
  const finishSheet = (
    <FinishSheet
      visible={finishing}
      onClose={() => setFinishing(false)}
      v={view}
      teamId={teamId}
      timerKey={clockKey(teamId, match.id)}
      matchId={match.id}
      onDone={() => {
        setFixing(false);
        setClock(clockKey(teamId, match.id), null);
        loadSettlements(teamId, me); // 이 경기가 '정산할 경기'에 들어오게
        showToast({ message: '경기를 끝냈어요' });
      }}
    />
  );

  if (phase === 'post') {
    const settlement = [current, ...others, ...past].find((s) => s?.matchId === match.id);
    const settle = () => {
      if (!settlement) return navigation.navigate('SettlementForm', { matchId: match.id });
      if (settlement.status === 'done') return navigation.navigate('PastSettlements');
      pickSettlement(settlement.id); // 진행 중인 정산이 여럿이면 이 경기 것을 펼친다
      navigation.navigate('Settlement');
    };
    return frame(fixing ? '점수 수정' : '경기 결과', <PrimaryButton quiet compact label="일정 보기" onPress={() => navigation.navigate('Attendance')} />, (
      <>
        {notice}
        {fixing && isAdmin ? (
          <ScoreFix v={view} onDone={() => setFixing(false)} />
        ) : (
          <ResultPanel
            v={view} match={match} isAdmin={isAdmin} me={me} confirmed={confirmed} sideOf={sideOf} settled={!!settlement}
            onFix={() => setFixing(true)}
            onFinish={() => setFinishing(true)}
            onSettle={settle}
          />
        )}
      </>
    ), isAdmin && finishSheet);
  }

  if (phase === 'pre') {
    return frame('매치데이', infoButton, (
      <>
        {bar}
        {notice}
        {board(isAdmin)}
        <View style={styles.grow} />
        <Text style={styles.hint}>{isAdmin ? '경기 당일이 되면 여기서 경기를 시작할 수 있어요.' : '팀장이 팀을 바꾸면 여기에도 바로 보여요.'}</Text>
      </>
    ));
  }

  if (isAdmin) {
    return frame('매치데이', live ? external ? infoButton : <PrimaryButton quiet compact label="팀 편성" onPress={() => setLineup(true)} /> : infoButton, (
      <>
        {live && notice}
        <AdminDay
          key={match.id}
          v={view}
          teamId={teamId}
          timerKey={clockKey(teamId, match.id)}
          minutes={match.quarter_minutes}
          known={known}
          ready={<>{bar}{notice}{board(true)}</>}
          extra={checkin}
          onFinish={() => setFinishing(true)}
          onLive={setLive}
        />
      </>
    ), (
      <>
        {finishSheet}
        <Sheet visible={lineup} onClose={() => setLineup(false)} title="오늘의 팀 편성">
          {board(true)}
          <PrimaryButton label="기록으로 돌아가기" onPress={() => setLineup(false)} style={styles.back} />
        </Sheet>
      </>
    ));
  }

  // 팀원 (시안 41) — 기록 버튼이 없고, 팀장이 적으면 실시간으로 바뀐다
  const mySide = groups.find((a) => a.team_member_id === me)?.group_label;
  return frame('매치데이', <View style={styles.role}><ToneChip tone="green" label="팀원" /></View>, began ? (
    <>
      {notice}
      <ScoreBoard sides={sides} scoreKey={view.scoreKey} top={<ArenaTop stamp="LIVE" info={`${type} · ${versus}`} />}>
        <Text style={styles.quarter}>{view.quarter}쿼터<Text style={styles.quarterSub}> 진행 중</Text></Text>
      </ScoreBoard>
      <SectionTitle title={mySide ? `내 팀 · ${mySide}팀` : external ? '함께 뛰는 사람' : '오늘의 팀 편성'} />
      {board(false, true)}
      <Text style={styles.hintLeft}>팀장이 기록한 점수와 쿼터가 바로 보여요. 남은 시간은 팀장 기기에서만 볼 수 있어요.</Text>
      <SectionTitle title="득점 기록" />
      <GoalLog sides={sides} goals={goals} unlisted={unlisted} nameOf={nameOf} />
      {checkin}
    </>
  ) : (
    <>
      {bar}
      {notice}
      {board(false)}
      <Text style={styles.hint}>경기가 시작되면 여기에 점수가 보여요.</Text>
      {checkin}
    </>
  ));
}

/** 체크인 — 시안에 자리가 없어 편성·기록 아래에 둔다. 본인이 누르거나 팀장이 대신 누른다 */
function Checkin({ confirmed, me, isAdmin, nameOf }: { confirmed: string[]; me: string; isAdmin: boolean; nameOf: (id: string) => string }) {
  const { checkins, toggleCheckin } = useMatchdayStore();
  const here = new Set(checkins.map((c) => c.team_member_id));
  if (confirmed.length === 0) return null;
  const mine = confirmed.includes(me);
  return (
    <>
      <SectionTitle title="체크인" count={confirmed.filter((id) => here.has(id)).length} />
      <View style={styles.checkin}>
        {mine && !here.has(me) && <PrimaryButton quiet label="도착했어요" onPress={() => void toggleCheckin(me)} />}
        <View style={styles.chips}>
          {confirmed.map((id) => {
            const on = here.has(id);
            return (
              <Pressable key={id} disabled={!(isAdmin || id === me)} onPress={() => void toggleCheckin(id)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`${nameOf(id)} 체크인`} style={[styles.chip, on && styles.chipOn]}>
                <Icon name={on ? 'circle-check' : 'circle'} size={16} color={on ? colors.green : colors.textMuted} />
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{nameOf(id)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );
}

/** 기록이 서버에 없거나 다 올라가지 않았을 때만 보이는 안내 — 어디에 남아 있는지 사실대로 */
function RecordNotice({ loadFailed }: { loadFailed: boolean }) {
  const rec = useMatchdayStore();
  const lines = [
    rec.available === false && localNotice(rec),
    loadFailed && '이전 기록을 아직 불러오지 못했어요. 지금 기록하면 이 기기에 보관했다가 연결되면 합쳐요.',
    rec.device === 'failed' && '기록이 아직 기기에 저장되지 않았어요. 지금 앱을 닫으면 사라질 수 있어요.',
    !loadFailed && rec.error,
    rec.stuckElsewhere > 0 && `다른 경기 기록 ${rec.stuckElsewhere}건을 서버에 올리지 못했어요. 이 기기에만 남아 있어요.`,
  ].filter(Boolean) as string[];
  if (lines.length === 0) return null;
  return (
    <View style={styles.notice} accessibilityRole="alert">
      <View style={styles.noticeBody}>{lines.map((t) => <Text key={t} style={styles.noticeText}>{t}</Text>)}</View>
      <View style={styles.noticeRow}>
        <Pressable onPress={() => void rec.retry()} accessibilityRole="button" style={styles.noticeButton}><Text style={styles.noticeAction}>다시 시도</Text></Pressable>
        {rec.stuck > 0 && (
          <Pressable
            onPress={() => confirmThen('기기 기록 지우기', `서버가 받지 않은 기록 ${rec.stuck}건을 이 기기에서 지울까요? 점수에서도 빠지고 되돌릴 수 없어요.`, '지우기', () => void rec.discard())}
            accessibilityRole="button"
            style={styles.noticeButton}
          >
            <Text style={styles.noticeAction}>기기에서 지우기</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  scene: { flex: 1, justifyContent: 'center', marginHorizontal: -16 },
  role: { minHeight: 44, justifyContent: 'center' },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  grow: { flex: 1 },
  info: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  infoText: { color: colors.textBody, ...font.sub, fontWeight: '600', lineHeight: 24 },
  // .prebar
  barTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  barTime: { flexShrink: 1, color: colors.text, ...font.section, ...font.num },
  barTeams: { color: colors.green, fontSize: 11, lineHeight: 24, fontWeight: '800', letterSpacing: 0.9, ...font.num },
  barPlace: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  pin: { height: 24, justifyContent: 'center' },
  barPlaceText: { flexShrink: 1, color: colors.textBody, ...font.sub, lineHeight: 24 },
  hint: { marginTop: 16, color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
  hintLeft: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  quarter: { marginTop: 8, color: colors.text, fontSize: 28, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, textAlign: 'center', ...font.num },
  quarterSub: { color: colors.textMuted, ...font.sub },
  squad: { marginTop: 16, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  squadTitle: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  squadCount: { color: colors.green, ...font.num },
  squadNames: { marginTop: 8, color: colors.textBody, ...font.body, lineHeight: 24 },
  back: { marginTop: 16 },
  checkin: { gap: 8, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: radius.control, backgroundColor: colors.modalRaised },
  chipOn: { backgroundColor: colors.greenSurface },
  chipText: { color: colors.textBody, ...font.control, lineHeight: 24 },
  chipTextOn: { color: colors.text },
  // 안내(.little 과 같은 꼴, 주의 색)
  notice: { marginVertical: 8, paddingHorizontal: 16, paddingTop: 8, borderRadius: 13, backgroundColor: '#3A2F21' },
  noticeBody: { gap: 4 },
  noticeText: { color: '#FFCD87', ...font.sub, lineHeight: 24 },
  noticeRow: { flexDirection: 'row', gap: 16 },
  noticeButton: { minHeight: 44, justifyContent: 'center' },
  noticeAction: { color: colors.text, ...font.sub, fontWeight: '800', lineHeight: 24 },
});
