// 정산 탭 — Kickday 시안 45(팀장)·46(팀원)·48(진행 중인 정산 없음). 금액·입금 표시·확인·완료는 settlementStore 가 맡는다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Image, RefreshControl, ScrollView, StyleSheet, View, type ImageStyle } from 'react-native';
import { Appear } from '../../../components/Appear';
import { Avatar } from '../../../components/Avatar';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { ProgressBar } from '../../../components/ProgressBar';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { Segmented } from '../../../components/Segmented';
import { TabHeader } from '../../../components/TabHeader';
import { showToast } from '../../../components/Toast';
import { ToneChip } from '../../../components/ToneChip';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { Icon } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { useTopOnChange } from '../../../lib/useTopOnChange';
import { colors, font, raised, size } from '../../../theme';
import { TabBarSpace } from '../../../navigation/TabBarSpace';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { settlementTargetIds } from '../../attendance/utils/capacity';
import { agoText, matchWhen } from '../../attendance/utils/matchWhen';
import { useBookingStore } from '../../booking/bookingStore';
import { notifyTeam } from '../../notifications/services/pushService';
import { notifyMessage } from '../../notifications/utils/notifyResult';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { AccountSheet } from '../components/AccountSheet';
import { SendMoneySheet } from '../components/SendMoneySheet';
import { headCount, useSettlementStore, type Settlement, type ShareRow } from '../stores/settlementStore';

type Status = 'marked' | 'unpaid' | 'paid';
const LABEL: Record<Status, string> = { marked: '확인 대기', unpaid: '미납', paid: '완료' };
const statusOf = (s: ShareRow): Status => (s.paid ? 'paid' : s.markedPaid ? 'marked' : 'unpaid');
const won = (n: number) => `${n.toLocaleString()}원`;
const titleOf = (s: Settlement) => s.memo || '구장비 정산';
const wallet = require('../../../kickday/assets/wallet.png');

