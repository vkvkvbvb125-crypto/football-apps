// 득점 기록 시트 — 득점자를 누르고, 이어서 도움 선수를 누르면 저장된다. 득점자를 한 번 더 누르면 도움 없는 골.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { colors, font, radius } from '../../../theme';
import { applyTap, OPP, type GoalDraft, type NewGoal } from '../utils/matchday';

interface Props {
  visible: boolean;
  side: string;
  label: string;
  players: { id: string; name: string }[];
  /** 고르는 사이 경기가 끝났거나 쿼터가 넘어갔다 */
  note?: string;
  onGoal: (g: NewGoal) => void;
  onClose: () => void;
}

/** 열 때마다 새로 띄운다(key) — 고르던 것이 다음 골로 넘어가지 않게 */
export function GoalSheet({ visible, side, label, players, note, onGoal, onClose }: Props) {
  const [draft, setDraft] = useState<GoalDraft | null>(null);
  const saved = useRef(false); // 화면이 닫히기 전에 두 번 눌려도 한 골만
  const save = (g: NewGoal) => {
    if (saved.current) return;
    saved.current = true;
    onGoal(g);
    onClose();
  };
  const tap = (memberId: string) => {
    const r = applyTap(draft, { memberId, side });
    if (r.goal) save(r.goal);
    else setDraft(r.draft);
  };
  const scorer = players.find((p) => p.id === draft?.scorerId);
  return (
    <Sheet visible={visible} onClose={onClose} title={`${label} 득점`}>
      {!!note && <Text style={styles.note} accessibilityRole="alert">{note}</Text>}
      <Text style={styles.hint} accessibilityLiveRegion="polite">
        {side === OPP ? '상대 팀은 점수만 기록해요.' : scorer ? `${scorer.name} 득점 · 도움을 준 선수를 고르세요.` : players.length > 0 ? '누가 넣었나요?' : '참석한 사람이 없어 점수만 기록할 수 있어요.'}
      </Text>
      {side !== OPP && players.length > 0 && (
        <View style={styles.grid}>
          {players.map((p) => {
            const on = p.id === draft?.scorerId;
            return (
              <Pressable key={p.id} onPress={() => tap(p.id)} accessibilityRole="button" aria-selected={on} accessibilityLabel={on ? `${p.name} 도움 없이 기록` : draft ? `${p.name} 도움` : `${p.name} 득점`} style={[styles.player, on && styles.on]}>
                <Text style={[styles.name, on && styles.nameOn]} numberOfLines={2}>{p.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {draft ? (
        <View style={styles.row}>
          <PrimaryButton quiet label="득점자 다시" onPress={() => setDraft(null)} style={styles.half} />
          <PrimaryButton label="도움 없음" onPress={() => save({ side, scorerId: draft.scorerId, assistId: null })} style={styles.half} />
        </View>
      ) : (
        <PrimaryButton quiet={side !== OPP} label={side === OPP ? '상대 득점 기록' : '점수만 기록'} onPress={() => save({ side, scorerId: null, assistId: null })} style={styles.only} />
      )}
      {!draft && side !== OPP && <Text style={styles.help}>득점자 없이 점수만 1점 올라가요. 자책골도 여기로 넣지만 자책골이라는 표시는 남지 않아요.</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.textBody, ...font.body, lineHeight: 24, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  player: { minHeight: 48, flexBasis: '30%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, borderRadius: radius.control, backgroundColor: colors.modalRaised, borderWidth: 1, borderColor: colors.modalRaised },
  on: { backgroundColor: colors.greenSurface, borderColor: colors.green },
  name: { color: colors.text, ...font.button, lineHeight: 24, textAlign: 'center' },
  nameOn: { color: colors.green },
  row: { flexDirection: 'row', gap: 8, marginTop: 16 },
  half: { flex: 1 },
  only: { marginTop: 16 },
  note: { color: colors.gold, ...font.sub, lineHeight: 24, marginBottom: 8 },
  help: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
