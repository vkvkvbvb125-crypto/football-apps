// 아래에서 올라오는 시트 한 벌(.sheetbg + .sheet) — 손잡이·제목·닫기·내용. 올라오는 움직임은 Modal 이 맡는다.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './IconButton';
import { Modal } from './Modal';
import { Pressable } from './Pressable';
import { Text } from './nativeText';
import { colors, font } from '../theme';

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable scaleOnPress={false} style={styles.dim} onPress={onClose} accessibilityLabel="닫기" accessibilityRole="button" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <IconButton icon="x" label={`${title} 닫기`} onPress={onClose} raised />
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 8) }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay },
  dim: { flex: 1 },
  sheet: { maxHeight: '90%', backgroundColor: colors.modal, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16, paddingHorizontal: 16 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderControlStrong, marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  title: { flexShrink: 1, color: colors.text, ...font.sheetTitle, lineHeight: 32 },
});
