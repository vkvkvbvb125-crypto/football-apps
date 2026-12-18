// src/features/attendance/components/MatchActionPopover.tsx — 경기 수정/삭제 팝오버
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../../components/nativeText';
import { colors } from '../../../theme';
import type { MatchWithVotes } from '../services/attendanceService';

interface Props {
  match: MatchWithVotes | null;
  anchorY: number;
  onClose: () => void;
  onEdit: (match: MatchWithVotes) => void;
  onDelete: (matchId: string) => void;
}

export function MatchActionPopover({ match, anchorY, onClose, onEdit, onDelete }: Props) {
  return (
    <Modal visible={!!match} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose}>
        <View style={[styles.popover, { top: anchorY + 12 }]}>
          <Pressable
            style={styles.popoverItem}
            onPress={() => {
              if (match) onEdit(match);
              onClose();
            }}
          >
            <Ionicons name="pencil-outline" size={16} color={colors.textStrong} />
            <Text style={styles.popoverText}>수정</Text>
          </Pressable>
          <View style={styles.popoverDivider} />
          <Pressable
            style={styles.popoverItem}
            onPress={() => {
              if (match) onDelete(match.id);
              onClose();
            }}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={[styles.popoverText, { color: colors.danger }]}>삭제</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  popover: {
    position: 'absolute',
    right: 20,
    width: 160,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  popoverItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 13 },
  popoverText: { color: colors.textStrong, fontSize: 14, fontWeight: '700' },
  popoverDivider: { height: 1, backgroundColor: colors.border },
});
