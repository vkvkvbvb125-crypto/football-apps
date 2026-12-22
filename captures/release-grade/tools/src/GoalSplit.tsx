// 득점 입력(카드)과 득점 기록(카드 없음)으로 나눈 GoalRecorder 시안. 두 번 탭 규칙은 applyTap 그대로.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { alpha, colors } from '../../../theme';
import { Rule, TEAM } from '../../../mock/ui';
import { applyTap, OPP, type GoalDraft, type NewGoal } from '../utils/matchday';
import type { GoalRow } from '../services/matchdayService';
import { sideLabel, type SidePlayer } from './GoalRecorder';

const tintOf = (sides: string[], x: string) => (x === OPP ? colors.blue : TEAM[sides.indexOf(x) % TEAM.length]);
type NameOf = (id: string | null) => string;

export function GoalPad({ sides, players, opponentName, nameOf, onGoal }: { sides: string[]; players: SidePlayer[]; opponentName?: string | null; nameOf: NameOf; onGoal: (g: NewGoal) => void }) {
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const label = (x: string) => sideLabel(x, sides.includes(OPP), opponentName);
  const tap = (p: SidePlayer) => {
    const r = applyTap(draft, { memberId: p.id, side: p.side });
    setDraft(r.draft);
    if (r.goal) onGoal(r.goal);
  };
  return (
    <View style={{ gap: 12 }}>
      <Text style={[s.hint, draft && { color: colors.green }]}>
        {draft ? `${nameOf(draft.scorerId)} 득점 — 도움 선수를 탭하세요 · 같은 선수를 한 번 더 누르면 도움 없음` : '득점자 → 도움 순서로 두 번 탭'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {sides.map((side) => {
          const list = players.filter((p) => p.side === side);
          return (
            <View key={side} style={s.col}>
              {list.map((p) => {
                const on = draft?.scorerId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => tap(p)}
                    accessibilityRole="button"
                    accessibilityLabel={on ? `${p.name} 단독 골로 기록` : draft?.side === side ? `${p.name} 도움으로 기록` : `${p.name} 득점`}
                    style={[s.key, on && { borderColor: tintOf(sides, side), backgroundColor: alpha(tintOf(sides, side), 0.2) }]}
                  >
                    {on && <Ionicons name="football" size={14} color={tintOf(sides, side)} />}
                    <Text style={s.keyText}>{p.name}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => { setDraft(null); onGoal({ side, scorerId: null, assistId: null }); }}
                accessibilityRole="button"
                accessibilityLabel={`${label(side)} 득점 추가`}
                style={[s.key, { borderStyle: 'dashed' }]}
              >
                <Ionicons name="add" size={15} color={colors.textMuted} />
                <Text style={[s.keyText, { color: colors.textMuted }]}>{side === OPP || list.length === 0 ? '득점' : '기타'}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      {draft && <Pressable onPress={() => setDraft(null)}><Text style={s.cancel}>선택 취소</Text></Pressable>}
    </View>
  );
}

export function GoalLog({ sides, goals, isAdmin, opponentName, nameOf, onUndo }: { sides: string[]; goals: GoalRow[]; isAdmin: boolean; opponentName?: string | null; nameOf: NameOf; onUndo: (id: string) => void }) {
  const label = (x: string) => sideLabel(x, sides.includes(OPP), opponentName);
  if (goals.length === 0) return null;
  return (
    <View>
      {[...goals].reverse().map((g, i) => (
        <View key={g.id}>
          {i > 0 && <Rule />}
          <View style={s.log}>
            <Text style={s.q}>{g.quarter}Q</Text>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tintOf(sides, g.side) }} />
            <Text style={s.logText} numberOfLines={1}>
              {g.scorer_id || g.scorer_guest ? `${g.scorer_guest ?? nameOf(g.scorer_id)}${g.own_goal ? ' (자책골)' : ''}` : g.side === OPP ? label(OPP) : `${label(g.side)} 득점`}
              {g.assist_id || g.assist_guest ? <Text style={s.assist}>  도움 {g.assist_guest ?? nameOf(g.assist_id)}</Text> : null}
            </Text>
            {isAdmin && i === 0 && (
              <Pressable onPress={() => onUndo(g.id)} accessibilityRole="button" accessibilityLabel="마지막 골 되돌리기" style={s.undo}>
                <Ionicons name="arrow-undo-outline" size={15} color={colors.textMuted} />
                <Text style={s.undoText}>되돌리기</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  hint: { color: colors.textBody, fontSize: 14, lineHeight: 19, fontWeight: '700', textAlign: 'center' },
  col: { flex: 1, minWidth: 130, gap: 6 },
  key: { height: 46, borderRadius: 13, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  keyText: { color: colors.textStrong, fontSize: 15.5, fontWeight: '700' },
  cancel: { color: colors.textMuted, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 12, textAlign: 'center' },
  log: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  q: { width: 24, color: colors.textFaint, fontSize: 13, fontWeight: '800' },
  logText: { flex: 1, color: colors.textStrong, fontSize: 15, fontWeight: '700' },
  assist: { color: colors.textMuted, fontSize: 13.5, fontWeight: '600' },
  undo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingLeft: 8 },
  undoText: { color: colors.textMuted, fontSize: 13.5, fontWeight: '700' },
});
