// 회의 원칙 시안 득점: 하단 엄지 영역의 팀 골 버튼(64 높이) 한 번이면 점수가 오른다.
// 득점자·도움은 그 다음에 골라도 되고 건너뛰어도 된다. 마지막 골 취소 버튼을 바로 옆 줄에 둔다.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors, radius } from '../../../theme';
import { Face, G, L, M, R, Rise, Rule, T, TEAM } from '../../../mock/ui';
import { OPP, type NewGoal } from '../utils/matchday';
import type { GoalRow } from '../services/matchdayService';
import { sideLabel, type SidePlayer } from './GoalRecorder';

const tintOf = (sides: string[], x: string) => (G ? colors.textMuted : x === OPP ? colors.blue : TEAM[sides.indexOf(x) % TEAM.length]);
type NameOf = (id: string | null) => string;

interface PadProps {
  sides: string[]; players: SidePlayer[]; opponentName?: string | null; nameOf: NameOf;
  onGoal: (g: NewGoal) => void;
  /** 방금 넣은 골에 득점자·도움을 붙인다 (마지막 골을 바꿔 쓴다) */
  onTag: (g: NewGoal) => void;
  onUndo: (() => void) | null;
  controls: React.ReactNode;
}

export function GoalPad({ sides, players, opponentName, nameOf, onGoal, onTag, onUndo, controls }: PadProps) {
  const [tag, setTag] = useState<NewGoal | null>(null);
  const label = (x: string) => sideLabel(x, sides.includes(OPP), opponentName);
  const team = tag ? players.filter((p) => p.side === tag.side && p.id !== tag.scorerId) : [];
  const pick = (id: string | null) => {
    if (!tag) return;
    const g = tag.scorerId ? { ...tag, assistId: id } : { ...tag, scorerId: id };
    if (id) onTag(g);
    setTag(g.scorerId && !g.assistId && id ? g : null);
  };
  return (
    <View style={{ gap: M.s }}>
      {tag && tag.side !== OPP && (
        <View style={{ gap: M.s }}>
          <Text style={s.cap}>{tag.scorerId ? `${nameOf(tag.scorerId)} 골 · 도움은? (건너뛰어도 돼요)` : `${label(tag.side)} 골 · 누가 넣었나요? (건너뛰어도 돼요)`}</Text>
          <View style={s.chips}>
            {team.map((p) => (
              <Pressable key={p.id} onPress={() => pick(p.id)} accessibilityRole="button" style={s.chip}><Text style={s.chipText}>{p.name}</Text></Pressable>
            ))}
            <Pressable onPress={() => pick(null)} accessibilityRole="button" style={s.chip}><Text style={[s.chipText, { color: colors.textMuted }]}>건너뛰기</Text></Pressable>
          </View>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: M.s }}>
        {controls}
        <Pressable disabled={!onUndo} onPress={() => { setTag(null); onUndo?.(); }} accessibilityRole="button" accessibilityLabel="마지막 골 취소" style={[s.small, !onUndo && { opacity: 0.4 }]}>
          <Ionicons name="arrow-undo" size={20} color={colors.textStrong} />
          <Text style={s.chipText}>골 취소</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: M.s }}>
        {sides.map((side) => (
          <Pressable
            key={side}
            onPress={() => { const g = { side, scorerId: null, assistId: null }; onGoal(g); setTag(g); }}
            accessibilityRole="button"
            accessibilityLabel={`${label(side)} 골 추가`}
            style={[s.goal, G && { backgroundColor: colors.green }]}
          >
            <Ionicons name="football" size={24} color={G ? colors.bgRoot : tintOf(sides, side)} />
            <Text style={[s.goalText, G && { color: colors.bgRoot }]}>{label(side)} 골</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function GoalLog({ sides, goals, opponentName, nameOf }: { sides: string[]; goals: GoalRow[]; isAdmin?: boolean; opponentName?: string | null; nameOf: NameOf; onUndo?: (id: string) => void }) {
  const label = (x: string) => sideLabel(x, sides.includes(OPP), opponentName);
  // 처음부터 있던 골은 그대로, 들어온 뒤 생긴 골 줄만 떠오른다(움직임 시안에서만 — Rise 가 MO 아닐 땐 그냥 View)
  const seen = useRef(new Set(goals.map((g) => g.id))).current;
  const base = useRef(goals.length).current;
  if (goals.length === 0) return null;
  return (
    <View>
      {[...goals].reverse().map((g, i) => {
        const n = goals.length - 1 - i;
        const Row = (L ? n < base : seen.has(g.id)) ? View : Rise;
        return (
        <Row key={L ? `n${n}` : g.id}>
          {i > 0 && <Rule />}
          <View style={s.log}>
            <Text style={s.q}>{g.quarter}Q</Text>
            <Text style={[s.cap, { color: tintOf(sides, g.side), width: 48 }]}>{label(g.side)}</Text>
            {(R || L) && (g.scorer_id ? <Face id={g.scorer_id} name={nameOf(g.scorer_id)} size={28} ring={L ? colors.bgRoot : undefined} /> : <View style={{ width: 32 }} />)}
            <Text style={s.logText} numberOfLines={1}>
              {g.scorer_id || g.scorer_guest ? `${g.scorer_guest ?? nameOf(g.scorer_id)}${g.own_goal ? ' (자책골)' : ''}` : '득점자 미입력'}
              {g.assist_id || g.assist_guest ? <Text style={s.cap}>  도움 {g.assist_guest ?? nameOf(g.assist_id)}</Text> : null}
            </Text>
          </View>
        </Row>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  cap: { color: colors.textMuted, fontSize: M.cap, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: M.s },
  chip: { minHeight: L ? T.btn : 48, paddingHorizontal: M.m, borderRadius: L ? T.r : M.r, alignItems: 'center', justifyContent: 'center', backgroundColor: M.raised },
  chipText: { color: colors.textStrong, fontSize: M.body, fontWeight: '700' },
  small: { minHeight: L ? T.btn : 48, paddingHorizontal: M.m, borderRadius: L ? T.r : M.r, flexDirection: 'row', gap: M.s, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neutralFill },
  goal: { flex: 1, minHeight: L ? T.btn : 64, borderRadius: L ? T.r : M.r, flexDirection: 'row', gap: M.s, alignItems: 'center', justifyContent: 'center', backgroundColor: M.raised },
  goalText: { color: colors.text, fontSize: M.body, fontWeight: '800' },
  log: { flexDirection: 'row', alignItems: 'center', gap: M.s, minHeight: 48 },
  q: { width: 32, color: colors.textMuted, fontSize: M.cap, fontWeight: '800' },
  logText: { flex: 1, color: colors.textStrong, fontSize: M.body, fontWeight: '700' },
});
