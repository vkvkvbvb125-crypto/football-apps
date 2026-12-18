// src/features/settlement/screens/SettlementScreen.tsx — 리디자인 v3
// 20260727 마이그레이션의 settlements/settlement_shares 스키마 기반.
// store는 "진행 중인 정산 하나(current)"만 추적한다 — 한 번에 하나씩 정산하는
// 일반적인 사용 흐름에 맞춘 단순화이며, 여러 경기를 동시에 미정산 상태로 열어두면
// 가장 최근 것만 current로 보인다(나머지는 status='open'인 채로 DB엔 남아있음).
import { useEffect, useMemo, useState } from 'react';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { Alert, Modal, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { TabHeader } from '../../../components/TabHeader';
import { glass, colors, radius, font, alpha, size } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useSettlementStore } from '../stores/settlementStore';
import { useBookingStore } from '../../booking/bookingStore';
import { fetchTeamSettings } from '../../team/services/teamSettingsService';
import { notifyTeam } from '../../notifications/services/pushService';
import { BankPicker } from '../components/BankPicker';
import { SendMoneySheet } from '../components/SendMoneySheet';
import { CreateSettlementSheet } from '../components/CreateSettlementSheet';
import { PendingSettlementCard, SettlementEmpty } from '../components/PendingSettlementCard';

interface AccountDraft {
  bankName: string;
  accountNo: string;
  accountHolder: string;
}

const EMPTY_ACCOUNT: AccountDraft = { bankName: '', accountNo: '', accountHolder: '' };

function initialOf(name: string) {
  return Array.from(name.trim()).slice(-2).join('');
}

