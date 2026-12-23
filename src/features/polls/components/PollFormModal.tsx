import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from '../../../components/Modal';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import { colors, font } from '../../../theme';

interface PollFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (input: { question: string; options: string[]; deadline: string | null }) => void;
}

export function PollFormModal({ visible, onClose, onSubmit }: PollFormModalProps) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [deadlineText, setDeadlineText] = useState('');

  useEffect(() => {
    if (!visible) return;
    setQuestion('');
    setOptions(['', '']);
    setDeadlineText('');
  }, [visible]);

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = () => {
    const trimmedOptions = options.map((o) => o.trim()).filter((o) => o.length > 0);
    if (!question.trim() || trimmedOptions.length < 2) return;

    let deadline: string | null = null;
    if (deadlineText.trim()) {
      const d = new Date(deadlineText.trim().replace(' ', 'T') + ':00');
      if (!Number.isNaN(d.getTime())) deadline = d.toISOString();
    }

    onSubmit({ question: question.trim(), options: trimmedOptions, deadline });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.card} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>투표 만들기</Text>

          <TextInput
            style={styles.input}
            placeholder="질문"
            placeholderTextColor={colors.placeholder}
            value={question}
            onChangeText={setQuestion}
          />

          {options.map((option, i) => (
            <View key={i} style={styles.optionRow}>
              <TextInput
                style={[styles.input, styles.optionInput]}
                placeholder={`선택지 ${i + 1}`}
                placeholderTextColor={colors.placeholder}
                value={option}
                onChangeText={(text) =>
                  setOptions((prev) => prev.map((o, idx) => (idx === i ? text : o)))
                }
              />
              {options.length > 2 && (
                <Pressable onPress={() => handleRemoveOption(i)} accessibilityRole="button" accessibilityLabel="삭제">
                  <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
          ))}

          {options.length < 6 && (
            <Pressable style={styles.addOptionButton} onPress={handleAddOption}>
              <Ionicons name="add" size={16} color={colors.green} />
              <Text style={styles.addOptionText}>선택지 추가</Text>
            </Pressable>
          )}

          <TextInput
            style={styles.input}
            placeholder="마감시간 (선택, YYYY-MM-DD HH:mm)"
            placeholderTextColor={colors.placeholder}
            value={deadlineText}
            onChangeText={setDeadlineText}
          />

          <View style={styles.buttonRow}>
            <Pressable style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable style={styles.confirmButton} onPress={handleSubmit}>
              <Text style={styles.confirmText}>만들기</Text>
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
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionInput: {
    flex: 1,
  },
  addOptionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  addOptionText: {
    color: colors.green,
    fontWeight: '600',
    fontSize: 13,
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
