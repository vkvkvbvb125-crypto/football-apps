// 입력 화면 한 벌 — 머리(제목 + 취소 또는 뒤로) + 스크롤 + 바닥에 붙은 저장 버튼.
// 키보드가 올라오면 저장 버튼이 그 위로 올라오고, 줄어든 스크롤 영역 안으로 지금 쓰는 칸을 데려온다.
import { useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { PrimaryButton } from './PrimaryButton';
import { StackHeader } from './StackHeader';
import { Text } from './nativeText';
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
  const scroll = useRef<ScrollView>(null);
  const body = useRef<View>(null);
  const height = useRef(0);

  // 스크롤 영역이 줄었다 = 키보드가 올라왔다
  const onHeight = (next: number) => {
    const shrunk = next < height.current - 40;
    height.current = next;
    if (!shrunk || !body.current) return;
    // 웹의 같은 함수는 이름이 다르다
    const state = TextInput.State as Partial<typeof TextInput.State> & { currentlyFocusedField?: typeof TextInput.State.currentlyFocusedInput };
    (state?.currentlyFocusedInput ?? state?.currentlyFocusedField)?.call(state)?.measureLayout(body.current, (_x, y, _w, h) => {
      scroll.current?.scrollTo({ y: Math.max(0, y - (next - h) / 2), animated: true });
    });
  };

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
