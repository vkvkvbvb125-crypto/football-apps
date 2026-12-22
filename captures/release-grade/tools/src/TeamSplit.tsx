// 팀 나누기 탭 — 날짜 알약으로 경기를 고르고, 두 열 명단을 보고, 하단 고정줄에서 나눈다.
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors } from '../../../theme';
import { TEAM } from '../../../mock/ui';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAssignmentStore } from '../../assignment/stores/assignmentStore';
import { groupLabelsFor } from '../../assignment/services/assignmentService';
import { resolveCapacity } from '../../attendance/utils/capacity';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { sportOf } from '../../../lib/sport';

export function DatePills({ matches, value, onChange }: { matches: MatchWithVotes[]; value: string; onChange: (id: string) => void }) {
  if (matches.length < 2) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
      {matches.map((m) => {
        const on = m.id === value;
        return (
          <Pressable key={m.id} onPress={() => onChange(m.id)} accessibilityRole="radio" aria-checked={on} style={[s.pill, on && { backgroundColor: colors.greenSurface, borderColor: colors.greenDeep }]}>
            <Text style={[s.pillText, on && { color: colors.green }]}>{new Date(m.match_date).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TeamSplit({ match }: { match: MatchWithVotes }) {
  const activeTeam = useTeamStore((x) => x.activeTeam);
  const members = useTeamStore((x) => x.members);
  const isAdmin = activeTeam?.role === 'admin';
  const { assignments, moveMember, removeLastGroup } = useAssignmentStore();
  const mine = assignments.filter((a) => a.match_id === match.id);
  const labels = groupLabelsFor(match.team_count);
  const cap = resolveCapacity(match.votes, match.capacity ?? sportOf(activeTeam?.team).capacity, members.length);
  const row = (id: string, i: number, onPress?: () => void) => {
    const m = members.find((x) => x.id === id);
    return (
      <Pressable key={id} disabled={!isAdmin || !onPress} onPress={onPress} style={[s.player, i > 0 && s.line]}>
        <Text style={s.name}>{m?.displayName ?? '멤버'}</Text>
        {!!m?.skillTag && <Text style={[s.sub, { color: colors.textFaint }]}>{m.skillTag}</Text>}
      </Pressable>
    );
  };
  const half = Math.ceil(cap.confirmed.length / 2);
  return (
    <View style={{ gap: 16 }}>
      <Text style={s.sub}>참석 {cap.attendCount}명 · {labels.length}팀 · 실력 균형 자동 고려</Text>
      <View style={s.cols}>
        {labels.map((g, gi) => {
          const tint = TEAM[gi % TEAM.length];
          const list = mine.filter((a) => a.group_label === g);
          return (
            <View key={g} style={s.col}>
              <View style={[s.head, { borderBottomColor: tint }]}>
                <Text style={[s.team, { color: tint, flex: 1 }]}>{g}팀</Text>
                <Text style={[s.team, { color: tint }]}>{list.length}명</Text>
                {isAdmin && gi === labels.length - 1 && labels.length > 2 && (
                  <Pressable onPress={() => removeLastGroup(match.id)} accessibilityRole="button" accessibilityLabel="마지막 팀 삭제"><Ionicons name="trash-outline" size={16} color={colors.textMuted} /></Pressable>
                )}
              </View>
              {list.length === 0 && <Text style={[s.sub, { color: colors.textFaint, paddingVertical: 12 }]}>비어 있음</Text>}
              {list.map((a, i) => row(a.team_member_id, i, () => moveMember(match.id, a.team_member_id)))}
            </View>
          );
        })}
      </View>
      {mine.length === 0 && cap.confirmed.length > 0 && (
        <View style={{ gap: 4 }}>
          <Text style={s.title}>나눌 사람 {cap.confirmed.length}명</Text>
          <View style={s.cols}>
            <View style={s.col}>{cap.confirmed.slice(0, half).map((id, i) => row(id, i))}</View>
            <View style={s.col}>{cap.confirmed.slice(half).map((id, i) => row(id, i))}</View>
          </View>
        </View>
      )}
      {mine.length > 0 && (
        <View>
          {isAdmin && <Text style={[s.sub, { color: colors.textFaint }]}>이름을 탭하면 다음 팀으로 이동해요</Text>}
          <Text style={[s.sub, { color: colors.textFaint }]}>팀별 명단 · 위치는 포지션과 무관해요</Text>
        </View>
      )}
    </View>
  );
}

/** 하단 고정줄: 팀 추가 | 랜덤 분배 */
export function SplitBar({ match }: { match: MatchWithVotes }) {
  const { assignments, randomize, addGroup } = useAssignmentStore();
  const done = assignments.some((a) => a.match_id === match.id);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {match.team_count < 5 && (
        <Pressable onPress={() => addGroup(match.id)} style={[s.btn, { borderColor: colors.greenDeep }]}>
          <Ionicons name="add" size={17} color={colors.green} />
          <Text style={s.btnText}>팀 추가</Text>
        </Pressable>
      )}
      <Pressable onPress={() => randomize(match.id)} style={[s.btn, { flex: 1.7 }, done ? { backgroundColor: colors.greenSurface, borderColor: colors.greenLine } : { backgroundColor: colors.green, borderColor: colors.green }]}>
        <Ionicons name="shuffle" size={17} color={done ? colors.green : colors.bgRoot} />
        <Text style={[s.btnText, !done && { color: colors.bgRoot }]}>{done ? '다시 분배' : '랜덤 분배'}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderControl, backgroundColor: colors.fillSubtle },
  pillText: { color: colors.textMuted, fontSize: 14, fontWeight: '700' },
  title: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  sub: { color: colors.textMuted, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  cols: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 14 },
  col: { flex: 1, minWidth: 120 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, borderBottomWidth: 2 },
  team: { fontSize: 15, fontWeight: '800' },
  player: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  line: { borderTopWidth: 1, borderTopColor: colors.divider },
  name: { flex: 1, color: colors.textStrong, fontSize: 15, fontWeight: '600' },
  btn: { flex: 1, height: 50, borderRadius: 16, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  btnText: { color: colors.green, fontSize: 15, fontWeight: '800' },
});
