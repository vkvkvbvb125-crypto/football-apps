// src/features/settlement/components/CurrentSettlementCard.tsx — 진행 중인 정산 카드
// 내 몫(멤버) · 입금 계좌 복사 · 모금 진행률 · 총무 필터/일괄 확인 · 멤버별 입금 목록 · 완료/독촉
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../../components/nativeText';
import { colors, radius } from '../../../theme';
import { initialOf } from '../../../lib/format';
import { notifyTeam } from '../../notifications/services/pushService';
import type { TeamMemberWithProfile } from '../../team/services/teamService';
import type { Settlement } from '../stores/settlementStore';

interface Props {
  current: Settlement;
  isAdmin: boolean;
  members: TeamMemberWithProfile[];
  teamId: string;
  teamName: string;
  copied: boolean;
  onCopyAccount: (accountNo: string) => void;
  onOpenSend: () => void;
  onMarkPaid: (shareId: string, on: boolean) => void;
  onConfirmPaid: (shareIds: string[]) => Promise<void>;
  onComplete: (settlementId: string) => void;
}

export function CurrentSettlementCard({
  current,
  isAdmin,
  members,
  teamId,
  teamName,
  copied,
  onCopyAccount,
  onOpenSend,
  onMarkPaid,
  onConfirmPaid,
  onComplete,
}: Props) {
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [selectedShareIds, setSelectedShareIds] = useState<Record<string, boolean>>({});
  const [remindState, setRemindState] = useState<'idle' | 'sent' | 'failed'>('idle');

  const nameFor = (teamMemberId: string | null) => members.find((m) => m.id === teamMemberId)?.displayName ?? '멤버';
  const toggleSelectShare = (shareId: string) => setSelectedShareIds((prev) => ({ ...prev, [shareId]: !prev[shareId] }));

  const confirmSelected = async () => {
    const ids = Object.keys(selectedShareIds).filter((id) => selectedShareIds[id]);
    if (ids.length === 0) return;
    setSelectedShareIds({});
    await onConfirmPaid(ids);
  };

  const remindUnpaid = async () => {
    const unpaidUserIds = current.shares
      .filter((s) => !s.paid && s.teamMemberId)
      .map((s) => members.find((m) => m.id === s.teamMemberId)?.userId)
      .filter((id): id is string => !!id);
    if (unpaidUserIds.length === 0) return;
    try {
      await notifyTeam(teamId, `${teamName} 회비 독촉`, '아직 회비를 입금하지 않으셨어요', undefined, unpaidUserIds);
      setRemindState('sent');
    } catch {
      setRemindState('failed');
    }
    setTimeout(() => setRemindState('idle'), 2000);
  };

  const paidCount = current.shares.filter((s) => s.paid).length;
  const unpaidShares = current.shares.filter((s) => !s.paid);
  const collected = current.shares.filter((s) => s.paid).reduce((t, s) => t + s.amount, 0);
  const myShare = current.shares.find((s) => s.isMe);
  const visibleShares = isAdmin && onlyUnpaid ? unpaidShares : current.shares;
  const selectedIds = unpaidShares.map((s) => s.id).filter((id) => selectedShareIds[id]);
  const allPaid = current.shares.length > 0 && paidCount === current.shares.length;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {current.memo || '이번 정산'}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1}>
            참석 {current.shares.length}명 · 1인당 {current.perPerson.toLocaleString()}원
          </Text>
        </View>
        <View style={[styles.statusChip, allPaid ? styles.statusDone : styles.statusOngoing]}>
          <Text style={[styles.statusText, { color: allPaid ? colors.green : colors.gold }]}>
            {allPaid ? '완료 대기' : '진행중'}
          </Text>
        </View>
      </View>

      {!isAdmin && myShare && (
        <View style={styles.myDue}>
          <Text style={styles.myDueLabel}>{myShare.paid ? '입금 완료' : '내가 낼 금액'}</Text>
          <View style={styles.myDueRow}>
            <Text style={[styles.myDueAmount, myShare.paid && styles.myDuePaid]}>
              {myShare.amount.toLocaleString()}
            </Text>
            <Text style={styles.myDueUnit}>원</Text>
          </View>

          {!myShare.paid && (
            <Pressable onPress={onOpenSend} style={({ pressed }) => [styles.sendBtn, pressed && styles.pressed]}>
              <Ionicons name="arrow-forward" size={16} color={colors.bgRoot} />
              <Text style={styles.sendText}>송금하기</Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => onMarkPaid(myShare.id, !myShare.markedPaid)}
            style={({ pressed }) => [styles.paidBtn, myShare.markedPaid && styles.paidBtnDone, pressed && styles.pressed]}
          >
            <Text style={[styles.paidText, myShare.markedPaid && { color: colors.green }]}>
              {myShare.markedPaid ? '입금했어요 · 총무 확인 대기' : '입금했어요'}
            </Text>
          </Pressable>
        </View>
      )}

      <Pressable
        onPress={() => current.accountNo && onCopyAccount(current.accountNo)}
        style={({ pressed }) => [styles.accountBox, pressed && styles.pressed]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.accountLabel}>입금 계좌</Text>
          <Text style={styles.accountText} numberOfLines={2}>
            {current.bankName} {current.accountNo}
          </Text>
          <Text style={styles.accountHolder} numberOfLines={1}>예금주 {current.accountHolder}</Text>
        </View>
        <View style={[styles.copyBtn, copied && styles.copyBtnDone]}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={13} color={copied ? colors.green : colors.bgRoot} />
          <Text style={[styles.copyText, copied && { color: colors.green }]}>{copied ? '복사됨' : '복사'}</Text>
        </View>
      </Pressable>

      <View style={{ gap: 8 }}>
        <View style={styles.progressRow}>
          <View style={styles.progressAmountRow}>
            <Text style={styles.progressAmount}>{collected.toLocaleString()}</Text>
            <Text style={styles.progressTotal}>/ {current.totalAmount.toLocaleString()}원</Text>
          </View>
          <Text style={styles.progressCount}>
            {paidCount}/{current.shares.length}명 입금
          </Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${current.shares.length ? Math.round((paidCount / current.shares.length) * 100) : 0}%` }]} />
        </View>
      </View>

      {isAdmin && (
        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setOnlyUnpaid((v) => !v)}
            style={({ pressed }) => [styles.filterChip, onlyUnpaid && styles.filterChipOn, pressed && styles.pressed]}
          >
            <Text style={[styles.filterText, onlyUnpaid && { color: colors.green }]}>미입금만 {unpaidShares.length}</Text>
          </Pressable>
          {selectedIds.length > 0 && (
            <Pressable onPress={confirmSelected} style={({ pressed }) => [styles.bulkBtn, pressed && styles.pressed]}>
              <Text style={styles.bulkText}>{selectedIds.length}명 입금 확인</Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.payments}>
        {visibleShares.map((s) => {
          const canToggle = isAdmin || s.isMe;
          const isSelected = !!selectedShareIds[s.id];
          const handlePress = () => {
            if (!canToggle) return;
            if (s.isMe) onMarkPaid(s.id, !s.markedPaid);
            else if (isAdmin && !s.paid) toggleSelectShare(s.id);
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
              <Text style={styles.paymentName} numberOfLines={1}>
                {label}
                {s.isMe ? ' (나)' : ''}
              </Text>
              <Text style={styles.paymentAmount}>{s.amount.toLocaleString()}원</Text>
              <View style={[styles.check, s.paid ? styles.checkOn : isSelected ? styles.checkSelected : null]}>
                {s.paid && <Ionicons name="checkmark" size={13} color={colors.bgRoot} />}
                {!s.paid && isSelected && <Ionicons name="checkmark" size={13} color={colors.green} />}
              </View>
            </Pressable>
          );
        })}
      </View>

      {isAdmin &&
        (allPaid ? (
          <Pressable
            onPress={() => onComplete(current.id)}
            style={({ pressed }) => [styles.completeBtn, pressed && styles.pressed]}
          >
            <Ionicons name="checkmark-circle" size={17} color={colors.bgRoot} />
            <Text style={styles.completeText}>정산 완료 처리</Text>
          </Pressable>
        ) : (
          unpaidShares.length > 0 && (
            <Pressable onPress={remindUnpaid} style={({ pressed }) => [styles.remindBtn, remindState === 'sent' && styles.remindBtnDone, pressed && styles.pressed]}>
              <Text style={[styles.remindText, remindState === 'sent' && { color: colors.green }, remindState === 'failed' && { color: colors.danger }]}>
                {remindState === 'sent'
                  ? '독촉 알림을 보냈어요'
                  : remindState === 'failed'
                    ? '알림 전송 실패 · 다시 시도'
                    : `미입금 ${unpaidShares.length}명에게 알림`}
              </Text>
            </Pressable>
          )
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.hero,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 14,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  cardSub: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  statusChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  statusDone: { backgroundColor: 'rgba(74,222,128,0.14)' },
  statusOngoing: { backgroundColor: 'rgba(210,163,76,0.14)' },
  statusText: { fontSize: 11, fontWeight: '800' },

  myDue: { gap: 10 },
  myDueLabel: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  myDueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  myDueAmount: {
    color: colors.text,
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
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: '#26332D',
  },
  paidBtnDone: { backgroundColor: 'rgba(74,222,128,0.12)', borderColor: '#2F4A3A' },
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
  accountLabel: { color: colors.textDim, fontSize: 10.5, fontWeight: '700' },
  accountText: { color: colors.textStrong, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  accountHolder: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 11,
    backgroundColor: colors.green,
  },
  copyBtnDone: { backgroundColor: '#1B2A22', borderWidth: 1, borderColor: colors.greenDeep },
  copyText: { color: colors.bgRoot, fontSize: 12.5, fontWeight: '800' },

  progressRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  progressAmountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  progressAmount: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  progressTotal: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  progressCount: { color: colors.green, fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.divider, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.green },

  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: '#26332D',
  },
  filterChipOn: { backgroundColor: 'rgba(74,222,128,0.10)', borderColor: '#2F4A3A' },
  filterText: { color: colors.textMuted, fontSize: 11.5, fontWeight: '800' },
  bulkBtn: { marginLeft: 'auto', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.green },
  bulkText: { color: colors.bgRoot, fontSize: 11.5, fontWeight: '800' },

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
  avatarText: { color: '#8FA69C', fontSize: 10, fontWeight: '800' },
  paymentName: { flex: 1, color: colors.textStrong, fontSize: 13, fontWeight: '600' },
  paymentAmount: { color: colors.textDim, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#2C3833',
  },
  checkOn: { backgroundColor: colors.green, borderColor: colors.green },
  checkSelected: { backgroundColor: 'rgba(74,222,128,0.3)', borderColor: 'transparent' },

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
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: '#26332D',
  },
  remindBtnDone: { backgroundColor: 'rgba(74,222,128,0.10)', borderColor: '#2F4A3A' },
  remindText: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },
});
