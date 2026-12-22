// src/features/matchday/components/GoalRecorder.tsx
// 득점 입력(GoalPad, 누르는 곳이라 카드)과 득점 기록(GoalLog, 읽는 곳이라 카드 없이 구분선 목록).
// 총무는 두 번 탭으로 기록한다: 득점자 탭 → 도움 선수 탭 (같은 선수 한 번 더 = 도움 없음). 점수는 득점 기록에서 계산해 TimerPanel 전광판에 보인다.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { alpha, colors, glass } from '../../../theme';
import { GROUP_COLOR } from '../../assignment/components/TeamSplitCard';
import { applyTap, OPP, type GoalDraft, type NewGoal } from '../utils/matchday';
import type { GoalRow } from '../services/matchdayService';

export interface SidePlayer {
  id: string;
  name: string;
  side: string;
}

export function sideLabel(side: string, external: boolean, opponentName?: string | null) {
  if (side === OPP) return opponentName || '상대';
  return external ? '우리 팀' : `${side}팀`;
}

const tintOf = (sides: string[], x: string) => (x === OPP ? colors.blue : GROUP_COLOR[sides.indexOf(x) % GROUP_COLOR.length]);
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
    <View style={s.card}>
      <Text style={[s.hint, draft && { color: colors.green }]}>
        {draft ? `${nameOf(draft.scorerId)} 득점 — 도움 선수를 탭하세요 · 같은 선수를 한 번 더 누르면 도움 없음` : '득점자를 탭하세요'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {sides.map((side) => {
          const list = players.filter((p) => p.side === side);
          return (
            <View key={side} style={s.col}>
              <Text style={[s.team, { color: tintOf(sides, side) }]}>{label(side)}</Text>
              {list.map((p) => {
                const on = draft?.scorerId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => tap(p)}
                    accessibilityRole="button"
                    accessibilityLabel={on ? `${p.name} 단독 골로 기록` : draft?.side === side ? `${p.name} 도움으로 기록` : `${p.name} 득점`}
                    style={({ pressed }) => [s.key, on && { borderColor: tintOf(sides, side), backgroundColor: alpha(tintOf(sides, side), 0.2) }, pressed && s.pressed]}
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
                style={({ pressed }) => [s.key, { borderStyle: 'dashed' }, pressed && s.pressed]}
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
    <View style={s.group}>
      {[...goals].reverse().map((g, i) => (
        <View key={g.id}>
          {i > 0 && <View style={s.logRule} />}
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
  pressed: { opacity: 0.8 },
  card: { padding: 18, gap: 14, ...glass },
  // 골 기록 목록 — 카드 하나에 줄로 묶고, 줄 사이는 이름 시작선에 맞춘 얇은 구분선
  group: { ...glass, paddingHorizontal: 18, paddingVertical: 4, overflow: 'hidden' },
  logRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: 52 },
  rule: { height: 1, backgroundColor: colors.divider },
  hint: { color: colors.textMuted, fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.3 },
  col: { flex: 1, minWidth: 130, gap: 6 },
  team: { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  key: { height: 48, borderRadius: 13, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  keyText: { color: colors.textStrong, fontSize: 15.5, fontWeight: '700' },
  cancel: { color: colors.textMuted, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: 12, textAlign: 'center' },
  log: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  q: { width: 24, color: colors.textFaint, fontSize: 13, fontWeight: '800' },
  logText: { flex: 1, color: colors.textStrong, fontSize: 15, fontWeight: '700' },
  assist: { color: colors.textMuted, fontSize: 13.5, fontWeight: '600' },
  undo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingLeft: 8 },
  undoText: { color: colors.textMuted, fontSize: 13.5, fontWeight: '700' },
});