export function SettlementScreen({ navigation }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const isAdmin = activeTeam?.role === 'admin';
  const matches = useAttendanceStore((s) => s.matches);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);
  const { current, others, pendingMatches, loaded, error, load, pick } = useSettlementStore();
  const [refreshing, setRefreshing] = useState(false);
  const [finished, setFinished] = useState<Settlement | null>(null); // 방금 끝낸 정산 — 닫을 때까지 축하 화면을 둔다
  useEffect(() => setFinished(null), [activeTeam?.team.id, isAdmin]);

  useEffect(() => {
    if (!activeTeam) return;
    let stale = false;
    (async () => {
      await loadMatches();
      // 일정 조회 중 팀이 바뀌었으면 이전 팀 정산 조회를 시작하지 않는다 (H-01 보완)
      if (!stale) await load(activeTeam.team.id, activeTeam.membershipId);
    })();
    return () => {
      stale = true;
    };
  }, [activeTeam?.team.id, isAdmin]); // 역할이 바뀌면 볼 수 있는 자료도 바뀐다

  // 아래쪽 '다른 진행 중 정산'을 누르거나 정산을 끝내면 내용이 통째로 바뀐다
  const scroll = useRef<ScrollView>(null);
  useTopOnChange(`${finished?.id ?? ''} ${current?.id ?? ''}`, scroll);

  if (!activeTeam) {
    return (
      <ScreenGradient>
        <TabHeader title="정산" hideTeam hideBell />
        <EmptyState large icon="wallet" title="팀에 가입하면 정산이 보여요" subtitle="먼저 팀을 만들거나 가입해 보세요." actionLabel="팀 만들기 / 가입" onAction={() => navigation.navigate('Team')} />
      </ScreenGradient>
    );
  }

  const reload = () => load(activeTeam.team.id, activeTeam.membershipId);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadMatches(), reload()]).catch(() => {});
    setRefreshing(false);
  };
  const toPast = () => navigation.navigate('PastSettlements');
  const toForm = (matchId?: string) => navigation.navigate('SettlementForm', matchId ? { matchId } : undefined);
  const pastButton = <PrimaryButton quiet compact label="지난 내역" onPress={toPast} />;

  if (!loaded || (error && !current && pendingMatches.length === 0)) {
    return (
      <ScreenGradient>
        <TabHeader title={isAdmin ? '정산' : '내 정산'} hideTeam hideBell onBack={isAdmin ? () => navigation.navigate('Costs') : undefined} />
        {!loaded ? <LoadingState /> : <EmptyState large icon="cloud-off" title="정산을 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={reload} />}
      </ScreenGradient>
    );
  }

  // 끝났는데 아직 정산을 안 만든 경기, 펼친 것 말고 진행 중인 정산 — 있을 때만
  const extra = (
    <>
      {isAdmin && pendingMatches.length > 0 && (
        <>
          <SectionTitle title="정산할 경기" />
          <ListGroup>
            {pendingMatches.map((p) => {
              const m = matches.find((x) => x.id === p.matchId);
              const n = m ? settlementTargetIds(m.votes, m.capacity).length : p.attendCount;
              return <ListRow key={p.matchId} icon="calendar-days" title={p.label} sub={`참석 ${n}명 · ${agoText(p.daysSince)}`} onPress={() => toForm(p.matchId)} />;
            })}
          </ListGroup>
        </>
      )}
      {others.length > 0 && (
        <>
          <SectionTitle title="다른 진행 중 정산" />
          <ListGroup>
            {others.map((s) => {
              const mine = s.shares.find((x) => x.isMe);
              const left = s.shares.filter((x) => !x.paid).length;
              return <ListRow key={s.id} icon="receipt-text" title={titleOf(s)} sub={isAdmin ? `${won(s.totalAmount)} · 확인 전 ${left}명` : mine ? `내 몫 ${won(mine.amount)} · ${LABEL[statusOf(mine)]}` : '내가 낼 금액 없음'} onPress={() => pick(s.id)} />;
            })}
          </ListGroup>
        </>
      )}
    </>
  );

  return (
    <ScreenGradient>
      <TabHeader
        title={isAdmin || !current ? '정산' : '내 정산'}
        onBack={isAdmin ? () => navigation.navigate('Costs') : undefined}
        hideTeam
        hideBell
        right={isAdmin && current ? <PrimaryButton quiet compact icon="plus" label="새 정산" onPress={() => toForm()} /> : pastButton}
      />
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.green} />}
      >
        {!!error && <ErrorRetry message="새 내용을 불러오지 못했어요" onRetry={reload} />}
        {finished ? (
          <Finished s={finished} left={others.length + (current ? 1 : 0)} toPast={toPast} onClose={() => setFinished(null)} />
        ) : !current ? (
          <None isAdmin={isAdmin} onCreate={() => toForm()} extra={extra} />
        ) : isAdmin ? (
          <AdminSettlement key={current.id} s={current} team={activeTeam.team} navigation={navigation} toPast={toPast} extra={extra} onDone={setFinished} />
        ) : (
          <MySettlement key={current.id} s={current} navigation={navigation} extra={extra} />
        )}
        <TabBarSpace />
      </ScrollView>
    </ScreenGradient>
  );
}

/** 저장 한 번(job 이 문구를 돌려주면 그것으로 알린다) — 두 번 누름은 한 번만 가고, 팀을 바꾼 뒤 끝난 저장의 안내는 새 팀 화면에 띄우지 않는다 */
function useAct() {
  const lock = useLock();
  const act = (key: string, job: () => Promise<string | void>, done: string, failed: string, onFail?: (message: string) => void) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    return lock.run(key, async () => {
      try {
        const message = (await job()) || done;
        if (message && isActiveTeam(teamId)) showToast({ message, duration: 3500 }); // 문구가 비면 화면이 결과를 보여 준다
      } catch (e) {
        if (!isActiveTeam(teamId)) return;
        const message = errorText(e, failed);
        if (onFail) onFail(message);
        else showToast({ message, duration: 3500 });
      }
    });
  };
  return { busy: lock.busy, act };
}

const accountOf = (s: Settlement) => (s.accountNo ? { bankName: s.bankName ?? '', accountNo: s.accountNo, accountHolder: s.accountHolder ?? '' } : null);

