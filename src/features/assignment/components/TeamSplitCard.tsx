// src/features/assignment/components/TeamSplitCard.tsx
// 경기 하나의 팀 분배 카드 — 예전 경기운영(AssignmentScreen) 화면의 카드를 그대로 옮겨 매치데이에서 쓴다.
// store API(randomize, moveMember, addGroup, removeLastGroup) 그대로.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { glass, colors, radius, alpha } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAssignmentStore } from '../stores/assignmentStore';
import { groupLabelsFor } from '../services/assignmentService';
import { resolveCapacity } from '../../attendance/utils/capacity';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { sportOf } from '../../../lib/sport';

export const GROUP_COLOR = [colors.green, colors.blue, colors.gold, colors.purple, colors.danger];

function initialOf(name: string) {
  return Array.from(name.trim()).slice(-2).join('');
}

export function TeamSplitCard({ match }: { match: MatchWithVotes }) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const isAdmin = activeTeam?.role === 'admin';
  const assignments = useAssignmentStore((s) => s.assignments);
  const error = useAssignmentStore((s) => s.error);
  const randomize = useAssignmentStore((s) => s.randomize);
  const moveMember = useAssignmentStore((s) => s.moveMember);
  const addGroup = useAssignmentStore((s) => s.addGroup);
  const removeLastGroup = useAssignmentStore((s) => s.removeLastGroup);

  const memberOf = (id: string) => members.find((m) => m.id === id);
  const nameFor = (id: string) => memberOf(id)?.displayName ?? '멤버';
  const mine = assignments.filter((a) => a.match_id === match.id);
  const labels = groupLabelsFor(match.team_count);
  const attendees = resolveCapacity(match.votes, match.capacity ?? sportOf(activeTeam?.team).capacity, members.length).attendCount;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.cardTitle}>팀 나누기</Text>
          <Text style={styles.cardSub}>참석 {attendees}명 · {labels.length}팀 · 실력 균형 자동 고려</Text>
        </View>
        {isAdmin && attendees > 0 && (
          <Pressable onPress={() => randomize(match.id)} style={({ pressed }) => [styles.shuffleChip, pressed && styles.pressed]}>
            <Ionicons name="shuffle" size={14} color={colors.green} />
            <Text style={styles.shuffleText}>{mine.length > 0 ? '다시 분배' : '랜덤 분배'}</Text>
          </Pressable>
        )}
      </View>
      {!!error && <Text style={styles.errorText}>{error}</Text>}

      {mine.length > 0 && <Text style={styles.cardSub}>팀별 명단 · 위치는 포지션과 무관해요</Text>}
      <View style={styles.groups}>
        {labels.map((group, gi) => {
          const tint = GROUP_COLOR[gi % GROUP_COLOR.length];
          const list = mine.filter((a) => a.group_label === group);
          const isLast = gi === labels.length - 1;
          return (
            <View key={group} style={styles.groupCol}>
              <View style={[styles.groupHead, { backgroundColor: alpha(tint, 0.09) }]}>
                <Text style={[styles.groupTitle, { color: tint }]}>{group}팀</Text>
                <Text style={[styles.groupCount, { color: tint }]}>{list.length}명</Text>
                {isAdmin && isLast && labels.length > 2 && (
                  <Pressable onPress={() => removeLastGroup(match.id)} accessibilityRole="button" accessibilityLabel="마지막 팀 삭제">
                    <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                  </Pressable>
                )}
              </View>

              <View style={[styles.groupBody, list.length > 0 && styles.pitch]}>
                {list.length > 0 && (
                  <View pointerEvents="none" style={styles.pitchLines}>
                    <View style={styles.halfway} />
                    <View style={styles.centerCircle} />
                  </View>
                )}
                {list.length === 0 ? (
                  <Text style={styles.groupEmpty}>비어 있음</Text>
                ) : (
                  list.map((a) => {
                    const m = memberOf(a.team_member_id);
                    return (
                      <Pressable
                        key={a.team_member_id}
                        disabled={!isAdmin}
                        onPress={() => moveMember(match.id, a.team_member_id)}
                        style={({ pressed }) => [styles.playerRow, pressed && isAdmin && styles.pressed]}
                      >
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>{initialOf(nameFor(a.team_member_id))}</Text>
                        </View>
                        <Text style={styles.playerName}>{nameFor(a.team_member_id)}</Text>
                        {!!m?.skillTag && <Text style={styles.playerTag}>{m.skillTag}</Text>}
                      </Pressable>
                    );
                  })
                )}
              </View>
            </View>
          );
        })}
      </View>

      {isAdmin && (
        <View style={styles.cardFoot}>
          <Text style={styles.footHint}>이름을 탭하면 다음 팀으로 이동해요</Text>
          {labels.length < 5 && (
            <Pressable onPress={() => addGroup(match.id)} style={({ pressed }) => [styles.addGroup, pressed && styles.pressed]}>
              <Ionicons name="add" size={14} color={colors.green} />
              <Text style={styles.addGroupText}>팀 추가</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  errorText: { color: colors.danger, fontSize: 12 },
  card: { ...glass, padding: 16, gap: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  cardSub: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  shuffleChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 999, backgroundColor: colors.greenSurface, borderWidth: 1, borderColor: colors.greenLine,
  },
  shuffleText: { color: colors.green, fontSize: 12, fontWeight: '800' },
  groups: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  groupCol: {
    flexBasis: '47%', minWidth: 148, flexGrow: 1, borderRadius: radius.card, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.cardAlt, overflow: 'hidden',
  },
  groupHead: {
    flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 11,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  groupTitle: { minWidth: 30, fontSize: 13, fontWeight: '800', flex: 1 },
  groupCount: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  groupBody: { paddingVertical: 4 },
  pitch: { backgroundColor: alpha(colors.green, 0.06), minHeight: 90, justifyContent: 'center' },
  pitchLines: {
    position: 'absolute', top: 4, bottom: 4, left: 4, right: 4,
    borderWidth: 1, borderColor: colors.green, opacity: 0.16, alignItems: 'center', justifyContent: 'center',
  },
  halfway: { position: 'absolute', width: '100%', height: 1, backgroundColor: colors.green },
  centerCircle: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.green },
  groupEmpty: { color: colors.textFaint, fontSize: 12, fontWeight: '600', padding: 11 },
  playerRow: {
    marginHorizontal: 7, marginVertical: 3, padding: 8, borderRadius: 12,
    backgroundColor: alpha(colors.bgRoot, 0.72), flexDirection: 'row', alignItems: 'center', gap: 5,
  },
  avatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.textSage, fontSize: 11, fontWeight: '800' },
  playerName: { flex: 1, minWidth: 0, color: colors.textStrong, fontSize: 12.5, fontWeight: '600' },
  playerTag: { color: colors.textFaint, fontSize: 11, fontWeight: '800' },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  footHint: { color: colors.textFaint, fontSize: 11, fontWeight: '600', flex: 1 },
  addGroup: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 9,
    borderRadius: 999, borderWidth: 1, borderColor: colors.greenDeep,
  },
  addGroupText: { color: colors.green, fontSize: 12, fontWeight: '800' },
});
