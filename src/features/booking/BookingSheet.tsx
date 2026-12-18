// src/features/booking/BookingSheet.tsx — 경기 구장 예약 기록 시트 (총무)
// 구장에 직접 예약한 뒤 구장명·대관비·예약번호를 남기면 대관비가 정산으로 이어진다 (bookingStore 참고).
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text, TextInput } from '../../components/nativeText';
import { colors, font, radius, size } from '../../theme';
import { SYNC_MESSAGE, useBookingStore, type Booking } from './bookingStore';
import { toUserMessage } from '../../lib/errorMessage';

const QUICK = [60000, 80000, 100000, 120000];

interface Props {
  visible: boolean;
  onClose: () => void;
  matchId: string;
  matchLabel: string;
  defaultVenue: string;
  booking?: Booking;
}

export function BookingSheet({ visible, onClose, matchId, matchLabel, defaultVenue, booking }: Props) {
  const save = useBookingStore((s) => s.save);
  const [venue, setVenue] = useState('');
  const [feeText, setFeeText] = useState('');
  const [ref, setRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setVenue(booking?.venue_name ?? defaultVenue);
    setFeeText(booking ? String(booking.fee) : '');
    setRef(booking?.booking_ref ?? '');
    setResult(null);
  }, [visible, booking?.updated_at]);

  const fee = Number(feeText.replace(/[^0-9]/g, '')) || 0;
  const valid = !!venue.trim() && fee > 0;

  const submit = async () => {
    if (!valid || saving) return; // 저장 중 연타 방지 (서버도 차액만 반영해 이중 반영은 없음)
    setSaving(true);
    setResult(null);
    try {
      const sync = await save({ matchId, venueName: venue, fee, bookingRef: ref });
      setResult({ ok: true, text: SYNC_MESSAGE[sync] });
    } catch (e) {
      setResult({ ok: false, text: toUserMessage(e, '저장하지 못했어요. 다시 시도해주세요') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>{booking ? '예약 기록 수정' : '구장 예약 기록'}</Text>
              <Text style={styles.sub} numberOfLines={1}>
                {matchLabel}
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Text style={styles.close}>닫기</Text>
            </Pressable>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>구장</Text>
            <TextInput
              style={styles.input}
              value={venue}
              onChangeText={setVenue}
              placeholder="예: 잠실 풋살파크 A구장"
              placeholderTextColor={colors.placeholder}
            />
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>대관비</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={feeText}
                onChangeText={setFeeText}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.placeholder}
              />
              <Text style={styles.unit}>원</Text>
            </View>
            <View style={styles.quickRow}>
              {QUICK.map((q) => (
                <Pressable key={q} onPress={() => setFeeText(String(q))} style={styles.quick}>
                  <Text style={styles.quickText}>{q / 10000}만</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.label}>예약번호 (선택)</Text>
            <TextInput
              style={styles.input}
              value={ref}
              onChangeText={setRef}
              placeholder="구장에서 받은 예약번호·메모"
              placeholderTextColor={colors.placeholder}
            />
          </View>

          <Text style={styles.note}>대관비는 이 경기 정산의 총 비용으로 자동으로 이어져요. 입금이 시작된 정산은 바꾸지 않아요.</Text>

          {!!result && (
            <Text style={[styles.result, { color: result.ok ? colors.green : colors.danger }]} accessibilityLiveRegion="polite">
              {result.text}
            </Text>
          )}

          <Pressable
            onPress={result?.ok ? onClose : submit}
            disabled={!valid || saving}
            style={({ pressed }) => [styles.cta, (!valid || saving) && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
          >
            {saving ? (
              <ActivityIndicator color={colors.bgRoot} />
            ) : (
              <Text style={styles.ctaText}>{result?.ok ? '확인' : '저장하고 정산에 반영'}</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.modal,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    borderWidth: 1,
    borderColor: colors.borderModal,
    padding: 20,
    paddingBottom: 34,
    gap: 16,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { color: colors.text, ...font.sheetTitle },
  sub: { color: colors.textMuted, fontSize: 12.5, fontWeight: '600' },
  close: { color: colors.textMuted, fontSize: 13.5, fontWeight: '700' },
  label: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  input: {
    height: size.control,
    borderRadius: radius.button,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderControl,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unit: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
  quickRow: { flexDirection: 'row', gap: 8 },
  quick: {
    flex: 1,
    minHeight: size.touch,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  quickText: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },
  note: { color: colors.textDim, fontSize: 12, lineHeight: 17 },
  result: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  cta: {
    height: size.controlLg,
    borderRadius: radius.button,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { color: colors.bgRoot, fontSize: 15, fontWeight: '800' },
});

/** 일정 탭 경기 카드 아래 한 줄: 예약 기록과 정산 연결 상태. 총무는 눌러서 기록/수정 */
export function BookingSummary({
  booking,
  settlementFee,
  hasSettlement,
  isAdmin,
  onPress,
}: {
  booking?: Booking;
  /** 연결된 정산에 들어 있는 대관비 (null = 연결 안 됨) */
  settlementFee: number | null;
  hasSettlement: boolean;
  isAdmin: boolean;
  onPress: () => void;
}) {
  if (!booking && !isAdmin) return null;
  const status = !booking
    ? { tone: colors.textMuted, text: '대관비를 적어 두면 경기 후 정산에 자동으로 들어가요' }
    : !hasSettlement
      ? { tone: colors.textMuted, text: '정산 전 · 정산 만들 때 총 비용으로 들어가요' }
      : settlementFee === booking.fee
        ? { tone: colors.green, text: '정산에 반영됨' }
        : settlementFee == null
          ? { tone: colors.gold, text: '예약 기록 전에 만든 정산이라 연결 안 됨' }
          : { tone: colors.gold, text: `입금이 시작돼 정산은 ${settlementFee.toLocaleString()}원 그대로` };
  return (
    <Pressable
      disabled={!isAdmin}
      onPress={onPress}
      accessibilityRole={isAdmin ? 'button' : undefined}
      style={({ pressed }) => [summary.row, pressed && { opacity: 0.85 }]}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={summary.title} numberOfLines={1}>
          {booking ? `${booking.venue_name} · 대관비 ${booking.fee.toLocaleString()}원` : '구장 예약 기록'}
        </Text>
        <Text style={[summary.status, { color: status.tone }]}>{status.text}</Text>
      </View>
      {isAdmin && <Text style={summary.action}>{booking ? '수정 ›' : '기록 ›'}</Text>}
    </Pressable>
  );
}

const summary = StyleSheet.create({
  row: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.tile,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { color: colors.textStrong, fontSize: 13.5, fontWeight: '700' },
  status: { fontSize: 12, fontWeight: '600' },
  action: { color: colors.green, fontSize: 13, fontWeight: '800' },
});