export function SettlementScreen({ navigation }: BottomTabScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const isAdmin = activeTeam?.role === 'admin';

  const matches = useAttendanceStore((s) => s.matches);
  const loadMatches = useAttendanceStore((s) => s.loadMatches);

  const pendingMatches = useSettlementStore((s) => s.pendingMatches);
  const current = useSettlementStore((s) => s.current);
  const openSettlements = useSettlementStore((s) => s.open);
  const selectSettlement = useSettlementStore((s) => s.select);
  const past = useSettlementStore((s) => s.past);
  const loaded = useSettlementStore((s) => s.loaded);
  const loading = useSettlementStore((s) => s.loading);
  const error = useSettlementStore((s) => s.error);
  const load = useSettlementStore((s) => s.load);
  const createSettlement = useSettlementStore((s) => s.create);
  const skipSettlement = useSettlementStore((s) => s.skip);
  const markPaid = useSettlementStore((s) => s.markPaid);
  const confirmPaid = useSettlementStore((s) => s.confirmPaid);
  const completeSettlement = useSettlementStore((s) => s.complete);
  const bookings = useBookingStore((s) => s.byMatch);

  const [defaultAccount, setDefaultAccount] = useState<AccountDraft | null>(null);
  const [accountDraft, setAccountDraft] = useState<AccountDraft>(EMPTY_ACCOUNT);
  const [copied, setCopied] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [createSheetMatchId, setCreateSheetMatchId] = useState<string | null>(null);
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [selectedShareIds, setSelectedShareIds] = useState<Record<string, boolean>>({});
  const [remindState, setRemindState] = useState<'idle' | 'sent' | 'failed'>('idle');
  // 계좌가 없을 때 정산 시트보다 먼저 띄우는 계좌 입력 단계 (M5)
  const [accountStepMatchId, setAccountStepMatchId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTeam) return;
    (async () => {
      await loadMatches();
      await load(activeTeam.team.id, activeTeam.membershipId);
      try {
        const settings = await fetchTeamSettings(activeTeam.team.id);
        if (settings?.bankName && settings.accountNo && settings.accountHolder) {
          setDefaultAccount({
            bankName: settings.bankName,
            accountNo: settings.accountNo,
            accountHolder: settings.accountHolder,
          });
        }
      } catch {
        // 팀 설정을 아직 안 만들었으면 그냥 무시 (계좌 직접 입력으로 폴백)
      }
    })();
  }, [activeTeam?.team.id]);

  // 팀 설정에 계좌가 없으면 가장 최근 정산(진행중이든 완료든)의 계좌를 대신 제안한다
  const latestAccount = useMemo<AccountDraft | null>(() => {
    if (defaultAccount) return defaultAccount;
    const latest = current ?? past[0];
    if (!latest?.bankName || !latest.accountNo || !latest.accountHolder) return null;
    return { bankName: latest.bankName, accountNo: latest.accountNo, accountHolder: latest.accountHolder };
  }, [defaultAccount, current, past]);

  const nameFor = (teamMemberId: string | null) => members.find((m) => m.id === teamMemberId)?.displayName ?? '멤버';
  const isAccountComplete = (a: AccountDraft) => !!a.bankName.trim() && !!a.accountNo.trim() && !!a.accountHolder.trim();

  const copyAccount = async (accountNo: string) => {
    await Clipboard.setStringAsync(accountNo);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const toggleSelectShare = (shareId: string) => setSelectedShareIds((prev) => ({ ...prev, [shareId]: !prev[shareId] }));

  // 실패를 화면에 보여준다 (전에는 await 없이 던져서 unhandled rejection 으로 사라짐)
  const run = async (fn: () => Promise<void>, fallback: string) => {
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(e instanceof Error && e.message ? e.message : fallback);
    }
  };

  const confirmSelected = async () => {
    const ids = Object.keys(selectedShareIds).filter((id) => selectedShareIds[id]);
    if (ids.length === 0) return;
    await run(async () => {
      await confirmPaid(ids);
      setSelectedShareIds({});
    }, '입금 확인에 실패했어요');
  };

  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    if (!activeTeam) return;
    setRefreshing(true);
    await Promise.all([loadMatches(), load(activeTeam.team.id, activeTeam.membershipId)]);
    setRefreshing(false);
  };

  const remindUnpaid = async () => {
    if (!current || !activeTeam) return;
    const unpaidUserIds = current.shares
      // "입금했어요"를 이미 누른 사람은 총무 확인만 남았으니 독촉하지 않는다
      .filter((s) => !s.paid && !s.markedPaid && s.teamMemberId)
      .map((s) => members.find((m) => m.id === s.teamMemberId)?.userId)
      .filter((id): id is string => !!id);
    if (unpaidUserIds.length === 0) return;
    try {
      await notifyTeam(activeTeam.team.id, `${activeTeam.team.name} 회비 독촉`, '아직 회비를 입금하지 않으셨어요', undefined, unpaidUserIds);
      setRemindState('sent');
    } catch {
      setRemindState('failed');
    }
    setTimeout(() => setRemindState('idle'), 2000);
  };

  const openCreateSheet = (matchId: string) => {
    setActionError(null);
    if (latestAccount || isAccountComplete(accountDraft)) setCreateSheetMatchId(matchId);
    else setAccountStepMatchId(matchId);
  };

  const handleSkip = (matchId: string) => {
    const message = '이 경기는 회비를 걷지 않고 종료할까요? 나중에 다시 정산 만들기로 되돌릴 수 없어요.';
    const doSkip = () => skipSettlement(matchId);
    if (Platform.OS === 'web') {
      if (window.confirm(message)) doSkip();
      return;
    }
    Alert.alert('정산 없이 종료', message, [
      { text: '취소', style: 'cancel' },
      { text: '종료하기', style: 'destructive', onPress: doSkip },
    ]);
  };

  const createSheetMatch = useMemo(
    () => (createSheetMatchId ? matches.find((m) => m.id === createSheetMatchId) ?? null : null),
    [createSheetMatchId, matches]
  );

  const hasAnySettlement = !!current || past.length > 0 || pendingMatches.length > 0;

  if (!activeTeam) {
    return (
      <ScreenGradient>
        <TabHeader title="정산" />
        <EmptyState
          title="팀에 가입하면 정산이 표시돼요"
          subtitle="먼저 팀을 만들거나 가입해보세요"
          actionLabel="팀 만들기 / 가입"
          onAction={() => navigation.navigate('Team')}
        />
      </ScreenGradient>
    );
  }

  const paidCount = current ? current.shares.filter((s) => s.paid).length : 0;
  const unpaidShares = current ? current.shares.filter((s) => !s.paid) : [];
  const markedShares = unpaidShares.filter((s) => s.markedPaid);
  const remindCount = unpaidShares.filter((s) => !s.markedPaid && s.teamMemberId).length;
  const collected = current ? current.shares.filter((s) => s.paid).reduce((t, s) => t + s.amount, 0) : 0;
  const myShare = current?.shares.find((s) => s.isMe);
  const visibleShares = current ? (isAdmin && onlyUnpaid ? unpaidShares : current.shares) : [];
  const selectedIds = unpaidShares.map((s) => s.id).filter((id) => selectedShareIds[id]);
  const paidRate = current?.shares.length ? Math.round(100 * paidCount / current.shares.length) : null;
  // 대상 0명 정산(create_settlement 가 허용)도 받을 돈이 없으니 완료할 수 있어야 한다 — 전에는 length > 0 조건 때문에 영원히 진행 중
  const allPaid = !!current && paidCount === current.shares.length;

  return (
    <ScreenGradient>
      <TabHeader title="정산" />

      {loading && !loaded ? (
        <LoadingState />
      ) : !!error && !hasAnySettlement ? (
        <EmptyState
          title="정산 정보를 불러오지 못했어요"
          subtitle="네트워크 상태를 확인한 뒤 다시 시도해주세요"
          actionLabel="다시 시도"
          onAction={() => load(activeTeam.team.id, activeTeam.membershipId)}
        />
      ) : !hasAnySettlement ? (
        <SettlementEmpty isAdmin={!!isAdmin} onSchedule={() => navigation.navigate('Attendance')} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.green} />}
        >
          {!!error && <Text style={styles.errorText}>{error}</Text>}
          {!!actionError && <Text style={styles.errorText}>{actionError}</Text>}

          {pendingMatches.map((m) => (
            <View key={m.matchId} style={{ gap: 10 }}>
              <PendingSettlementCard
                matchLabel={m.label}
                attendeeCount={m.attendCount}
                suggestedTotal={bookings[m.matchId]?.fee}
                daysSince={m.daysSince}
                isAdmin={!!isAdmin}
                onCreate={() => openCreateSheet(m.matchId)}
                onSkip={isAdmin ? () => handleSkip(m.matchId) : undefined}
              />
            </View>
          ))}

          {openSettlements.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.openTabs}>
              {openSettlements.map((o) => {
                const on = o.id === current?.id;
                const unpaid = o.shares.filter((r) => !r.paid).length;
                return (
                  <Pressable
                    key={o.id}
                    onPress={() => {
                      setSelectedShareIds({});
                      selectSettlement(o.id);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => [styles.filterChip, on && styles.filterChipOn, pressed && styles.pressed]}
                  >
                    <Text style={[styles.filterText, on && { color: colors.green }]} numberOfLines={1}>
                      {new Date(o.createdAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} 정산 · 미확인 {unpaid}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {current && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.cardTitle}>
                    {current.memo || '이번 정산'}
                  </Text>
                  <Text style={styles.cardSub}>
                    참석 {current.shares.length}명 · 1인당 {current.perPerson.toLocaleString()}원
                  </Text>
                  <BookingLinkLine fee={bookings[current.matchId]?.fee} linkedFee={current.bookingFee} />
                </View>
                <View style={[styles.statusChip, allPaid ? styles.statusDone : styles.statusOngoing]}>
                  <Text style={[styles.statusText, { color: allPaid ? colors.green : colors.gold }]}>
                    {allPaid ? '전원 입금 완료' : '정산 진행 중'}
                  </Text>
                </View>
              </View>

              {!isAdmin && myShare && (
                <View style={styles.myDue}>
                  <Text style={[styles.myDueLabel, { color: myShare.paid ? colors.green : myShare.markedPaid ? colors.blueText : colors.gold }]}>{myShare.paid ? '내 회비 · 입금 완료' : myShare.markedPaid ? '내 회비 · 확인 대기' : '내 회비 · 미납'}</Text>
                  <View style={styles.myDueRow}>
                    <Text style={[styles.myDueAmount, myShare.amount >= 100_000_000 && { fontSize: 28 }, myShare.paid && styles.myDuePaid]}>
                      {myShare.amount.toLocaleString()}
                    </Text>
                    <Text style={styles.myDueUnit}>원</Text>
                  </View>

                  {!myShare.paid && (
                    <Pressable onPress={() => setSendOpen(true)} style={({ pressed }) => [styles.sendBtn, pressed && styles.pressed]}>
                      <Ionicons name="arrow-forward" size={16} color={colors.bgRoot} />
                      <Text style={styles.sendText}>송금하기</Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => run(() => markPaid(myShare.id, !myShare.markedPaid), '입금 표시에 실패했어요')}
                    style={({ pressed }) => [styles.paidBtn, myShare.markedPaid && styles.paidBtnDone, pressed && styles.pressed]}
                  >
                    <Text style={[styles.paidText, myShare.markedPaid && { color: colors.green }]}>
                      {myShare.markedPaid ? '입금했어요 · 총무 확인 대기' : '입금했어요'}
                    </Text>
                  </Pressable>
                </View>
              )}

              <Pressable
                onPress={() => current.accountNo && copyAccount(current.accountNo)}
                style={({ pressed }) => [styles.accountBox, pressed && styles.pressed]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.accountLabel}>입금 계좌</Text>
                  <Text style={styles.accountText}>
                    {current.bankName} {current.accountNo}
                  </Text>
                  <Text style={styles.accountHolder}>예금주 {current.accountHolder}</Text>
                </View>
                <View style={[styles.copyBtn, copied && styles.copyBtnDone]}>
                  <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={14} color={copied ? colors.green : colors.bgRoot} />
                  <Text style={[styles.copyText, copied && { color: colors.green }]}>{copied ? '복사됨' : '복사'}</Text>
                </View>
              </Pressable>

              <View style={{ gap: 8 }}>
                <View style={styles.progressRow}>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>납부율</Text>
                    <Text style={styles.progressCount}>{paidRate === null ? '—' : paidRate + '%'}</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>입금 완료</Text>
                    <Text style={styles.metricValue}>{paidCount}/{current.shares.length}명</Text>
                  </View>
                  {isAdmin && (
                    <>
                      <View style={styles.metric}>
                        <Text style={styles.metricLabel}>미납</Text>
                        <Text style={[styles.metricValue, { color: colors.gold }]}>{unpaidShares.length - markedShares.length}명</Text>
                      </View>
                      <View style={styles.metric}>
                        <Text style={styles.metricLabel}>확인 대기</Text>
                        <Text style={[styles.metricValue, { color: colors.blueText }]}>{markedShares.length}명</Text>
                      </View>
                    </>
                  )}
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${paidRate ?? 0}%` }]} />
                </View>
                <View style={styles.progressAmountRow}>
                  <Text style={styles.metricLabel}>입금액</Text>
                  <Text style={styles.progressAmount}>{collected.toLocaleString()}원</Text>
                  <Text style={styles.progressTotal}>/ {current.totalAmount.toLocaleString()}원</Text>
                </View>
              </View>

              {isAdmin && (
                <View style={styles.filterRow}>
                  <Pressable
                    onPress={() => setOnlyUnpaid((v) => !v)}
                    style={({ pressed }) => [styles.filterChip, onlyUnpaid && styles.filterChipOn, pressed && styles.pressed]}
                  >
                    <Text style={[styles.filterText, onlyUnpaid && { color: colors.green }]}>미확인만 {unpaidShares.length}</Text>
                  </Pressable>
                  {markedShares.length > 0 && selectedIds.length === 0 && (
                    <Pressable
                      onPress={() => setSelectedShareIds(Object.fromEntries(markedShares.map((s) => [s.id, true])))}
                      style={({ pressed }) => [styles.filterChip, pressed && styles.pressed]}
                    >
                      <Text style={[styles.filterText, { color: colors.gold }]}>입금 표시 {markedShares.length}명 선택</Text>
                    </Pressable>
                  )}
                  {selectedIds.length > 0 && (
                    <Pressable onPress={confirmSelected} style={({ pressed }) => [styles.bulkBtn, pressed && styles.pressed]}>
                      <Text style={styles.bulkText}>{selectedIds.length}명 입금 확인</Text>
                    </Pressable>
                  )}
                </View>
              )}

              <View style={styles.payments}>
                <View style={styles.tableHeader}>
                  <Text style={styles.metricLabel}>이름 · 입금 상태</Text>
                  <Text style={styles.metricLabel}>회비</Text>
                </View>
                {visibleShares.map((s) => {
                  const canToggle = isAdmin ? !s.paid : s.isMe;
                  const isSelected = !!selectedShareIds[s.id];
                  const handlePress = () => {
                    if (!canToggle) return;
                    // 총무는 자기 몫도 다른 사람처럼 선택→입금 확인. 전에는 본인 행이 markPaid 로만 가서
                    // 총무가 정산 대상이면 끝까지 확인이 안 돼 '정산 완료'가 영영 안 떴다.
                    if (isAdmin) toggleSelectShare(s.id);
                    else run(() => markPaid(s.id, !s.markedPaid), '입금 표시에 실패했어요');
                  };
                  const label = s.guestName ?? nameFor(s.teamMemberId);
                  return (
                    <Pressable
                      key={s.id}
                      disabled={!canToggle}
                      onPress={handlePress}
                      style={({ pressed }) => [styles.paymentRow, pressed && canToggle && styles.pressed]}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initialOf(label)}</Text>
                      </View>
                      <View style={styles.paymentInfo}>
                        <Text style={styles.paymentName}>{label}{s.isMe ? ' (나)' : ''}</Text>
                        <Text style={[styles.markedTag, { color: s.paid ? colors.green : s.markedPaid ? colors.blueText : colors.gold }]}>
                          {s.paid ? '입금 완료' : s.markedPaid ? '확인 대기' : '미납'}
                        </Text>
                      </View>
                      <Text style={[styles.paymentAmount, { color: s.paid ? colors.green : colors.text }]}>
                        {s.amount.toLocaleString()}원
                      </Text>
                      <View style={[styles.check, s.paid ? styles.checkOn : isSelected ? styles.checkSelected : null]}>
                        {s.paid && <Ionicons name="checkmark" size={14} color={colors.bgRoot} />}
                        {!s.paid && isSelected && <Ionicons name="checkmark" size={14} color={colors.green} />}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {isAdmin &&
                (allPaid ? (
                  <Pressable
                    onPress={() => run(() => completeSettlement(current.id), '정산 완료 처리에 실패했어요')}
                    style={({ pressed }) => [styles.completeBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="checkmark-circle" size={16} color={colors.bgRoot} />
                    <Text style={styles.completeText}>정산 완료 처리</Text>
                  </Pressable>
                ) : (
                  remindCount > 0 && (
                    <Pressable onPress={remindUnpaid} style={({ pressed }) => [styles.remindBtn, remindState === 'sent' && styles.remindBtnDone, pressed && styles.pressed]}>
                      <Text style={[styles.remindText, remindState === 'sent' && { color: colors.green }, remindState === 'failed' && { color: colors.danger }]}>
                        {remindState === 'sent'
                          ? '독촉 알림을 보냈어요'
                          : remindState === 'failed'
                            ? '알림 전송 실패 · 다시 시도'
                            : `미입금 ${remindCount}명에게 알림`}
                      </Text>
                    </Pressable>
                  )
                ))}
            </View>
          )}

          {past.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={styles.pastTitle}>지난 정산</Text>
              {past.map((s) => (
                <View key={s.id} style={styles.pastCard}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.pastLabel}>
                      {s.memo || '정산'}
                    </Text>
                    <Text style={styles.pastSub}>
                      참석 {s.shares.length}명 · 1인당 {s.perPerson.toLocaleString()}원
                    </Text>
                  </View>
                  <Text style={styles.pastAmount}>{s.totalAmount.toLocaleString()}원</Text>
                </View>
              ))}
            </View>
          )}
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
        suggestedTotal={createSheetMatch ? bookings[createSheetMatch.id]?.fee : undefined}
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

      {/* 팀 설정에 계좌를 아직 안 넣었을 때만 — 정산 시트를 열기 전에 계좌부터 입력한다.
          Modal이라 네이티브에서도 다른 시트에 가려지지 않는다 (M5) */}
      <Modal
        visible={isAdmin && !!accountStepMatchId}
        transparent
        animationType="slide"
        onRequestClose={() => setAccountStepMatchId(null)}
      >
        <View style={styles.accountModalOverlay}>
          <View style={styles.accountModal}>
            <Text style={styles.accountModalTitle}>입금 계좌를 먼저 등록해주세요</Text>
            <Text style={styles.accountModalSub}>팀 탭 → 팀 설정에서 한 번만 등록하면 다음부턴 자동으로 채워져요</Text>
            <BankPicker value={accountDraft.bankName} onChange={(name) => setAccountDraft((p) => ({ ...p, bankName: name }))} />
            <TextInput
              style={styles.input}
              placeholder="계좌번호"
              placeholderTextColor={colors.placeholder}
              keyboardType="number-pad"
              value={accountDraft.accountNo}
              onChangeText={(t) => setAccountDraft((p) => ({ ...p, accountNo: t }))}
            />
            <TextInput
              style={styles.input}
              placeholder="예금주"
              placeholderTextColor={colors.placeholder}
              value={accountDraft.accountHolder}
              onChangeText={(t) => setAccountDraft((p) => ({ ...p, accountHolder: t }))}
            />
            {!isAccountComplete(accountDraft) && (
              <Text style={styles.accountModalSub}>은행, 계좌번호, 예금주를 모두 입력해야 다음으로 넘어가요</Text>
            )}
            <Pressable
              disabled={!isAccountComplete(accountDraft)}
              onPress={() => {
                setCreateSheetMatchId(accountStepMatchId);
                setAccountStepMatchId(null);
              }}
              style={({ pressed }) => [styles.accountModalNext, !isAccountComplete(accountDraft) && { opacity: 0.4 }, pressed && styles.pressed]}
            >
              <Text style={styles.accountModalNextText}>다음 · 정산 만들기</Text>
            </Pressable>
            <Pressable onPress={() => setAccountStepMatchId(null)} style={styles.accountModalClose}>
              <Text style={styles.accountModalCloseText}>취소</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScreenGradient>
  );
}

/** 진행 중 정산이 예약 기록 대관비와 연결됐는지 한 줄로 */
function BookingLinkLine({ fee, linkedFee }: { fee?: number; linkedFee: number | null }) {
  if (fee == null && linkedFee == null) return null;
  const synced = fee != null && linkedFee === fee;
  const text = synced
    ? `대관비 ${fee.toLocaleString()}원 · 예약 기록과 연결됨`
    : linkedFee == null
      ? `예약 기록 대관비 ${fee!.toLocaleString()}원 · 이 정산과는 연결 안 됨`
      : `예약 기록 대관비가 ${fee?.toLocaleString() ?? '-'}원으로 바뀜 · 입금이 시작돼 정산은 ${linkedFee.toLocaleString()}원 그대로`;
  return (
    <View style={styles.linkRow}>
      <Ionicons name={synced ? 'link' : 'alert-circle-outline'} size={14} color={synced ? colors.green : colors.gold} />
      <Text style={[styles.linkText, { color: synced ? colors.green : colors.gold }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  openTabs: { gap: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  linkText: { flexShrink: 1, fontSize: 12, fontWeight: '700' },
  markedTag: { color: colors.gold, fontSize: 12, fontWeight: '700' },
  list: { paddingHorizontal: 20, paddingBottom: size.tabBarClearance, gap: 14 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  errorText: { color: colors.danger, textAlign: 'center', marginBottom: 8 },

  card: {
    overflow: 'hidden',
    ...glass,
    borderTopColor: colors.greenDeep,
    borderRadius: radius.hero,
    padding: 18,
    gap: 14,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  cardSub: { color: colors.textBody, fontSize: 12, fontWeight: '600' },
  statusChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  statusDone: { backgroundColor: colors.greenSoft },
  statusOngoing: { backgroundColor: alpha(colors.gold, 0.14) },
  statusText: { fontSize: 14, fontWeight: '800' },

  myDue: { gap: 10 },
  myDueLabel: { color: colors.textStrong, fontSize: 15, fontWeight: '700' },
  myDueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  myDueAmount: {
    color: colors.text,
    flexShrink: 1,
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1.4,
    lineHeight: 42,
    fontVariant: ['tabular-nums'],
  },
  myDuePaid: { color: colors.green },
  myDueUnit: { color: colors.textMuted, fontSize: 15, fontWeight: '700', paddingBottom: 4 },

  sendBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.green,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  sendText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },

  paidBtn: {
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillMuted,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  paidBtnDone: { backgroundColor: alpha(colors.green, 0.12), borderColor: colors.greenDeep },
  paidText: { color: colors.textStrong, fontSize: 13.5, fontWeight: '800' },

  accountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 13,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
  },
  accountLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  accountText: { color: colors.textStrong, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  accountHolder: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: size.touch,
    paddingHorizontal: 13,
    borderRadius: 11,
    backgroundColor: colors.green,
  },
  copyBtnDone: { backgroundColor: colors.greenSurface, borderWidth: 1, borderColor: colors.greenDeep },
  copyText: { color: colors.bgRoot, fontSize: 12.5, fontWeight: '800' },

  progressRow: { flexWrap: 'wrap', gap: 6, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  progressAmountRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  progressAmount: {
    color: colors.text,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  progressTotal: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  tableHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingRight: 32 },
  metric: { flexBasis: '45%', flexGrow: 1, gap: 4, backgroundColor: colors.fillSubtle, padding: 12, borderRadius: 14 },
  metricLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  metricValue: { color: colors.textStrong, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  progressCount: { color: colors.green, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.divider, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.green },

  filterRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterChip: {
    minHeight: size.touch,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  filterChipOn: { backgroundColor: colors.greenTint, borderColor: colors.greenDeep },
  filterText: { color: colors.textBody, fontSize: 12, fontWeight: '800' },
  bulkBtn: { marginLeft: 'auto', minHeight: size.touch, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 999, backgroundColor: colors.green },
  bulkText: { color: colors.bgRoot, fontSize: 12, fontWeight: '800' },

  payments: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 2 },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.textSage, fontSize: 12, fontWeight: '800' },
  paymentInfo: { flex: 1, gap: 4 },
  paymentName: { color: colors.textStrong, fontSize: 13, fontWeight: '600' },
  paymentAmount: { maxWidth: '46%', textAlign: 'right', color: colors.textStrong, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.borderControlStrong,
  },
  checkOn: { backgroundColor: colors.green, borderColor: colors.green },
  checkSelected: { backgroundColor: alpha(colors.green, 0.3), borderColor: 'transparent' },

  completeBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.green,
  },
  completeText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },

  remindBtn: {
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  remindBtnDone: { backgroundColor: colors.greenTint, borderColor: colors.greenDeep },
  remindText: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },

  pastTitle: { color: colors.textMuted, fontSize: 12.5, fontWeight: '800', marginTop: 4 },
  pastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    ...glass,
    borderRadius: radius.tile,
    padding: 14,
  },
  pastLabel: { color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  pastSub: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  pastAmount: { color: colors.text, fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },

  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 14,
    backgroundColor: colors.inputBg,
  },

  accountModalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  accountModal: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 10,
  },
  accountModalTitle: { color: colors.text, ...font.sheetTitle },
  accountModalSub: { color: colors.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  accountModalNext: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.green,
    marginTop: 4,
  },
  accountModalNextText: { color: colors.bgRoot, fontSize: 14, fontWeight: '800' },
  accountModalClose: { marginTop: 8, alignItems: 'center' },
  accountModalCloseText: { color: colors.green, fontSize: 12.5, fontWeight: '700' },
});
