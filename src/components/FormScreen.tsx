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
import type { IconName } from '../kickday/Icon';
import { colors, font, size } from '../theme';

interface Props {
  title: string;
  /** 'cancel' 은 제목 오른쪽 '취소', 'back' 은 제목 왼쪽 뒤로 버튼 */
  leave: 'cancel' | 'back';
  onLeave: () => void;
  submitLabel: string;
  submitIcon?: IconName;
  submitting?: boolean;
  onSubmit: () => void;
  /** 저장 버튼 아래 작은 안내 */
  note?: string;
  children: ReactNode;
}

export function FormScreen({ title, leave, onLeave, submitLabel, submitIcon, submitting, onSubmit, note, children }: Props) {
  const { scroll, body, onHeight } = useKeepFocused();

  return (
    <SafeAreaView style={styles.root}>
      {leave === 'back' ? (
        <StackHeader title={title} onBack={onLeave} />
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
          <PrimaryButton label={submitLabel} icon={submitIcon} loading={submitting} loadingLabel="저장하는 중" onPress={onSubmit} />
          {!!note && <Text style={styles.note}>{note}</Text>}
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
  cancelText: { color: colors.textMuted, ...font.body, lineHeight: 24 },
  body: { paddingHorizontal: size.inset, paddingBottom: 16 },
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
  note: { marginTop: 8, color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16, textAlign: 'center' },
});
