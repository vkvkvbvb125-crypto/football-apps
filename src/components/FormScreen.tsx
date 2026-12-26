// 입력 화면 한 벌 — 머리(제목 + 취소 또는 뒤로) + 스크롤 + 바닥에 붙은 저장 버튼.
// 키보드가 올라오면 저장 버튼이 그 위로 올라오고, 줄어든 스크롤 영역 안으로 지금 쓰는 칸을 데려온다.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { PrimaryButton } from './PrimaryButton';
import { StackHeader } from './StackHeader';
import { Text } from './nativeText';
import { useKeepFocused } from '../lib/useKeepFocused';
import { useTopOnChange } from '../lib/useTopOnChange';
import type { IconName } from '../kickday/Icon';
import { colors, font, size } from '../theme';

interface Props {
  title: string;
  /** 'cancel' 은 제목 오른쪽 '취소', 'back' 은 제목 왼쪽 뒤로 버튼 */
  leave: 'cancel' | 'back';
  /** 가운데 제목 머리(.ctop) */
  center?: boolean;
  onLeave: () => void;
  /** 비우면 아래 버튼이 없다 — 아직 고를 것이 남은 화면(시안 17) */
  submitLabel?: string;
  submitIcon?: IconName;
  submitting?: boolean;
  submittingLabel?: string;
  onSubmit?: () => void;
  /** 저장이 실패한 이유 — 키보드가 떠 있어도 보이게 버튼 바로 위에 둔다 */
  error?: string;
  /** 저장 버튼 아래 작은 안내 */
  note?: string;
  /** 저장 버튼 아래 다른 길 (회원가입 등) */
  footer?: ReactNode;
  /** 내용이 통째로 바뀌는 단계 이름 — 바뀌면 맨 위부터 보여 준다 */
  step?: string;
  children: ReactNode;
}

export function FormScreen({ title, leave, center, onLeave, submitLabel, submitIcon, submitting, submittingLabel = '저장하는 중', onSubmit, error, note, footer, step = '', children }: Props) {
  const { scroll, body, onHeight } = useKeepFocused();
  useTopOnChange(step, scroll);

  return (
    <SafeAreaView style={styles.root}>
      {leave === 'back' ? (
        <StackHeader center={center} title={title} onBack={onLeave} />
      ) : (
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Pressable onPress={onLeave} accessibilityRole="button" style={styles.cancel}><Text style={styles.cancelText}>취소</Text></Pressable>
        </View>
      )}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView ref={scroll} style={{ flex: 1 }} onLayout={(e) => onHeight(e.nativeEvent.layout.height)} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View ref={body} collapsable={false} style={styles.body}>{children}</View>
        </ScrollView>
        <View style={styles.footer}>
          {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          {!!submitLabel && onSubmit && <PrimaryButton label={submitLabel} icon={submitIcon} loading={submitting} loadingLabel={submittingLabel} onPress={onSubmit} />}
          {!!note && <Text style={styles.note}>{note}</Text>}
          {footer}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 72, paddingHorizontal: size.inset },
  title: { flexShrink: 1, color: colors.text, ...font.screenTitle },
  cancel: { alignItems: 'flex-end', justifyContent: 'center' },
  cancelText: { color: colors.textBody, ...font.body, lineHeight: 24, textDecorationLine: 'underline' },
  body: { paddingHorizontal: size.inset, paddingBottom: 16 },
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
  error: { marginBottom: 8, color: colors.danger, ...font.sub, lineHeight: 24, textAlign: 'center' },
  note: { marginTop: 8, color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
