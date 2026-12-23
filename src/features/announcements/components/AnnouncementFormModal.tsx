import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Modal } from '../../../components/Modal';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import type { AnnouncementRow } from '../services/announcementsService';
import { colors, font } from '../../../theme';

interface AnnouncementFormModalProps {
  visible: boolean;
  editing: AnnouncementRow | null;
  onClose: () => void;
  onSubmit: (input: { title: string; body: string; isPinned: boolean }) => void;
}

export function AnnouncementFormModal({ visible, editing, onClose, onSubmit }: AnnouncementFormModalProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle(editing?.title ?? '');
    setBody(editing?.body ?? '');
    setIsPinned(editing?.is_pinned ?? false);
  }, [visible, editing]);

  const handleSubmit = () => {
    if (!title.trim() || !body.trim()) return;
    onSubmit({ title: title.trim(), body: body.trim(), isPinned });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.card} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{editing ? '공지 수정' : '공지 작성'}</Text>

          <TextInput
            style={styles.input}
            placeholder="제목"
            placeholderTextColor={colors.placeholder}
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={[styles.input, styles.bodyInput]}
            placeholder="내용"
            placeholderTextColor={colors.placeholder}
            value={body}
            onChangeText={setBody}
            multiline
          />

          <Pressable style={styles.pinRow} accessibilityRole="switch" accessibilityState={{ checked: isPinned }}
            onPress={() => setIsPinned((p) => !p)}>
            <Text style={styles.pinLabel}>상단에 고정</Text>
            <Switch
              accessible={false}
              pointerEvents="none"
              value={isPinned}
              trackColor={{ false: colors.borderModal, true: colors.green }}
              thumbColor={colors.text}
            />
          </Pressable>

          <View style={styles.buttonRow}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable style={styles.confirmButton} onPress={handleSubmit}>
              <Text style={styles.confirmText}>저장</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  card: {
    maxHeight: '90%',
    flexGrow: 0,
    borderWidth: 1,
    borderColor: colors.borderControl,
    backgroundColor: colors.modal,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  form: {
    padding: 22,
    paddingBottom: 36,
    gap: 12,
  },
  title: {
    color: colors.text,
    ...font.sheetTitle,
    marginBottom: 4,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.borderModal,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    backgroundColor: colors.bgScreen,
  },
  bodyInput: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  pinLabel: {
    color: colors.textStrong,
    fontSize: 14,
    fontWeight: '600',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: colors.modalRaised,
  },
  cancelText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  confirmButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: colors.greenFill,
  },
  confirmText: {
    color: colors.bgScreen,
    fontWeight: '700',
  },
});
