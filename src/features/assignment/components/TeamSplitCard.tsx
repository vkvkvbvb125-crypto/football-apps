// src/features/assignment/components/TeamSplitCard.tsx
// 경기 하나의 팀 분배 — 매치데이에서 쓴다. store API(randomize, moveMember, addGroup, removeLastGroup) 그대로.
// 카드는 누를 수 있는 팀장에게만, 멤버에게는 카드 없이 팀별 명단만 보인다.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors, glass } from '../../../theme';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAssignmentStore } from '../stores/assignmentStore';
import { groupLabelsFor } from '../services/assignmentService';
import { resolveCapacity } from '../../attendance/utils/capacity';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { sportOf } from '../../../lib/sport';

export const GROUP_COLOR = [colors.green, colors.blue, colors.gold, colors.purple, colors.danger];

/** title: 여러 경기를 늘어놓을 때 어느 경기인지 (예전 경기운영 화면처럼 날짜) */
export function TeamSplitCard({ match, title = '팀 나누기' }: { match: MatchWithVotes; title?: string }) {
  const activeTeam = useTeamStore((x) => x.activeTeam);
  const members = useTeamStore((x) => x.members);
  const isAdmin = activeTeam?.role === 'admin';
  const assignments = useAssignmentStore((x) => x.assignments);
  const randomize = useAssignmentStore((x) => x.randomize);
  const moveMember = useAssignmentStore((x) => x.moveMember);
  const addGroup = useAssignmentStore((x) => x.addGroup);
  const removeLastGroup = useAssignmentStore((x) => x.removeLastGroup);
  const mine = assignments.filter((a) => a.match_id === match.id);
  const labels = groupLabelsFor(match.team_count);
  const attendees = resolveCapacity(match.votes, match.capacity ?? sportOf(activeTeam?.team).capacity, members.length).attendCount;
  return (
    <View style={isAdmin ? s.card : { gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.sub}>참석 {attendees}명 · {labels.length}팀 · 실력 균형 자동 고려</Text>
        </View>
        {isAdmin && attendees > 0 && (
          <Pressable onPress={() => randomize(match.id)} style={({ pressed }) => [s.ghost, pressed && s.pressed]}>
            <Ionicons name="shuffle" size={16} color={colors.textStrong} />
            <Text style={s.ghostText}>{mine.length > 0 ? '다시 분배' : '랜덤 분배'}</Text>
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 14 }}>
        {labels.map((g, gi) => {
          const tint = GROUP_COLOR[gi % GROUP_COLOR.length];
          const list = mine.filter((a) => a.group_label === g);
          return (
            <View key={g} style={{ flex: 1, minWidth: 120 }}>
              <View style={[s.head, { borderBottomColor: tint }]}>
                <Text style={[s.team, { color: tint, flex: 1 }]}>{g}팀</Text>
                <Text style={[s.team, { color: tint }]}>{list.length}명</Text>
                {isAdmin && gi === labels.length - 1 && labels.length > 2 && (
                  <Pressable onPress={() => removeLastGroup(match.id)} accessibilityRole="button" accessibilityLabel="마지막 팀 삭제">
                    <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                  </Pressable>
                )}
              </View>
              {list.length === 0 && <Text style={[s.sub, { color: colors.textFaint, paddingVertical: 14 }]}>비어 있음</Text>}
              {list.map((a, i) => {
                const m = members.find((x) => x.id === a.team_member_id);
                return (
                  <Pressable
                    key={a.team_member_id}
                    disabled={!isAdmin}
                    onPress={() => moveMember(match.id, a.team_member_id)}
                    style={({ pressed }) => [s.player, i > 0 && s.playerLine, pressed && isAdmin && s.pressed]}
                  >
                    <Text style={s.name}>{m?.displayName ?? '멤버'}</Text>
                    {!!m?.skillTag && <Text style={[s.sub, { color: colors.textFaint }]}>{m.skillTag}</Text>}
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </View>
      {/* 안내 두 줄을 한 줄로 — 팀장은 이동 방법, 회원은 명단 안내 */}
      {!isAdmin && mine.length > 0 && <Text style={s.sub}>팀별 명단 · 위치는 포지션과 무관해요</Text>}
      {isAdmin && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={[s.sub, { color: colors.textFaint, flex: 1 }]}>이름을 탭하면 다음 팀으로 이동해요</Text>
          {labels.length < 5 && (
            <Pressable onPress={() => addGroup(match.id)} style={({ pressed }) => [s.ghost, s.addGroup, pressed && s.pressed]}>
              <Ionicons name="add" size={16} color={colors.textMuted} />
              <Text style={[s.ghostText, { color: colors.textMuted }]}>팀 추가</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  pressed: { opacity: 0.8 },
  card: { padding: 16, gap: 14, ...glass },
  title: { color: colors.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.5 },
  sub: { color: colors.textMuted, fontSize: 12.5, fontWeight: '600' },
  ghost: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 44, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.borderControl, backgroundColor: colors.fillSubtle },
  ghostText: { color: colors.textStrong, fontSize: 13.5, fontWeight: '800' },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 36, borderBottomWidth: 2 },
  team: { fontSize: 15, fontWeight: '800' },
  addGroup: { backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: 6 }, // 글자 버튼
  player: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  playerLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  name: { flex: 1, color: colors.textStrong, fontSize: 15, fontWeight: '600' },
});