function AdminSettlement({ s, team, navigation, toPast, extra, onDone }: { onDone: (s: Settlement) => void; s: Settlement; team: { id: string; name: string }; navigation: BottomTabScreenProps<any>['navigation']; toPast: () => void; extra: ReactNode }) {
  const members = useTeamStore((x) => x.members);
  const fee = useBookingStore((x) => x.byMatch[s.matchId]?.fee);
  const confirmPaid = useSettlementStore((x) => x.confirmPaid);
  const undoPaid = useSettlementStore((x) => x.undoPaid);
  const complete = useSettlementStore((x) => x.complete);
  const { busy, act } = useAct();
  const [filter, setFilter] = useState<Status | null>(null);
  const [account, setAccount] = useState(false);
  const [reminded, setReminded] = useState(false);

  const by: Record<Status, ShareRow[]> = { marked: [], unpaid: [], paid: [] };
  for (const x of s.shares) by[statusOf(x)].push(x);
  const tab = filter ?? (by.marked.length ? 'marked' : by.unpaid.length ? 'unpaid' : 'paid');
  const collected = by.paid.reduce((t, x) => t + x.amount, 0);
  // 1인당 금액을 10원 단위로 올려 실제로 모이는 돈은 총 금액보다 많을 수 있다
  const billed = s.shares.reduce((t, x) => t + x.amount, 0);
  const allPaid = s.shares.length > 0 && by.paid.length === s.shares.length;
  const nameOf = (x: ShareRow) => x.guestName ?? members.find((m) => m.id === x.teamMemberId)?.displayName ?? x.name;
  // 게스트는 앱 계정이 없어 알림을 받을 수 없다
  const remindIds = by.unpaid.map((x) => members.find((m) => m.id === x.teamMemberId)?.userId).filter((id): id is string => !!id);

  const confirm = (x: ShareRow) => {
    const save = () => act(x.id, () => confirmPaid([x.id]), `${nameOf(x)}님 입금을 확인했어요`, '입금 확인을 저장하지 못했어요. 다시 눌러 주세요');
    if (x.markedPaid) return void save();
    // 보냈다고 알리지 않은 사람은 한 번 더 묻는다
    confirmThen('납부 처리', `${nameOf(x)}님은 아직 송금했다고 알리지 않았어요. ${won(x.amount)}을 받은 것으로 처리할까요?`, '납부 처리', save);
  };
  const undo = (x: ShareRow) =>
    confirmThen('입금 확인 되돌리기', `${nameOf(x)}님의 ${won(x.amount)} 입금 확인을 취소할까요? ${x.markedPaid ? '확인 대기로' : '미납으로'} 돌아가요.`, '되돌리기', () =>
      void act(x.id, () => undoPaid(s.id, x.id), `${nameOf(x)}님 입금 확인을 되돌렸어요`, '되돌리지 못했어요. 다시 눌러 주세요'));
  const confirmAll = () => {
    const ids = by.marked.map((x) => x.id);
    confirmThen('모두 입금 확인', `${ids.length}명이 보낸 ${won(by.marked.reduce((t, x) => t + x.amount, 0))}을 모두 받았나요?`, '모두 확인', () => void act('all', () => confirmPaid(ids), `${ids.length}명 입금을 확인했어요`, '입금 확인을 저장하지 못했어요. 다시 눌러 주세요'));
  };
  const remind = () =>
    act('remind', async () => {
      const result = await notifyTeam(team.id, `${team.name} 정산`, `${titleOf(s)}를 아직 보내지 않으셨어요`, undefined, remindIds, 'Settlement');
      setReminded(result.pushed > 0);
      return notifyMessage(result); // 몇 명에게 갔는지 그대로 알린다
    }, '', '알림을 보내지 못했어요. 다시 눌러 주세요');

  return (
    <>
      <Appear index={0}>
        <ForestSurface kind="bill">
          <Image source={wallet} accessible={false} resizeMode="contain" style={styles.walletCorner as ImageStyle} />
          <Text style={[styles.billTitle, styles.billNarrow]}>{titleOf(s)}</Text>
          <GradientText style={styles.money}>{won(collected)}</GradientText>
          <Text style={styles.dim}>총 {won(s.totalAmount)} 중 입금 확인</Text>
          {billed > s.totalAmount && <Text style={styles.dim}>10원 단위로 올려 {won(billed - s.totalAmount)}이 더 모여요</Text>}
          <ProgressBar now={by.paid.length} max={s.shares.length} style={styles.track} />
          <View style={styles.between}>
            <Text style={styles.leftMoney}>{allPaid ? '모두 모였어요' : `${won(billed - collected)} 남았어요`}</Text>
            <Text style={styles.dim}>{s.shares.length}명 중 {by.paid.length}명 확인</Text>
          </View>
        </ForestSurface>
        <BookingLine fee={fee} s={s} />
        {accountOf(s) && (
          <Pressable onPress={() => setAccount(true)} accessibilityRole="button" scaleOnPress={false} style={styles.account}>
            <Icon name="landmark" size={18} color={colors.text} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>정산 계좌</Text>
              <Text style={styles.small}>{s.bankName} · {s.accountHolder}</Text>
            </View>
            <Icon name="chevron-right" size={16} color={colors.text} />
          </Pressable>
        )}
      </Appear>
      <Appear index={1}>
        <SectionTitle title="납부 현황" action="지난 내역" onAction={toPast} />
        <Segmented options={(['marked', 'unpaid', 'paid'] as const).map((k) => ({ key: k, label: `${LABEL[k]} ${by[k].length}` }))} value={tab} onChange={setFilter} accessibilityLabel="납부 현황" />
        <View style={styles.list}>
          {by[tab].length === 0 && <Text style={styles.none}>{allPaid ? '모두 납부했어요.' : '해당하는 팀원이 없어요.'}</Text>}
          {by[tab].map((x, i) => (
            <View key={x.id} style={[styles.payer, i > 0 && styles.line]}>
              <Avatar id={x.teamMemberId ?? x.id} name={nameOf(x)} size={32} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{nameOf(x)}{x.isMe ? ' (나)' : ''}</Text>
                <Text style={styles.sub}>{won(x.amount)}</Text>
              </View>
              {tab === 'paid' ? (
                <>
                  <View style={styles.done}><Icon name="check" size={16} color={colors.green} /><Text style={styles.doneText}>완료</Text></View>
                  {s.status === 'open' && <PrimaryButton compact quiet label="되돌리기" accessibilityLabel={`${nameOf(x)} 입금 확인 되돌리기`} loading={busy(x.id) || busy('all')} loadingLabel="저장 중" disabled={busy('complete')} onPress={() => undo(x)} />}
                </>
              ) : (
                <PrimaryButton
                  compact
                  quiet={tab === 'unpaid' || by.marked.length > 1}
                  label={tab === 'marked' ? '입금 확인' : '납부 처리'}
                  accessibilityLabel={`${nameOf(x)} ${tab === 'marked' ? '입금 확인' : '납부 처리'}`}
                  loading={busy(x.id)}
                  loadingLabel="저장 중"
                  onPress={() => confirm(x)}
                />
              )}
            </View>
          ))}
          {tab === 'marked' && by.marked.length > 1 && (
            <PrimaryButton icon="check-check" label={`${by.marked.length}명 모두 입금 확인`} loading={busy('all')} loadingLabel="저장 중" onPress={confirmAll} style={styles.all} />
          )}
        </View>
      </Appear>
      {extra}
      <View style={styles.space} />
      {allPaid ? (
        <PrimaryButton label="정산 완료" icon="check-check" loading={busy('complete')} loadingLabel="저장하는 중" disabled={busy('all') || s.shares.some((x) => busy(x.id))} onPress={() => act('complete', async () => { await complete(s.id); if (isActiveTeam(team.id)) onDone(s); }, '', '완료하지 못했어요. 다시 눌러 주세요')} />
      ) : remindIds.length > 0 ? (
        <PrimaryButton quiet icon="bell" label={reminded ? '미납자에게 알림을 보냈어요' : `미납 ${remindIds.length}명에게만 알림 보내기`} done={reminded} disabled={reminded} loading={busy('remind')} loadingLabel="보내는 중" onPress={remind} />
      ) : (
        <Text style={styles.status}>{by.unpaid.length ? '남은 미납자는 앱 알림을 받을 수 없어요.' : '미납자가 없어요. 입금만 확인해 주세요.'}</Text>
      )}
      <AccountSheet visible={account} onClose={() => setAccount(false)} account={accountOf(s)} onChange={() => { setAccount(false); navigation.navigate('SettlementAccount'); }} />
    </>
  );
}

