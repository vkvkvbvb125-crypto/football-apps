// 정산 만들기 — Kickday 시안 50. 대상은 settlementTargetIds(정원 안 참석자), 금액은 splitAmount·create_settlement 와 같은 규칙이다.
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../../components/Avatar';
import { CheckBox } from '../../../components/CheckBox';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { Field, FieldLabel } from '../../../components/Field';
import { ForestSurface } from '../../../components/ForestSurface';
import { FormScreen } from '../../../components/FormScreen';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font, radius, raised } from '../../../theme';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { settlementTargetIds } from '../../attendance/utils/capacity';
import { agoText, matchWhen } from '../../attendance/utils/matchWhen';
import { useBookingStore } from '../../booking/bookingStore';
import { notifyTeam } from '../../notifications/services/pushService';
import { notifyMessage } from '../../notifications/utils/notifyResult';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { canSettle } from '../../matchday/utils/matchday';
import { nextAccount, useSettlementStore } from '../stores/settlementStore';
import { moneyDigits, moneyText, splitAmount } from '../utils/split';

const kind = (m: { match_type?: string }) => (m.match_type === 'external' ? '대외전' : '자체전');

export function SettlementFormScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const asked = (route.params as { matchId?: string } | undefined)?.matchId;
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const pending = useSettlementStore((s) => s.pendingMatches);
  const { loaded, error, current, others, past, skipped, load, pick } = useSettlementStore();
  const feesLoaded = useBookingStore((s) => s.loaded); // 구장비 안내 줄이 나중에 끼어들지 않게 읽은 뒤에 연다
  const loadAccount = useSettlementStore((s) => s.loadAccount);
  const matches = useAttendanceStore((s) => s.matches);
  const { loaded: matchesLoaded, error: matchesError, loadMatches } = useAttendanceStore();
  const [picked, setPicked] = useState(asked);
  const [choosing, setChoosing] = useState(false);
  // 저장이 끝나 목록에서 빠진 뒤 화면이 닫히는 동안 '경기 없음'이 번쩍이지 않게
  const [finishing, setFinishing] = useState<string | null>(null);
  const teamId = activeTeam?.team.id;
  const isAdmin = activeTeam?.role === 'admin';
  useEffect(() => {
    if (teamId && isAdmin) loadAccount(teamId);
  }, [teamId, isAdmin]);

  // 팀을 바꾸면 고른 경기는 이전 팀 것이라 새 팀의 첫 경기로 돌아간다
  const mine = (id?: string) => matches.find((m) => m.id === id && m.team_id === teamId);
  const [from] = useState(teamId);
  const gone = !!picked && teamId === from && !mine(picked); // 그 사이 취소된 경기 — 말없이 다른 경기로 바꿔 열지 않는다
  const match = gone ? undefined : mine(picked) ?? mine(pending[0]?.matchId);
  const matchId = match?.id;
  // 이 경기의 정산이 이미 있으면 (다른 팀장이 먼저 만들었거나) 만들기 대신 그 정산으로
  const made = isAdmin && !!picked && !finishing ? [current, ...others, ...past].find((s) => s?.matchId === picked) : undefined;
  useEffect(() => {
    if (!made) return;
    if (made.status === 'done') return navigation.replace('PastSettlements');
    pick(made.id);
    navigation.navigate('Main', { screen: 'Settlement' }, { pop: true });
  }, [made?.id]);
  // 정산할 경기 목록은 최근 것만 담고 늦게 올 수 있어, 고른 경기는 같은 조건으로 직접 본다
  const open = !!match && (finishing === matchId || pending.some((p) => p.matchId === matchId) || (loaded && !error && !skipped.includes(match.id) && canSettle(match, Date.now())));

  if (!teamId || !isAdmin || !open || made || !feesLoaded) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="정산 만들기" onBack={navigation.goBack} />
        {!isAdmin ? (
          <EmptyState icon="shield" title="정산은 팀장이 만들어요" />
        ) : !loaded || !matchesLoaded || open || made ? (
          <LoadingState />
        ) : error || (gone && matchesError) ? (
          <EmptyState large icon="cloud-off" title="정산을 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => { load(teamId!, activeTeam!.membershipId); if (matchesError) loadMatches(); }} />
        ) : gone ? (
          <EmptyState large icon="calendar-days" title="경기를 찾을 수 없어요" subtitle="취소했거나 지워진 경기예요." />
        ) : (
          <EmptyState large icon="receipt-text" title="정산할 경기가 없어요" subtitle="끝난 경기가 생기면 참석자와 구장비를 불러와 여기서 나눌 수 있어요." actionLabel="일정 보기" onAction={() => navigation.navigate('Main', { screen: 'Attendance' }, { pop: true })} />
        )}
      </SafeAreaView>
    );
  }
  return (
    <>
      <SettlementForm
        key={match.id}
        match={match}
        navigation={navigation}
        onFinishing={setFinishing}
        onChoose={pending.length > 1 ? () => setChoosing(true) : undefined}
      />
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="정산할 경기">
        <ListGroup plain>
          {pending.map((p) => (
            <ListRow key={p.matchId} icon="calendar-days" title={p.label} sub={agoText(p.daysSince)} onPress={() => { setPicked(p.matchId); setChoosing(false); }} />
          ))}
        </ListGroup>
      </Sheet>
    </>
  );
}

