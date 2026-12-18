// src/features/settlement/components/AccountSetupPrompt.tsx
// 팀 설정에 계좌가 없을 때 — 정산 시트를 열기 전에 계좌부터 입력한다.
// Modal이라 네이티브에서도 다른 시트에 가려지지 않는다 (M5)
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/nativeText';
import { colors } from '../../../theme';
import { BankPicker } from './BankPicker';

export interface AccountDraft {
  bankName: string;
  accountNo: string;
  accountHolder: string;
}

export const EMPTY_ACCOUNT: AccountDraft = { bankName: '', accountNo: '', accountHolder: '' };

export const isAccountComplete = (a: AccountDraft) =>
  !!a.bankName.trim() && !!a.accountNo.trim() && !!a.accountHolder.trim();

interface Props {
  visible: boolean;
  draft: AccountDraft;
  onChange: (update: (prev: AccountDraft) => AccountDraft) => void;
  onNext: () => void;
  onCancel: () => void;
}

export function AccountSetupPrompt({ visible, draft, onChange, onNext, onCancel }: Props) {
  const complete = isAccountComplete(draft);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView style={styles.accountModalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.accountModal}>
          <Text style={styles.accountModalTitle}>입금 계좌를 먼저 등록해주세요</Text>
          <Text style={styles.accountModalSub}>팀 탭 → 팀 설정에서 한 번만 등록하면 다음부턴 자동으로 채워져요</Text>
          <BankPicker value={draft.bankName} onChange={(name) => onChange((p) => ({ ...p, bankName: name }))} />
          <TextInput
            style={styles.input}
            placeholder="계좌번호"
            placeholderTextColor={colors.placeholder}
            keyboardType="number-pad"
            value={draft.accountNo}
            onChangeText={(t) => onChange((p) => ({ ...p, accountNo: t }))}
          />
          <TextInput
            style={styles.input}
            placeholder="예금주"
            placeholderTextColor={colors.placeholder}
            value={draft.accountHolder}
            onChangeText={(t) => onChange((p) => ({ ...p, accountHolder: t }))}
          />
          {!complete && <Text style={styles.accountModalSub}>은행, 계좌번호, 예금주를 모두 입력해야 다음으로 넘어가요</Text>}
          <Pressable
            disabled={!complete}
            onPress={onNext}
            style={({ pressed }) => [styles.accountModalNext, !complete && { opacity: 0.4 }, pressed && styles.pressed]}
          >
            <Text style={styles.accountModalNextText}>다음 · 정산 만들기</Text>
          </Pressable>
          <Pressable onPress={onCancel} style={styles.accountModalClose}>
            <Text style={styles.accountModalCloseText}>취소</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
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
    backgroundColor: 'rgba(0,0,0,0.7)',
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
  accountModalTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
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
