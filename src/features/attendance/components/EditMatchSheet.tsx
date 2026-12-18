// src/features/attendance/components/EditMatchSheet.tsx — 경기 수정 시트
// 입력 상태는 시트가 갖는다. 열 때마다 화면이 key를 바꿔 새로 마운트해 match 값으로 초기화한다.
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/nativeText';
import { colors } from '../../../theme';
import { TimeWheelPicker } from './TimeWheelPicker';
import { DeadlinePicker } from './DeadlinePicker';
import { PlaceSearchModal } from './PlaceSearchModal';
import { deadlineIsoToLocalText, localTextToDeadlineIso } from '../utils/deadline';
import type { PlaceResult } from '../services/placeService';
import type { MatchWithVotes, UpdateMatchInput } from '../services/attendanceService';

interface SelectedPlace {
  name: string;
  category: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

interface Props {
  visible: boolean;
  match: MatchWithVotes | null;
  onClose: () => void;
  onSubmit: (matchId: string, input: UpdateMatchInput) => void;
}

export function EditMatchSheet({ visible, match, onClose, onSubmit }: Props) {
  const matchDay = match ? new Date(match.match_date) : new Date();
  const [timeText, setTimeText] = useState(
    match ? `${String(matchDay.getHours()).padStart(2, '0')}:${String(matchDay.getMinutes()).padStart(2, '0')}` : '19:00'
  );
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(
    match?.location
      ? {
          name: match.location,
          category: match.place_category,
          address: match.address,
          latitude: match.latitude,
          longitude: match.longitude,
        }
      : null
  );
  const [quarterMinutesText, setQuarterMinutesText] = useState(match ? String(match.quarter_minutes) : '10');
  const [deadlineText, setDeadlineText] = useState(deadlineIsoToLocalText(match?.vote_deadline));

  const handleSubmit = () => {
    if (!match || !timeText.trim()) return;
    const matchDate = new Date(matchDay);
    const [hours, minutes] = timeText.trim().split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return;
    matchDate.setHours(hours, minutes, 0, 0);

    onSubmit(match.id, {
      matchDate: matchDate.toISOString(),
      location: selectedPlace?.name ?? '',
      address: selectedPlace?.address ?? null,
      latitude: selectedPlace?.latitude ?? null,
      longitude: selectedPlace?.longitude ?? null,
      placeCategory: selectedPlace?.category ?? null,
      voteDeadline: localTextToDeadlineIso(deadlineText),
      quarterMinutes: Number(quarterMinutesText) || 10,
    });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.modalCard}>
          <View style={styles.modalHandle} />
          <ScrollView
            contentContainerStyle={styles.modalBody}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.modalTitle}>
              {matchDay.getMonth() + 1}월 {matchDay.getDate()}일 경기 수정
            </Text>

            <Text style={styles.fieldLabel}>경기 시간</Text>
            <TimeWheelPicker value={timeText} onChange={setTimeText} />

            <Text style={styles.fieldLabel}>장소</Text>
            <PlaceSearchModal
              value={selectedPlace}
              onSelect={(place: PlaceResult) =>
                setSelectedPlace({
                  name: place.name,
                  category: place.category,
                  address: place.address,
                  latitude: place.latitude,
                  longitude: place.longitude,
                })
              }
            />

            <Text style={styles.fieldLabel}>쿼터 시간(분)</Text>
            <TextInput
              style={styles.input}
              placeholder="10"
              placeholderTextColor={colors.placeholder}
              value={quarterMinutesText}
              onChangeText={setQuarterMinutesText}
              keyboardType="number-pad"
            />

            <Text style={styles.fieldLabel}>투표 마감 (선택)</Text>
            <DeadlinePicker value={deadlineText} onChange={setDeadlineText} matchDate={matchDay} matchTime={timeText} />

            <View style={styles.modalButtons}>
              <Pressable onPress={onClose} style={({ pressed }) => [styles.modalCancel, pressed && styles.pressed]}>
                <Text style={styles.modalCancelText}>취소</Text>
              </Pressable>
              <Pressable onPress={handleSubmit} style={({ pressed }) => [styles.modalSubmit, pressed && styles.pressed]}>
                <Text style={styles.modalSubmitText}>저장</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: 24,
    paddingTop: 12,
    gap: 10,
    maxHeight: '92%',
  },
  modalBody: { gap: 10 },
  modalHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#2C3833',
    marginBottom: 10,
  },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3, marginBottom: 2 },
  fieldLabel: { color: colors.textDim, fontSize: 11, fontWeight: '700', marginTop: 4 },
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
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 10 },
  modalCancel: {
    flex: 1,
    height: 50,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: '#26332D',
  },
  modalCancelText: { color: colors.textMuted, fontSize: 14, fontWeight: '800' },
  modalSubmit: {
    flex: 1,
    height: 50,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.green,
  },
  modalSubmitText: { color: colors.bgRoot, fontSize: 14, fontWeight: '800' },
});
