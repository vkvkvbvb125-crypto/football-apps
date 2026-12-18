// src/features/settlement/screens/SettlementScreen.tsx — 리디자인 v3
// 20260727 마이그레이션의 settlements/settlement_shares 스키마 기반.
// store는 "진행 중인 정산 하나(current)"만 추적한다 — 한 번에 하나씩 정산하는
// 일반적인 사용 흐름에 맞춘 단순화이며, 여러 경기를 동시에 미정산 상태로 열어두면
// 가장 최근 것만 current로 보인다(나머지는 status='open'인 채로 DB엔 남아있음).
import { useMemo, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import * as Clipboard from 'expo-clipboard';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { TabHeader } from '../../../components/TabHeader';
import { colors } from '../../../theme';
import { confirmAction } from '../../../lib/confirm';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../stores/settlementStore';
import { useSettlementScreenData } from '../hooks/useSettlementScreenData';
import { SendMoneySheet } from '../components/SendMoneySheet';
import { CreateSettlementSheet } from '../components/CreateSettlementSheet';
import { PendingSettlementCard, SettlementEmpty } from '../components/PendingSettlementCard';
import { CurrentSettlementCard } from '../components/CurrentSettlementCard';
import { PastSettlementList } from '../components/PastSettlementList';
import { AccountSetupPrompt, EMPTY_ACCOUNT, isAccountComplete, type AccountDraft } from '../components/AccountSetupPrompt';

export function SettlementScreen(_props: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const isAdmin = activeTeam?.role === 'admin';

  const matches = useAttendanceStore((s) => s.matches);

  const pendingMatches = useSettlementStore((s) => s.pendingMatches);
  const current = useSettlementStore((s) => s.current);
  const past = useSettlementStore((s) => s.past);
  const loaded = useSettlementStore((s) => s.loaded);
  const loading = useSettlementStore((s) => s.loading);
  const error = useSettlementStore((s) => s.error);
  const createSettlement = useSettlementStore((s) => s.create);
  const skipSettlement = useSettlementStore((s) => s.skip);
  const markPaid = useSettlementStore((s) => s.markPaid);
  const confirmPaid = useSettlementStore((s) => s.confirmPaid);
  const completeSettlement = useSettlementStore((s) => s.complete);

  const { latestAccount } = useSettlementScreenData();

  const [accountDraft, setAccountDraft] = useState<AccountDraft>(EMPTY_ACCOUNT);
  const [copied, setCopied] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [createSheetMatchId, setCreateSheetMatchId] = useState<string | null>(null);
  // 계좌가 없을 때 정산 시트보다 먼저 띄우는 계좌 입력 단계 (M5)
  const [accountStepMatchId, setAccountStepMatchId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const nameFor = (teamMemberId: string | null) => members.find((m) => m.id === teamMemberId)?.displayName ?? '멤버';

  const copyAccount = async (accountNo: string) => {
    await Clipboard.setStringAsync(accountNo);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const openCreateSheet = (matchId: string) => {
    setActionError(null);
    if (latestAccount || isAccountComplete(accountDraft)) setCreateSheetMatchId(matchId);
    else setAccountStepMatchId(matchId);
  };

  const handleSkip = (matchId: string) => {
    confirmAction({
      title: '정산 없이 종료',
      message: '이 경기는 회비를 걷지 않고 종료할까요? 나중에 다시 정산 만들기로 되돌릴 수 없어요.',
      confirmText: '종료하기',
      cancelText: '취소',
      onConfirm: () => skipSettlement(matchId),
    });
  };

  const createSheetMatch = useMemo(
    () => (createSheetMatchId ? matches.find((m) => m.id === createSheetMatchId) ?? null : null),
    [createSheetMatchId, matches]
  );

  const hasAnySettlement = !!current || past.length > 0 || pendingMatches.length > 0;

  // activeTeam이 없으면 RootNavigator가 Main 탭을 띄우지 않는다 — 타입 좁히기용
  if (!activeTeam) return null;

  const myShare = current?.shares.find((s) => s.isMe);

  return (
    <ScreenGradient>
      <TabHeader title="정산" />

      {loading && !loaded ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.green} />
      ) : !hasAnySettlement ? (
        <SettlementEmpty isAdmin={!!isAdmin} />
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {!!error && <Text style={styles.errorText}>{error}</Text>}
          {!!actionError && <Text style={styles.errorText}>{actionError}</Text>}

          {pendingMatches.map((m) => (
            <View key={m.matchId} style={{ gap: 10 }}>
              <PendingSettlementCard
                matchLabel={m.label}
                attendeeCount={m.attendCount}
                daysSince={m.daysSince}
                isAdmin={!!isAdmin}
                onCreate={() => openCreateSheet(m.matchId)}
                onSkip={isAdmin ? () => handleSkip(m.matchId) : undefined}
              />
            </View>
          ))}

          {current && (
            <CurrentSettlementCard
              current={current}
              isAdmin={!!isAdmin}
              members={members}
              teamId={activeTeam.team.id}
              teamName={activeTeam.team.name}
              copied={copied}
              onCopyAccount={copyAccount}
              onOpenSend={() => setSendOpen(true)}
              onMarkPaid={markPaid}
              onConfirmPaid={confirmPaid}
              onComplete={completeSettlement}
            />
          )}

          {past.length > 0 && <PastSettlementList past={past} />}
        </ScrollView>
      )}

      <SendMoneySheet
        visible={sendOpen}
        onClose={() => setSendOpen(false)}
        bankName={current?.bankName ?? ''}
        accountNo={current?.accountNo ?? ''}
        holder={current?.accountHolder ?? ''}
        amount={myShare?.amount ?? 0}
        onCopied={() => setCopied(true)}
      />

      <CreateSettlementSheet
        visible={!!createSheetMatch}
        onClose={() => setCreateSheetMatchId(null)}
        matchLabel={
          createSheetMatch
            ? `${new Date(createSheetMatch.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}${
                createSheetMatch.location ? ` · ${createSheetMatch.location}` : ''
              }`
            : ''
        }
        attendees={
          createSheetMatch
            ? createSheetMatch.votes.filter((v) => v.status === 'attend').map((v) => ({ id: v.team_member_id, name: nameFor(v.team_member_id) }))
            : []
        }
        account={{
          bank: (latestAccount ?? accountDraft).bankName,
          no: (latestAccount ?? accountDraft).accountNo,
          holder: (latestAccount ?? accountDraft).accountHolder,
        }}
        onSubmit={async ({ total, targetIds, memo }) => {
          if (!createSheetMatch || !activeTeam) return;
          const account = latestAccount ?? accountDraft;
          if (!isAccountComplete(account)) {
            setActionError('입금 계좌(은행·계좌번호·예금주)를 먼저 입력해주세요');
            return;
          }
          const allAttendeeIds = createSheetMatch.votes.filter((v) => v.status === 'attend').map((v) => v.team_member_id);
          setActionError(null);
          try {
            await createSettlement({
              matchId: createSheetMatch.id,
              teamId: activeTeam.team.id,
              totalAmount: total,
              targets: allAttendeeIds.map((id) => ({ teamMemberId: id })),
              exemptIds: allAttendeeIds.filter((id) => !targetIds.includes(id)),
              memo: memo || undefined,
              account: { bankName: account.bankName, accountNo: account.accountNo, accountHolder: account.accountHolder },
              createdBy: activeTeam.membershipId,
            });
          } catch (e: any) {
            setActionError(e?.message ? `정산을 만들지 못했어요: ${e.message}` : '정산을 만들지 못했어요. 다시 시도해주세요');
          }
        }}
      />

      <AccountSetupPrompt
        visible={!!isAdmin && !!accountStepMatchId}
        draft={accountDraft}
        onChange={setAccountDraft}
        onNext={() => {
          setCreateSheetMatchId(accountStepMatchId);
          setAccountStepMatchId(null);
        }}
        onCancel={() => setAccountStepMatchId(null)}
      />
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20, paddingBottom: 110, gap: 14 },
  errorText: { color: colors.danger, textAlign: 'center', marginBottom: 8 },
});
