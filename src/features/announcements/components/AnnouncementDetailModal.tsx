import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from '../../../components/Modal';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import type { AnnouncementRow } from '../services/announcementsService';
import { colors } from '../../../theme';

interface AnnouncementDetailModalProps {
  announcement: AnnouncementRow | null;
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (announcement: AnnouncementRow) => void;
  onDelete: (announcement: AnnouncementRow) => void;
}

export function AnnouncementDetailModal({
  announcement,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
}: AnnouncementDetailModalProps) {
  const [menuVisible, setMenuVisible] = useState(false);
  const [menuAnchorY, setMenuAnchorY] = useState(0);

  if (!announcement) return null;

  const dateLabel = new Date(announcement.created_at).toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <>
      <Modal visible={!!announcement} transparent animationType="slide" onRequestClose={onClose}>
        <Pressable scaleOnPress={false} style={styles.overlay} onPress={onClose}>
          <Pressable scaleOnPress={false} style={styles.card} onPress={() => {}}>
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                {announcement.is_pinned && <Ionicons name="pin-outline" size={14} color={colors.green} />}
                <Text style={styles.dateText}>{dateLabel}</Text>
              </View>
              {isAdmin && (
                <Pressable
                  onPress={(e) => {
                    setMenuAnchorY(e.nativeEvent.pageY);
                    setMenuVisible(true);
                  }}
                  accessibilityRole="button" accessibilityLabel="더보기">
                  <Ionicons name="ellipsis-vertical" size={16} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
            <ScrollView style={styles.bodyScroll}>
              <Text style={styles.title}>{announcement.title}</Text>
              <Text style={styles.body}>{announcement.body}</Text>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <Pressable scaleOnPress={false} style={styles.menuOverlay} onPress={() => setMenuVisible(false)}>
          <View style={[styles.menuPopover, { top: menuAnchorY + 12 }]}>
            <Pressable
              style={styles.menuOption}
              onPress={() => {
                setMenuVisible(false);
                onEdit(announcement);
              }}
            >
              <Ionicons name="pencil-outline" size={16} color={colors.textStrong} />
              <Text style={styles.menuOptionText}>수정</Text>
            </Pressable>
            <View style={styles.menuDivider} />
            <Pressable
              style={styles.menuOption}
              onPress={() => {
                setMenuVisible(false);
                onDelete(announcement);
              }}
            >
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
              <Text style={[styles.menuOptionText, styles.menuOptionTextDanger]}>삭제</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  card: {
    borderColor: colors.border,
    borderWidth: 1,
    maxHeight: '80%',
    backgroundColor: colors.modal,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    color: colors.placeholder,
    fontSize: 12,
  },
  bodyScroll: {
    marginTop: 16,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    marginTop: 12,
    color: colors.textStrong,
    fontSize: 14,
    lineHeight: 21,
  },
  menuOverlay: {
    flex: 1,
  },
  menuPopover: {
    position: 'absolute',
    right: 20,
    width: 160,
    backgroundColor: colors.modal,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderModal,
    overflow: 'hidden',
    boxShadow: '0px 8px 20px rgba(0,0,0,0.4)',
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuOptionText: {
    color: colors.textStrong,
    fontSize: 14,
    fontWeight: '600',
  },
  menuOptionTextDanger: {
    color: colors.danger,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.borderModal,
  },
});
