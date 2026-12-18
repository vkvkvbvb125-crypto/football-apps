import { Alert, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ScreenBackground } from '../../../components/ScreenBackground';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import type { SkillTag } from '../../../types/database';
import type { TeamMemberWithProfile } from '../services/teamService';
import { colors, glass } from '../../../theme';

const SKILL_CYCLE: (SkillTag | null)[] = ['상', '중', '하', null];

function nextSkillTag(current: SkillTag | null): SkillTag | null {
  const index = SKILL_CYCLE.indexOf(current);
  return SKILL_CYCLE[(index + 1) % SKILL_CYCLE.length];
}

function skillLabel(tag: SkillTag | null): string {
  return tag ?? '미지정';
}

interface MemberListModalProps {
  visible: boolean;
  members: TeamMemberWithProfile[];
  selfMemberId: string;
  isAdmin: boolean;
  onClose: () => void;
  onChangeSkillTag: (teamMemberId: string, skillTag: SkillTag | null) => void;
  onPromote: (teamMemberId: string) => void;
  onRemove: (teamMemberId: string) => void;
  /** 실력·총무 임명·내보내기 실패 문구 */
  error?: string | null;
}

export function MemberListModal({
  visible,
  members,
  selfMemberId,
  isAdmin,
  onClose,
  onChangeSkillTag,
  onPromote,
  onRemove,
  error,
}: MemberListModalProps) {
  const adminCount = members.filter((m) => m.role === 'admin').length;

  const handleRemove = (member: TeamMemberWithProfile) => {
    if (member.role === 'admin' && adminCount <= 1) {
      Alert.alert('내보낼 수 없어요', '마지막 총무는 내보낼 수 없어요. 먼저 다른 총무를 임명해주세요.');
      return;
    }
    const message = `${member.displayName}님을 팀에서 내보내시겠어요?`;
    if (Platform.OS === 'web') {
      if (window.confirm(message)) onRemove(member.id);
      return;
    }
    Alert.alert('멤버 내보내기', message, [
      { text: '아니오', style: 'cancel' },
      { text: '내보내기', style: 'destructive', onPress: () => onRemove(member.id) },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScreenBackground />
        <View style={styles.header}>
          <Text style={styles.headerTitle}>멤버 ({members.length})</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기">
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.list}>
          {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
          {members.map((m) => {
            const isSelf = m.id === selfMemberId;
            return (
              <View key={m.id} style={[styles.item, isSelf && styles.selfCard]}>
                <View style={styles.itemTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{Array.from(m.displayName)[0]}</Text>
                  </View>
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>
                      {m.displayName}
                      {isSelf && <Text style={styles.itemSelfTag}> (나)</Text>}
                    </Text>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{m.role === 'admin' ? '총무' : '멤버'}</Text>
                    </View>
                  </View>
                  <Pressable
                    disabled={!isAdmin}
                    style={({ pressed }) => [styles.skillChip, pressed && isAdmin && styles.pressedOpacity]}
                    onPress={() => onChangeSkillTag(m.id, nextSkillTag(m.skillTag))}
                  >
                    <Text style={styles.skillLabel}>실력</Text>
                    <Text style={styles.skillChipText}>{skillLabel(m.skillTag)}</Text>
                  </Pressable>
                </View>

                {isAdmin && !isSelf && (
                  <View style={styles.actionRow}>
                    {m.role !== 'admin' && (
                      <Pressable
                        style={({ pressed }) => [styles.actionButton, pressed && styles.pressedOpacity]}
                        onPress={() => onPromote(m.id)}
                      >
                        <Text style={styles.actionButtonText}>총무 임명</Text>
                      </Pressable>
                    )}
                    <Pressable
                      style={({ pressed }) => [styles.actionButton, pressed && styles.pressedOpacity]}
                      onPress={() => handleRemove(m)}
                    >
                      <Text style={[styles.actionButtonText, styles.actionButtonTextDanger]}>내보내기</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  error: { color: colors.danger, fontSize: 13, fontWeight: '600', textAlign: 'center' },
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
    fontSize: 20,
    fontWeight: '800',
  },
  pressedOpacity: {
    opacity: 0.7,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    gap: 12,
  },
  item: {
    ...glass,
    padding: 14,
    gap: 10,
  },
  selfCard: { borderColor: colors.greenLine },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.modalRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.green,
    fontWeight: '700',
    fontSize: 15,
  },
  itemInfo: {
    flex: 1,
    gap: 4,
  },
  itemName: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 17,
  },
  itemSelfTag: {
    color: colors.placeholder,
    fontWeight: '400',
    fontSize: 12,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.modalRaised,
  },
  roleBadgeText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  skillLabel: { color: colors.textMuted, fontSize: 11 },
  skillChip: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.modalRaised,
    borderWidth: 1,
    borderColor: colors.borderModal,
  },
  skillChipText: {
    color: colors.textStrong,
    fontSize: 12,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderModal,
    paddingTop: 10,
  },
  actionButton: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.modalRaised,
  },
  actionButtonText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  actionButtonTextDanger: {
    color: colors.danger,
  },
});
