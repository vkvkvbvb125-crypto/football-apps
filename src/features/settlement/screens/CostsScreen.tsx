// 이번 경기 비용(85)·비용 내역(86). 팀장에게는 정산 탭의 첫 화면이다. 팀원이 열거나 팀장이 아니게 되면 내 정산(46)이 보인다.
// 숫자는 utils/costs — 정산이 있으면 정산 화면(45)과 같은 값, 없으면 예약 기록의 구장비로 어림한다.
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Appear } from '../../../components/Appear';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ForestSurface } from '../../../components/ForestSurface';
import { IconButton } from '../../../components/IconButton';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { Segmented } from '../../../components/Segmented';
import { TabHeader } from '../../../components/TabHeader';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import type { IconName } from '../../../kickday/Icon';
import { useRefresh } from '../../../lib/useRefresh';
import { useTopOnChange } from '../../../lib/useTopOnChange';
import { colors, font, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { daysUntil, matchWhen } from '../../attendance/utils/matchWhen';
import { useBookingStore } from '../../booking/bookingStore';
import { canSettle } from '../../matchday/utils/matchday';
import { useTeamStore } from '../../team/stores/teamStore';
import { useSettlementStore } from '../stores/settlementStore';
import { byMonth, costOf, costRows, datedTitle, thisMatch, type Cost, type CostRow } from '../utils/costs';
import { SettlementScreen } from './SettlementScreen';

type Tab = 'now' | 'past';
const won = (n: number) => `${n.toLocaleString()}원`;
const kind = (m: { match_type?: string }) => (m.match_type === 'external' ? '대외전' : '자체전');
const ITEM: Record<Cost['items'][number]['key'], { icon: IconName; title: string }> = {
  fee: { icon: 'goal', title: '구장비' },
  rest: { icon: 'ellipsis', title: '그 밖의 비용' },
  all: { icon: 'receipt-text', title: '정산 금액' },
};
const STATE: Record<CostRow['state'], { icon: IconName; sub: string }> = {
  expected: { icon: 'calendar-days', sub: '비용 예상' },
  before: { icon: 'receipt-text', sub: '정산 전' },
  open: { icon: 'wallet', sub: '입금 확인 중' },
  done: { icon: 'circle-check', sub: '완료' },
};

export function CostsScreen(props: any) {
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  return isAdmin ? <Costs navigation={props.navigation} /> : <SettlementScreen {...props} />;
}

function Costs({ navigation }: any) {
  const active = useTeamStore((s) => s.activeTeam!);
  const { matches, loaded: matchesLoaded, error: matchesError, loadMatches } = useAttendanceStore();
  const { current, others, past, pendingMatches, skipped, loaded, error, load, pick } = useSettlementStore();
  const fees = useBookingStore((s) => s.byMatch);
  const feesLoaded = useBookingStore((s) => s.loaded);
  const feesError = useBookingStore((s) => s.error);
  const loadFees = useBookingStore((s) => s.load);
  const [tab, setTab] = useState<Tab>('now');
  const scroll = useRef<ScrollView>(null);
  const teamId = active.team.id;
  useTopOnChange(`${teamId} ${tab}`, scroll);

  const reload = () => Promise.all([loadMatches(), load(teamId, active.membershipId), loadFees(teamId)]);
  const { refreshing, onRefresh } = useRefresh(reload);
  useEffect(() => {
    setTab('now');
    void reload();
  }, [teamId]);

  const open = current ? [current, ...others] : others;
  const match = thisMatch(matches, pendingMatches, open);
  const failed = error || matchesError;
  const toPay = (id: string) => { pick(id); navigation.navigate('Settlement'); };
  const toForm = (matchId: string) => navigation.navigate('SettlementForm', { matchId });

  let body;
  if (failed && !match && !past.length && !open.length) body = <EmptyState large icon="cloud-off" title="비용을 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={reload} />;
  else if (!loaded || !matchesLoaded || !feesLoaded) body = <LoadingState />;
  else {
    body = (
      <>
        {!!failed && <ErrorRetry message="새 내용을 불러오지 못했어요" onRetry={reload} />}
        {!!feesError && <ErrorRetry message="구장비 기록을 불러오지 못했어요" onRetry={() => loadFees(teamId)} />}
        {tab === 'past' ? (
          <History
            rows={costRows(matches, [...open, ...past], skipped, fees)}
            onPress={(r) => (r.state === 'open' ? toPay(r.key) : r.state === 'done' ? navigation.navigate('PastSettlements') : r.state === 'before' ? toForm(r.key) : r.key === match?.id ? setTab('now') : navigation.navigate('Booking', { matchId: r.key }))}
          />
        ) : match ? (
          <ThisMatch key={match.id} match={match} settlement={[...open, ...past].find((s) => s.matchId === match.id)} fee={fees[match.id]?.fee} pending={pendingMatches.some((p) => p.matchId === match.id)} unsure={!!feesError} navigation={navigation} toPay={toPay} toForm={toForm}>
            {/* 시안에는 없는 자리 — 이번 경기 말고도 돈 정리가 남은 것 */}
            <Rest title="정산할 경기" rows={pendingMatches.filter((p) => p.matchId !== match.id).map((p) => ({ key: p.matchId, icon: 'calendar-days', title: p.label, sub: `${p.daysSince}일 지났어요`, go: () => toForm(p.matchId) }))} />
            <Rest title="입금 확인 중인 정산" rows={open.filter((s) => s.matchId !== match.id).map((s) => ({ key: s.id, icon: 'wallet', title: s.memo || '구장비 정산', sub: `확인 전 ${s.shares.filter((x) => !x.paid).length}명`, amount: s.totalAmount, go: () => toPay(s.id) }))} />
          </ThisMatch>
        ) : (
          <>
            <EmptyState large icon="wallet" title="비용을 볼 경기가 없어요" subtitle={'경기를 만들고 구장비를 적으면\n한 사람이 낼 금액을 바로 볼 수 있어요.'} actionLabel="경기 만들기" actionIcon="plus" onAction={() => navigation.navigate('MatchForm')} />
            <Rest title="입금 확인 중인 정산" rows={open.map((s) => ({ key: s.id, icon: 'wallet', title: s.memo || '구장비 정산', sub: `확인 전 ${s.shares.filter((x) => !x.paid).length}명`, amount: s.totalAmount, go: () => toPay(s.id) }))} />
          </>
        )}
      </>
    );
  }

  return (
    <ScreenGradient>
      <TabHeader title="정산" hideTeam hideBell right={<IconButton icon="settings" label="정산 계좌 설정" onPress={() => navigation.navigate('SettlementAccount')} />} />
      <ScrollView ref={scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
        <Segmented solid options={[{ key: 'now', label: '이번 경기' }, { key: 'past', label: '내역' }] as const} value={tab} onChange={setTab} accessibilityLabel="정산 보기" />
        {body}
        <TabBarSpace />
      </ScrollView>
    </ScreenGradient>
  );
}

function ThisMatch({ match, settlement, fee, pending, unsure, navigation, toPay, toForm, children }: { match: MatchWithVotes; settlement?: Parameters<typeof costOf>[1] & { id: string; status: string }; fee?: number; pending: boolean; unsure: boolean; navigation: any; toPay: (id: string) => void; toForm: (matchId: string) => void; children: React.ReactNode }) {
  const cost = costOf(match, settlement, fee);
  const when = matchWhen(match.match_date);
  const days = daysUntil(match.match_date);
  const ended = canSettle(match, Date.now());
  const toBooking = () => navigation.navigate('Booking', { matchId: match.id });
  return (
    <>
      <Appear index={0} style={styles.first}>
        <ForestSurface kind="bar" style={styles.match}>
          <View style={styles.grow}>
            <Text style={styles.when}>{when.date} {when.time}</Text>
            <Text style={styles.place}>{match.location || '장소 미정'}</Text>
          </View>
          <View style={styles.ticket}><Text style={styles.ticketText}>{days > 0 ? `D-${days}` : days < 0 ? `${-days}일 전` : ended ? '오늘 경기' : 'D-DAY'}</Text></View>
        </ForestSurface>
        <View style={styles.total}>
          <Text accessibilityRole="header" style={styles.totalLabel}>총 비용</Text>
          <Text style={styles.totalValue}>{cost.total === null ? (unsure ? '확인 못 함' : '아직 없음') : won(cost.total)}</Text>
        </View>
        <ListGroup>
          {cost.items.map((x) => <ListRow key={x.key} {...ITEM[x.key]} value={won(x.amount)} onPress={x.key === 'fee' && !settlement ? toBooking : undefined} />)}
          {cost.total === null && <ListRow icon="goal" title="구장비" sub={unsure ? '기록을 불러오지 못했어요.' : '구장 예약 기록에 적으면 1인 금액이 나와요.'} onPress={toBooking} />}
        </ListGroup>
      </Appear>
      <Appear index={1}>
        <SectionTitle title="1인 부담액" />
        <ForestSurface>
          <Text style={styles.kicker}>{cost.total === null ? '구장비를 적으면 계산해 드려요' : cost.expected ? (cost.people > 0 ? `${cost.people}명 참석 기준 · 예상` : '아직 참석한 사람이 없어요') : `${cost.people}명이 나눠 내요`}</Text>
          {cost.total === null || cost.people === 0 ? <Text style={styles.price}>-</Text> : <GradientText style={styles.price}>{won(cost.perPerson)}</GradientText>}
        </ForestSurface>
        {children}
      </Appear>
      <View style={styles.space} />
      {settlement ? (
        settlement.status === 'open' && <PrimaryButton label="입금 확인하기" icon="wallet" onPress={() => toPay(settlement.id)} />
      ) : pending ? (
        <PrimaryButton label="정산 만들기" icon="wallet" onPress={() => toForm(match.id)} />
      ) : cost.total === null ? (
        <PrimaryButton label="구장비 적기" icon="pencil" onPress={toBooking} />
      ) : (
        <>
          <Text style={styles.later}>경기가 시작되면 정산을 만들 수 있어요.</Text>
          <PrimaryButton label="정산 만들기" icon="wallet" disabled onPress={() => {}} />
        </>
      )}
    </>
  );
}

/** 제목이 길면 제목이 줄을 바꾸고 금액은 한 줄로 남는다 */
const Amount = ({ n }: { n: number }) => <Text style={styles.amount}>{won(n)}</Text>;

function Rest({ title, rows }: { title: string; rows: { key: string; icon: IconName; title: string; sub: string; amount?: number; go: () => void }[] }) {
  if (rows.length === 0) return null;
  return (
    <>
      <SectionTitle title={title} />
      <ListGroup>{rows.map(({ key, go, amount, ...r }) => <ListRow key={key} {...r} right={amount === undefined ? undefined : <Amount n={amount} />} onPress={go} />)}</ListGroup>
    </>
  );
}

function History({ rows, onPress }: { rows: CostRow[]; onPress: (r: CostRow) => void }) {
  if (rows.length === 0) return <EmptyState large icon="receipt-text" title="아직 비용 내역이 없어요" subtitle={'구장비를 적거나 정산을 만들면\n여기에 달마다 모여요.'} />;
  return byMonth(rows).map(([month, list]) => (
    <View key={month}>
      <SectionTitle title={month} />
      <ListGroup>
        {list.map((r) => <ListRow key={r.key} icon={STATE[r.state].icon} title={datedTitle(r.date, r.match ? kind(r.match) : r.settlement?.memo || '지워진 경기')} sub={STATE[r.state].sub} right={<Amount n={r.amount} />} onPress={() => onPress(r)} />)}
      </ListGroup>
    </View>
  ));
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  first: { marginTop: 16 },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
  when: { color: colors.text, ...font.cardTitle, ...font.num, lineHeight: 24 },
  place: { color: colors.textBody, ...font.sub, fontSize: 12, lineHeight: 16 },
  ticket: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, backgroundColor: colors.greenFill },
  ticketText: { color: colors.onGreen, fontSize: 12, lineHeight: 16, fontWeight: '800', ...font.num },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 48, marginTop: 8 },
  totalLabel: { color: colors.text, ...font.section },
  totalValue: { flexShrink: 1, color: colors.green, ...font.section, ...font.num, textAlign: 'right' },
  kicker: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  price: { color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6, ...font.num },
  amount: { color: colors.text, ...font.body, ...font.num, lineHeight: 24 },
  space: { flexGrow: 1, minHeight: 16 },
  later: { marginBottom: 8, color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
