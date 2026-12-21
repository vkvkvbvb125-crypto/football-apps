// src/features/matchday/components/GoalRecorder.tsx
// 스코어 + 득점 기록. 총무는 두 번 탭으로 기록한다: 득점자 탭 → 도움 선수 탭 (같은 선수 한 번 더 = 도움 없음).
// 예전 ScoreboardPanel(+/- 버튼, 저장 안 됨)을 대신한다. 점수는 득점 기록에서 계산.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { glass, colors, radius, alpha } from '../../../theme';
import { GROUP_COLOR } from '../../assignment/components/TeamSplitCard';
import { GoalScore } from './GoalScore';
import { applyTap, OPP, type GoalDraft, type NewGoal } from '../utils/matchday';
import type { GoalRow } from '../services/matchdayService';

export interface SidePlayer {
  id: string;
  name: string;
  side: string;
}

interface Props {
  sides: string[];
  score: Record<string, number>;
  /** 경기나 기록 출처가 바뀌면 값이 달라진다 — 불러온 점수를 새 골로 보고 축하하지 않게 */
  scoreKey: string;
  players: SidePlayer[];
  goals: GoalRow[];
  quarter: number;
  isAdmin: boolean;
  opponentName?: string | null;
  nameOf: (id: string | null) => string;
  onGoal: (goal: NewGoal) => void;
  onUndo: (goalId: string) => void;
}

export function sideLabel(side: string, external: boolean, opponentName?: string | null) {
  if (side === OPP) return opponentName || '상대';
  return external ? '우리 팀' : `${side}팀`;
}

export function GoalRecorder({ sides, score, scoreKey, players, goals, quarter, isAdmin, opponentName, nameOf, onGoal, onUndo }: Props) {
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const external = sides.includes(OPP);
  const tint = (side: string) => (side === OPP ? colors.blue : GROUP_COLOR[sides.indexOf(side) % GROUP_COLOR.length]);
  const label = (side: string) => sideLabel(side, external, opponentName);

  const tap = (p: SidePlayer) => {
    const r = applyTap(draft, { memberId: p.id, side: p.side });
    setDraft(r.draft);
    if (r.goal) onGoal(r.goal);
  };

  const hint = draft
    ? `${nameOf(draft.scorerId)} 득점 — 도움 선수를 탭하세요 · 같은 선수를 한 번 더 누르면 도움 없음`
    : '득점자를 탭하세요';
  const recent = [...goals].reverse();

  return (
    <View style={styles.card}>
      <View style={styles.board}>
        {sides.map((s, i) => (
          <View key={s} style={styles.boardCol}>
            {i > 0 && <Text style={styles.colon}>:</Text>}
            <View style={styles.boardSide}>
              <Text style={[styles.sideName, { color: tint(s) }]} numberOfLines={1}>{label(s)}</Text>
              <GoalScore key={scoreKey} value={score[s] ?? 0} color={tint(s)} style={styles.score} />
            </View>
          </View>
        ))}
      </View>
      <Text style={styles.quarter}>{quarter}쿼터 진행 중</Text>

      {isAdmin && (
        <>
          <Text style={[styles.hint, draft && { color: colors.green }]}>{hint}</Text>
          {sides.map((s) => {
            const list = players.filter((p) => p.side === s);
            return (
              <View key={s} style={styles.sideBlock}>
                <Text style={[styles.sideHead, { color: tint(s) }]}>{label(s)}</Text>
                <View style={styles.chips}>
                  {list.map((p) => {
                    const on = draft?.scorerId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => tap(p)}
                        accessibilityRole="button"
                        accessibilityLabel={on ? `${p.name} 단독 골로 기록` : draft?.side === s ? `${p.name} 도움으로 기록` : `${p.name} 득점`}
                        style={({ pressed }) => [styles.chip, on && { backgroundColor: alpha(tint(s), 0.2), borderColor: tint(s) }, pressed && styles.pressed]}
                      >
                        {on && <Ionicons name="football" size={13} color={tint(s)} />}
                        <Text style={styles.chipText}>{p.name}</Text>
                      </Pressable>
                    );
                  })}
                  {/* 상대 득점·팀 분배 전·게스트 득점: 득점자 없이 한 점 */}
                  <Pressable
                    onPress={() => {
                      setDraft(null);
                      onGoal({ side: s, scorerId: null, assistId: null });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${label(s)} 득점 추가`}
                    style={({ pressed }) => [styles.chip, styles.plusChip, pressed && styles.pressed]}
                  >
                    <Ionicons name="add" size={14} color={colors.textMuted} />
                    <Text style={styles.plusText}>{s === OPP || list.length === 0 ? '득점' : '기타'}</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          {draft && (
            <Pressable onPress={() => setDraft(null)} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
              <Text style={styles.cancelText}>선택 취소</Text>
            </Pressable>
          )}
        </>
      )}

      {recent.length > 0 && (
        <View style={styles.log}>
          {recent.map((g, i) => (
            <View key={g.id} style={styles.logRow}>
              <Text style={styles.logQ}>{g.quarter}Q</Text>
              <View style={[styles.dot, { backgroundColor: tint(g.side) }]} />
              <Text style={styles.logText} numberOfLines={1}>
                {g.scorer_id || g.scorer_guest ? `${g.scorer_guest ?? nameOf(g.scorer_id)}${g.own_goal ? ' (자책골)' : ''}` : g.side === OPP ? label(OPP) : `${label(g.side)} 득점`}
                {g.assist_id || g.assist_guest ? <Text style={styles.logAssist}>  도움 {g.assist_guest ?? nameOf(g.assist_id)}</Text> : null}
              </Text>
              {isAdmin && i === 0 && (
                <Pressable onPress={() => onUndo(g.id)} accessibilityRole="button" accessibilityLabel="마지막 골 되돌리기" style={styles.undo}>
                  <Ionicons name="arrow-undo-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.undoText}>되돌리기</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  card: { ...glass, borderRadius: radius.hero, padding: 18, gap: 12 },
  board: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  boardCol: { flexDirection: 'row', alignItems: 'flex-end', flexShrink: 1 },
  boardSide: { alignItems: 'center', minWidth: 72, paddingHorizontal: 6 },
  colon: { color: colors.textMuted, fontSize: 34, fontWeight: '800', marginBottom: 8 },
  sideName: { fontSize: 13, fontWeight: '800' },
  score: { color: colors.text, fontSize: 48, lineHeight: 54, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  quarter: { color: colors.textDim, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: 12.5, fontWeight: '700' },
  sideBlock: { gap: 6 },
  sideHead: { fontSize: 12, fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 12, borderRadius: 12,
    backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl,
  },
  chipText: { color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  plusChip: { borderStyle: 'dashed' },
  plusText: { color: colors.textMuted, fontSize: 12.5, fontWeight: '700' },
  cancel: { alignSelf: 'flex-start', paddingVertical: 6 },
  cancelText: { color: colors.textMuted, fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
  log: { gap: 6, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 10 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  logQ: { color: colors.textFaint, fontSize: 11, fontWeight: '800', width: 22 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  logText: { flex: 1, color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  logAssist: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  undo: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 8 },
  undoText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
});