/** 예약 기록의 구장비와 정산 금액이 어긋날 때만 알린다 */
function BookingLine({ fee, s }: { fee?: number; s: Settlement }) {
  if (fee === undefined || s.bookingFee === fee) return null;
  return (
    <Text style={styles.warn}>
      {s.bookingFee === null
        ? `예약 기록의 구장비 ${won(fee)}은 이 정산과 연결되지 않았어요.`
        : `예약 기록의 구장비가 ${won(fee)}으로 바뀌었어요. 입금이 시작돼 정산은 ${won(s.bookingFee)} 그대로예요.`}
    </Text>
  );
}

function MySettlement({ s, navigation, extra }: { s: Settlement; navigation: BottomTabScreenProps<any>['navigation']; extra: ReactNode }) {
  const match = useAttendanceStore((x) => x.matches.find((m) => m.id === s.matchId));
  const markPaid = useSettlementStore((x) => x.markPaid);
  const { busy, act } = useAct();
  const [sheet, setSheet] = useState<'send' | 'account' | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const mine = s.shares.find((x) => x.isMe);
  const status = mine && statusOf(mine);
  // 계좌는 이번에 낼 사람에게만 보인다
  const account = mine ? accountOf(s) : null;
  const mark = (on: boolean) =>
    mine && act('mark', async () => { await markPaid(mine.id, on); setSheet(null); }, on ? '팀장에게 송금했다고 알렸어요' : '송금 표시를 취소했어요', '저장하지 못했어요. 다시 눌러 주세요', on ? setSendError : undefined);

  return (
    <>
      <Appear index={0}>
        <ForestSurface kind="bill">
          <View style={styles.billHead}>
            <Text style={[styles.billTitle, { flexShrink: 1 }]}>{titleOf(s)}</Text>
            {status && <View><ToneChip tone={status === 'paid' ? 'green' : 'amber'} label={{ unpaid: '입금 전', marked: '확인 대기', paid: '납부 완료' }[status]} /></View>}
          </View>
          <GradientText style={styles.price}>{won(mine?.amount ?? 0)}</GradientText>
          <Text style={[styles.dim, { marginTop: 8 }]}>총 {won(s.totalAmount)} · {headCount(s)}명 균등 분할</Text>
          <View style={styles.hr} />
          {status === 'unpaid' ? (
            <PrimaryButton label="송금 방법 보기" icon="arrow-up-right" onPress={() => { setSendError(null); setSheet('send'); }} />
          ) : (
            <View style={styles.resultRow}>
              {status === 'paid' && <Icon name="circle-check" size={24} color={colors.green} />}
              <Text style={[styles.result, status === 'paid' && styles.resultPaid]}>{status === 'paid' ? '입금이 확인됐어요' : status === 'marked' ? '팀장의 입금 확인을 기다려 주세요.' : '이번 정산에서는 낼 금액이 없어요.'}</Text>
            </View>
          )}
          {status === 'marked' && (
            <Pressable onPress={() => mark(false)} disabled={busy('mark')} accessibilityRole="button" style={styles.undo}><Text style={styles.undoText}>아직 안 보냈어요</Text></Pressable>
          )}
        </ForestSurface>
      </Appear>
      <Appear index={1}>
        {account && (
          <>
            <SectionTitle title="입금 계좌" />
            <ListGroup>
              <ListRow icon="landmark" title={account.accountNo} sub={`${account.bankName} · ${account.accountHolder}`} onPress={() => setSheet('account')} />
            </ListGroup>
          </>
        )}
        <SectionTitle title="정산 내역" />
        <ListGroup>
          {match && <ListRow icon="calendar-days" title={`${matchWhen(match.match_date).monthDay} ${match.match_type === 'external' ? '대외전' : '자체전'}`} sub={match.location || '장소 미정'} onPress={() => navigation.navigate('MatchDetail', { matchId: match.id })} />}
          <ListRow icon="users" title={`참석자 ${headCount(s)}명`} sub={s.surplus > 0 ? `10원 단위로 올려 ${won(s.surplus)}이 더 모여요` : undefined} value={`1인당 ${won(s.perPerson)}`} />
        </ListGroup>
        {status === 'unpaid' && <Text style={styles.hint}>송금 후 입금 사실을 알려 주세요. 팀장이 확인하면 납부 완료로 바뀌어요.</Text>}
      </Appear>
      {extra}
      <SendMoneySheet visible={sheet === 'send' && status === 'unpaid'} onClose={() => setSheet(null)} account={account} amount={mine?.amount ?? 0} saving={busy('mark')} error={sendError} onSent={() => { setSendError(null); void mark(true); }} />
      <AccountSheet visible={sheet === 'account' && !!account} onClose={() => setSheet(null)} account={account} />
    </>
  );
}

