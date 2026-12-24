// 멤버 한 줄 — 팀 홈(53·54)은 역할 글자 + 화살표, 멤버 관리(55·56)는 역할 칩 + 더보기
import { StyleSheet, View } from 'react-native';
import { Avatar } from '../../../components/Avatar';
import { Pressable } from '../../../components/Pressable';
import { ToneChip } from '../../../components/ToneChip';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { colors, font } from '../../../theme';
import type { TeamMemberWithProfile } from '../services/teamService';

/** 팀장 먼저, 그다음 이름순 */
export const sortMembers = (members: TeamMemberWithProfile[]) =>
  [...members].sort((a, b) => Number(b.role === 'admin') - Number(a.role === 'admin') || a.displayName.localeCompare(b.displayName, 'ko'));
export const findMembers = (members: TeamMemberWithProfile[], query: string) => {
  const q = query.replace(/\s/g, '').toLowerCase();
  return sortMembers(members).filter((m) => m.displayName.replace(/\s/g, '').toLowerCase().includes(q));
};

export function MemberRow({ member, isMe, manage, first, onPress }: { member: TeamMemberWithProfile; isMe: boolean; manage?: boolean; first: boolean; onPress: () => void }) {
  const admin = member.role === 'admin';
  const role = admin ? '팀장' : '멤버';
  return (
    <Pressable onPress={onPress} scaleOnPress={false} accessibilityRole="button" accessibilityLabel={`${member.displayName}${isMe ? ', 나' : ''}, ${role}`} accessibilityHint={manage ? '눌러서 관리하기' : '눌러서 정보 보기'} style={[styles.row, manage && styles.short, !first && styles.line]}>
      <Avatar id={member.id} name={member.displayName} size={32} />
      <Text style={styles.name} numberOfLines={1}>{member.displayName}{isMe && <Text style={styles.me}>  나</Text>}</Text>
      {admin || manage ? <View><ToneChip tone={admin ? 'green' : 'neutral'} label={role} /></View> : <Text style={styles.role}>{role}</Text>}
      <Icon name={manage ? 'ellipsis' : 'chevron-right'} size={manage ? 18 : 16} color={manage ? colors.textMuted : colors.textBody} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 },
  short: { minHeight: 48 },
  line: { borderTopWidth: 1, borderTopColor: colors.border },
  name: { flex: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  me: { color: colors.textMuted, ...font.sub, fontSize: 12 },
  role: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
