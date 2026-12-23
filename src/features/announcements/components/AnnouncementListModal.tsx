import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from '../../../components/Modal';
import { ScreenBackground } from '../../../components/ScreenBackground';
import { Pressable } from '../../../components/Pressable';
import { EmptyState } from '../../../components/EmptyState';
import { Text } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import type { AnnouncementRow } from '../services/announcementsService';
import { alpha, glass, colors, font } from '../../../theme';

interface AnnouncementListModalProps {
  visible: boolean;
  announcements: AnnouncementRow[];
  isAdmin: boolean;
  onClose: () => void;
  onSelect: (announcement: AnnouncementRow) => void;
  onCreate: () => void;
}

export function AnnouncementListModal({
  visible,
  announcements,
  isAdmin,
  onClose,
  onSelect,
  onCreate,
}: AnnouncementListModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScreenBackground />
        <View style={styles.header}>
          <Text style={styles.headerTitle}>공지사항</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기">
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>

        {announcements.length === 0 ? (
          <EmptyState title="등록된 공지가 없어요" actionLabel={isAdmin ? '공지 작성' : '닫기'} onAction={isAdmin ? onCreate : onClose} />
        ) : (
          <ScrollView contentContainerStyle={styles.list}>
            {announcements.map((a) => (
              <Pressable key={a.id} style={styles.item} onPress={() => onSelect(a)}>
                <View style={styles.itemHeader}>
                  {a.is_pinned && <Ionicons name="pin-outline" size={14} color={colors.green} />}
                  <Text style={styles.itemTitle}>
                    {a.title}
                  </Text>
                </View>
                <Text style={styles.itemBody} numberOfLines={2}>
                  {a.body}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {isAdmin && announcements.length > 0 && (
          <Pressable style={styles.fab} onPress={onCreate} accessibilityRole="button" accessibilityLabel="공지 작성">
            <Ionicons name="add" size={26} color={colors.onGreen} />
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bgScreen,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 16,
  },
  headerTitle: {
    color: colors.text,
    ...font.sheetTitle,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 100,
    gap: 12,
  },
  item: {
    ...glass,
    borderColor: colors.borderModal,
    padding: 16,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemTitle: {
    flex: 1,
    color: colors.text,
    fontWeight: '700',
    fontSize: 17,
  },
  itemBody: {
    marginTop: 6,
    color: colors.textMuted,
    fontSize: 13,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.greenFill,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: `0px 8px 16px ${alpha(colors.green, 0.4)}`,
  },
});