/** 정산을 끝낸 직후 — 다 모은 돈과 사람 수를 크게 보여 주고 다음 할 일로 보낸다 */
function Finished({ s, left, toPast, onClose }: { s: Settlement; left: number; toPast: () => void; onClose: () => void }) {
  return (
    <View style={styles.finished}>
      <Image source={wallet} accessible={false} resizeMode="contain" style={styles.walletBig as ImageStyle} />
      <Text accessibilityRole="header" style={styles.finishedTitle}>정산이 끝났어요!</Text>
      <GradientText style={styles.finishedMoney}>{won(s.shares.reduce((t, x) => t + x.amount, 0))}</GradientText>
      <Text style={styles.finishedText}>{titleOf(s)} · {s.shares.length}명이 모두 냈어요</Text>
      <PrimaryButton label={left > 0 ? `남은 정산 ${left}건 보기` : '확인'} onPress={onClose} style={styles.finishedButton} />
      <PrimaryButton quiet label="지난 내역 보기" onPress={() => { onClose(); toPast(); }} style={styles.finishedSecond} />
    </View>
  );
}

function None({ isAdmin, onCreate, extra }: { isAdmin: boolean; onCreate: () => void; extra: ReactNode }) {
  return (
    <>
      <View style={styles.scene}>
        <EmptyState
          large
          art={<Image source={wallet} accessible={false} resizeMode="contain" style={styles.walletBig as ImageStyle} />}
          title="진행 중인 정산이 없어요"
          subtitle={isAdmin ? '경기가 끝나면 참석 명단을 불러와\n구장비를 나눌 수 있어요.' : '팀장이 정산을 만들면\n내가 낼 금액과 계좌가 여기에 보여요.'}
          actionLabel={isAdmin ? '정산 만들기' : undefined}
          actionIcon="plus"
          onAction={onCreate}
        />
      </View>
      {extra}
      <SectionTitle title="정산하는 방법" />
      <ListGroup>
        <ListRow icon="users" title="참석자 확인" sub="경기 명단에서 정산 대상을 확인해요." />
        <ListRow icon="calculator" title="구장비 입력" sub="1인당 금액을 자동으로 계산해요." />
        <ListRow icon="check-check" title="입금 확인" sub="미납자에게만 알림을 보낼 수 있어요." />
      </ListGroup>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  // 시안 45·46 금액 카드
  walletCorner: { position: 'absolute', right: 11, top: 10, width: '23%', height: 78, transform: [{ rotate: '6deg' }] },
  billHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  billTitle: { color: colors.textBody, fontSize: 15, lineHeight: 24, fontWeight: '700', letterSpacing: -0.5 },
  billNarrow: { maxWidth: '72%' },
  money: { color: colors.text, fontSize: 27, lineHeight: 40, fontWeight: '800', letterSpacing: -1.5, ...font.num },
  price: { marginTop: 16, color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6, ...font.num },
  dim: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  track: { marginTop: 16, marginBottom: 8 },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  small: { color: colors.textBody, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: -0.4, ...font.num },
  leftMoney: { color: colors.text, ...font.cardTitle, ...font.num, lineHeight: 24 },
  hr: { height: 1, marginVertical: 16, backgroundColor: 'rgba(255,255,255,0.09)' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resultPaid: { ...font.section, color: colors.green },
  result: { flexShrink: 1, color: colors.text, fontSize: 15, lineHeight: 24, fontWeight: '700', letterSpacing: -0.5 },
  undo: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 48 },
  undoText: { color: colors.textBody, ...font.sub, lineHeight: 24, fontWeight: '700', textDecorationLine: 'underline' },

  account: { ...raised, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, marginTop: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card },
  rowTitle: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  sub: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 16 },
  warn: { marginTop: 8, color: colors.gold, ...font.sub, lineHeight: 24 },

  list: { marginTop: 8 },
  payer: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 72 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  done: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  doneText: { color: colors.green, ...font.cardTitle, lineHeight: 24 },
  all: { marginTop: 8 },
  none: { marginVertical: 24, color: colors.textMuted, ...font.body, lineHeight: 24, textAlign: 'center' },
  space: { flexGrow: 1, minHeight: 16 },
  status: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },

  finished: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 32 },
  finishedTitle: { color: colors.text, ...font.lead, textAlign: 'center' },
  finishedMoney: { marginTop: 16, fontSize: 40, lineHeight: 48, fontWeight: '800', letterSpacing: -2, textAlign: 'center', ...font.num },
  finishedText: { marginTop: 8, color: colors.textBody, ...font.body, lineHeight: 24, textAlign: 'center' },
  finishedButton: { alignSelf: 'stretch', marginTop: 32 },
  finishedSecond: { alignSelf: 'stretch', marginTop: 8 },

  scene: { marginHorizontal: -16 },
  walletBig: { width: 144, height: 144, marginBottom: 16 },
});