function SettlementForm({ match, navigation, onFinishing, onChoose }: { match: MatchWithVotes; navigation: NativeStackScreenProps<any>['navigation']; onFinishing: (matchId: string | null) => void; onChoose?: () => void }) {
  const teamId = match.team_id;
  const teamName = useTeamStore((s) => s.activeTeam!.team.name);
  const membershipId = useTeamStore((s) => s.activeTeam!.membershipId);
  const members = useTeamStore((s) => s.members);
  const fee = useBookingStore((s) => s.byMatch[match.id]?.fee);
  const account = useSettlementStore(useShallow(nextAccount)); // 지난 정산에서 만든 계좌는 매번 새 객체라 값으로 비교한다
  const create = useSettlementStore((s) => s.create);
  const skip = useSettlementStore((s) => s.skip);
  const when = matchWhen(match.match_date);
  const [name, setName] = useState(`${when.month}월 구장비`);
  // 손대기 전에는 예약 기록의 구장비를 따라간다 (예약 기록이 늦게 와도 입력하던 값은 지우지 않는다)
  const [typed, setTyped] = useState<string | null>(null);
  const [exempt, setExempt] = useState<Record<string, boolean>>({});
  const [listing, setListing] = useState(false);
  const lock = useLock();
  const saving = lock.busy('save');

  const totalText = typed ?? (fee ? String(fee) : '');
  const total = Number(totalText) || 0;
  const attendees = settlementTargetIds(match.votes, match.capacity);
  const targets = attendees.filter((id) => !exempt[id]);
  const { perPerson, surplus } = splitAmount(total, targets.length);
  const nameFor = (id: string) => members.find((m) => m.id === id)?.displayName ?? '팀원';
  const place = match.location || '장소 미정';

  // 정산 만들기와 정산 없이 끝내기는 같은 잠금 — 둘이 동시에 가지 않는다
  const finish = (job: () => Promise<void>, done: string, failed: string, after?: () => void) =>
    lock.run('save', async () => {
      onFinishing(match.id);
      try {
        await job();
        after?.();
        if (!isActiveTeam(teamId)) return onFinishing(null);
        navigation.goBack();
        showToast({ message: done, duration: 3500 });
      } catch (e) {
        onFinishing(null);
        if (!isActiveTeam(teamId)) return;
        showToast({ message: errorText(e, failed), duration: 3500 });
      }
    });

  // 정산이 저장된 뒤에만 한 번 부른다. 받을 사람은 낼 사람 중 나를 뺀 팀원(면제·대기는 targets 에 없다). 정산 이름은 직접 쓴 글이라 계좌가 섞일 수 있어 알림에 넣지 않는다
  const ask = () => {
    const to = targets.filter((id) => id !== membershipId).map((id) => members.find((m) => m.id === id)?.userId).filter((id): id is string => !!id);
    const tell = (message: string) => isActiveTeam(teamId) && showToast({ message, duration: 4000 });
    notifyTeam(teamId, `${teamName} 정산 요청`, `${when.monthDay} 경기 회비 ${perPerson.toLocaleString()}원을 보내 주세요`, undefined, to, 'Settlement')
      .then((r) => tell(`정산을 만들었어요. ${notifyMessage(r)}`))
      .catch(() => tell('정산은 만들었지만 알림은 보내지 못했어요. 정산 화면에서 다시 알릴 수 있어요'));
  };

  const submit = () => {
    if (attendees.length === 0) return showToast({ message: '참석한 팀원이 없어 나눌 수 없어요' });
    if (total <= 0) return showToast({ message: '총 금액을 입력해 주세요' });
    if (targets.length === 0) return showToast({ message: '정산 대상을 한 명 이상 골라 주세요' });
    if (account === undefined) return showToast({ message: '계좌를 불러오고 있어요. 잠시 뒤 다시 눌러 주세요' });
    if (!account) {
      showToast({ message: '입금받을 계좌를 먼저 등록해 주세요' });
      return navigation.navigate('SettlementAccount');
    }
    return finish(
      () => create({ matchId: match.id, teamId, totalAmount: total, targets: attendees.map((id) => ({ teamMemberId: id })), exemptIds: attendees.filter((id) => exempt[id]), memo: name.trim() || undefined, account, createdBy: membershipId }),
      `${targets.length}명에게 ${perPerson.toLocaleString()}원씩 정산을 만들었어요`,
      '정산을 만들지 못했어요. 다시 시도해 주세요',
      ask
    );
  };

  const end = () =>
    confirmThen('정산 없이 끝내기', '이 경기는 회비를 걷지 않고 끝낼까요? 나중에 다시 정산을 만들 수 없어요.', '끝내기', () => {
      if (isActiveTeam(teamId)) void finish(() => skip(match.id), '정산 없이 끝냈어요', '끝내지 못했어요. 다시 시도해 주세요');
    });

  return (
    <>
      <FormScreen title="정산 만들기" leave="back" onLeave={navigation.goBack} submitLabel="정산 요청하기" submitIcon="send" submitting={saving} onSubmit={submit}>
        <ForestSurface>
          <View style={styles.top}>
            <Text style={styles.eyebrow}>경기 비용</Text>
            {onChoose && (
              <Pressable onPress={onChoose} disabled={saving} hitSlop={12} accessibilityRole="button" accessibilityLabel="다른 경기 고르기"><Text style={styles.change}>다른 경기</Text></Pressable>
            )}
          </View>
          <Text style={styles.match}>{when.monthDay} {kind(match)}</Text>
          <Text style={styles.kicker}>{place} · 참석 {attendees.length}명</Text>
        </ForestSurface>
        <FieldLabel>정산 이름</FieldLabel>
        <Field value={name} onChangeText={setName} editable={!saving} maxLength={36} placeholder="예: 구장비 + 음료" accessibilityLabel="정산 이름" />
        <FieldLabel>총 금액 (원)</FieldLabel>
        <Field value={moneyText(totalText)} onChangeText={(t) => setTyped(moneyDigits(t))} editable={!saving} keyboardType="number-pad" placeholder="예: 150,000" accessibilityLabel="총 금액 (원)" style={font.num} />
        {!!fee && <Text style={styles.hint}>예약 기록의 구장비 {fee.toLocaleString()}원을 불러왔어요. 다른 비용이 있으면 더해 주세요.</Text>}
        <SectionTitle title="정산 대상" />
        <ListGroup>
          <ListRow
            icon="users"
            title={targets.length === attendees.length ? '경기 참석자 전원' : `참석자 ${attendees.length}명 중 ${targets.length}명`}
            sub={`${targets.length}명 · 균등 분할`}
            onPress={saving || attendees.length === 0 ? undefined : () => setListing(true)}
          />
          <ListRow
            icon="landmark"
            title="입금 계좌"
            sub={account ? `${account.bankName} ${account.accountNo}` : account === null ? '등록해 주세요' : '불러오는 중'}
            onPress={saving ? undefined : () => navigation.navigate('SettlementAccount')}
          />
        </ListGroup>
        <View style={styles.share}>
          <Text style={styles.shareLabel}>1인당 금액</Text>
          {perPerson > 0 ? <GradientText style={styles.amount}>{`${perPerson.toLocaleString()}원`}</GradientText> : <Text style={styles.amount}>-</Text>}
        </View>
        <Text style={styles.hint}>
          {attendees.length === 0
            ? '참석한 팀원이 없어 나눌 수 없어요.'
            : total <= 0 || targets.length === 0
              ? '총 금액과 대상을 정하면 10원 단위로 나눠요.'
              : surplus === 0
                ? `${targets.length}명에게 같은 금액으로 나눠요.`
                : `10원 단위로 올려서 모두 ${(perPerson * targets.length).toLocaleString()}원, ${surplus.toLocaleString()}원이 더 모여요.`}
        </Text>
        <Pressable onPress={end} disabled={saving} accessibilityRole="button" style={styles.end}><Text style={styles.endText}>정산 없이 끝내기</Text></Pressable>
      </FormScreen>
      <Sheet visible={listing} onClose={() => setListing(false)} title="정산 대상">
        <Text style={styles.sheetHint}>빼는 사람은 이번 회비를 내지 않아요. 남은 사람끼리 나눠요.</Text>
        <ListGroup plain>
          {attendees.map((id) => (
            <Pressable key={id} onPress={() => setExempt((p) => ({ ...p, [id]: !p[id] }))} scaleOnPress={false} accessibilityRole="checkbox" accessibilityLabel={nameFor(id)} aria-checked={!exempt[id]} style={styles.person}>
              <Avatar id={id} name={nameFor(id)} size={32} />
              <Text style={styles.personName}>{nameFor(id)}</Text>
              <CheckBox checked={!exempt[id]} />
            </Pressable>
          ))}
        </ListGroup>
        <PrimaryButton label={`${targets.length}명으로 나누기`} disabled={targets.length === 0} onPress={() => setListing(false)} style={styles.sheetDone} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { color: colors.iconTile, fontSize: 11, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  change: { color: colors.textBody, ...font.sub, lineHeight: 24, fontWeight: '700', textDecorationLine: 'underline' },
  match: { marginTop: 8, color: colors.text, ...font.section, fontSize: 18 },
  kicker: { color: colors.textBody, ...font.sub, lineHeight: 24 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
  share: { ...raised, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 56, marginTop: 16, paddingVertical: 8, paddingHorizontal: 16, borderRadius: radius.card, backgroundColor: colors.card },
  shareLabel: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  amount: { flexShrink: 1, color: colors.green, fontSize: 20, lineHeight: 24, fontWeight: '800', letterSpacing: -1, ...font.num },
  end: { alignSelf: 'center', justifyContent: 'center', minHeight: 48, marginTop: 8, paddingHorizontal: 16 },
  endText: { color: colors.textMuted, ...font.sub, lineHeight: 24, fontWeight: '700', textDecorationLine: 'underline' },
  sheetHint: { marginBottom: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  personName: { flex: 1, color: colors.text, ...font.body, lineHeight: 24 },
  sheetDone: { marginTop: 16 },
});
