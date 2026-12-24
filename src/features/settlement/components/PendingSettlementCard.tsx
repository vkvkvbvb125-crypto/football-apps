// src/features/settlement/components/PendingSettlementCard.tsx
// "아직 정산 등록 안 한 경기" 카드 — 정산 탭 최상단에 뜬다.
// 총무: 정산 만들기 CTA / 멤버: 총무 대기 안내
import { EmptyState } from '../../../components/EmptyState';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { glass, colors, alpha, iconTones } from '../../../theme';

interface Props {
  matchLabel: string; // "7월 26일 (일) · 풋살장 A구장"
  attendeeCount: number;
  /** 경기 종료 후 지난 일수 — 3일 넘으면 경고 톤 */
  daysSince: number;
  isAdmin: boolean;
  suggestedTotal?: number;
  onCreate: () => void;
  /** 정산 없이 종료 처리 — settlements.status='skipped' 행을 만들어 목록에서 뺀다 */
  onSkip?: () => void;
}

export function PendingSettlementCard({
  matchLabel,
  attendeeCount,
  daysSince,
  isAdmin,
  suggestedTotal,
  onCreate,
  onSkip,
}: Props) {
  const overdue = daysSince >= 3;

  return (
    <View style={[styles.card, overdue && styles.cardOverdue]}>
      <View style={styles.head}>
        <View style={[styles.badge, overdue ? styles.badgeOverdue : styles.badgeNormal]}>
          <Text style={[styles.badgeText, overdue && { color: colors.yellow }]}>
            {overdue ? `${daysSince}일 지남` : '정산 미등록'}
          </Text>
        </View>
        <Text style={styles.headSub}>경기 종료</Text>
      </View>

      <View style={{ gap: 5 }}>
        <Text style={styles.title}>{matchLabel}</Text>
        <Text style={styles.sub}>
          <Text style={styles.countLine}>참석 <Text style={styles.bigNum}>{attendeeCount}</Text>명</Text>
          {suggestedTotal != null ? ` · 대관비 ${suggestedTotal.toLocaleString()}원 (예약 기록)` : ''}
        </Text>
      </View>

      {isAdmin ? (
        <>
          <View style={styles.hintBox}>
            <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
            <Text style={styles.hintText}>
              {suggestedTotal != null
                ? '예약 기록의 대관비가 총 비용에 미리 들어가요 · 참석자 수로 1인당 금액 자동 계산'
                : '총 비용만 입력하면 참석자 수로 1인당 금액을 자동 계산해요'}
            </Text>
          </View>
          <View style={styles.ctaRow}>
            {!!onSkip && (
              <Pressable onPress={onSkip} style={styles.ghost}>
                <Text style={styles.ghostText}>정산 없이 종료</Text>
              </Pressable>
            )}
            <Pressable onPress={onCreate} style={styles.cta}>
              <Ionicons name="calculator-outline" size={16} color={colors.onGreen} />
              <Text style={styles.ctaText}>정산 만들기</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View style={styles.waitBox}>
          <Text style={styles.waitText}>총무가 정산을 등록하면 여기와 홈에 내 금액이 보여요</Text>
        </View>
      )}
    </View>
  );
}

/** 정산 이력이 아예 없는 팀의 빈 상태 */
const FLOW = [
  { icon: 'football-outline', kind: 'match', title: '경기 종료', sub: '참석 투표 인원이 정산 대상이 돼요' },
  { icon: 'calculator-outline', kind: 'money', title: '정산 만들기', sub: '대관비를 넣으면 1인당 금액이 계산돼요' },
  { icon: 'checkmark-done-outline', kind: 'check', title: '입금 확인', sub: '입금한 사람·미납자가 색으로 나뉘어요' },
] as const;

export function SettlementEmpty({ isAdmin, onSchedule }: { isAdmin: boolean; onSchedule: () => void }) {
  return (
    <View style={emptyStyles.wrap}>
      <View style={styles.card}>
        <EmptyState
          title="아직 정산할 경기가 없어요"
          subtitle={isAdmin ? '경기가 끝나면 회비를 정산할 수 있어요' : '총무가 정산을 등록하면 내 회비가 표시돼요'}
          actionLabel="일정 보기"
          onAction={onSchedule}
        />
      </View>
      <View style={[styles.card, { gap: 0, paddingVertical: 6 }]}>
        {FLOW.map((f, i) => (
          <View key={f.title} style={[emptyStyles.step, i > 0 && emptyStyles.stepLine]}>
            <View style={[emptyStyles.stepIcon, { backgroundColor: iconTones[f.kind].bg, borderWidth: 1, borderColor: iconTones[f.kind].line }]}>
              <Ionicons name={f.icon} size={18} color={iconTones[f.kind].fg} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={emptyStyles.stepTitle}>{i + 1}. {f.title}</Text>
              <Text style={emptyStyles.stepSub}>{f.sub}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const emptyStyles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 8, gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  stepLine: { borderTopWidth: 1, borderTopColor: colors.borderSoft },
  stepIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { color: colors.textStrong, fontSize: 14, fontWeight: '700' },
  stepSub: { color: colors.textMuted, fontSize: 12.5, fontWeight: '500' },
});

const styles = StyleSheet.create({
  card: {
    ...glass,
    padding: 18,
    gap: 14,
  },
  cardOverdue: { borderColor: alpha(colors.gold, 0.35), backgroundColor: alpha(colors.gold, 0.05) },

  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  badgeNormal: { backgroundColor: colors.fillMuted },
  badgeOverdue: { backgroundColor: colors.goldSoft },
  badgeText: { color: colors.textMuted, fontSize: 11, fontWeight: '800' },
  headSub: { color: colors.textDim, fontSize: 12, fontWeight: '600' },

  title: { color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.5 },
  countLine: { fontSize: 17, fontWeight: '800' },
  bigNum: { fontSize: 46, fontWeight: '800', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  sub: { color: colors.textMuted, fontSize: 12.5, fontWeight: '600' },

  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  hintText: { flex: 1, color: colors.textMuted, fontSize: 12, fontWeight: '600', lineHeight: 17 },

  ctaRow: { flexDirection: 'row', gap: 8 },
  ghost: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  ghostText: { color: colors.textMuted, fontSize: 13, fontWeight: '800' },
  cta: {
    flex: 1.4,
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.greenFill,
  },
  ctaText: { color: colors.onGreen, fontSize: 16, fontWeight: '800' },

  waitBox: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  waitText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
});
