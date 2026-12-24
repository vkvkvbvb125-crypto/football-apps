// 아래에서 올라오는 시트 한 벌(.sheetbg + .sheet) — 손잡이·제목·닫기·내용. 올라오는 움직임은 Modal 이 맡는다.
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './IconButton';
import { Modal } from './Modal';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { useKeepFocused } from '../lib/useKeepFocused';
import { colors, font } from '../theme';

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { scroll, body, onHeight } = useKeepFocused();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding">
        <Pressable scaleOnPress={false} style={styles.dim} onPress={onClose} accessibilityLabel="닫기" accessibilityRole="button" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <IconButton icon="x" label={`${title} 닫기`} onPress={onClose} raised />
          </View>
          <ScrollView ref={scroll} onLayout={(e) => onHeight(e.nativeEvent.layout.height)} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: Math.max(24, insets.bottom + 8) }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View ref={body} collapsable={false}>{children}</View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay },
  dim: { flex: 1 },
  sheet: { maxHeight: '90%', backgroundColor: colors.modal, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderControlStrong, marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, paddingHorizontal: 16 },
  title: { flexShrink: 1, color: colors.text, ...font.sheetTitle, lineHeight: 32 },
});
