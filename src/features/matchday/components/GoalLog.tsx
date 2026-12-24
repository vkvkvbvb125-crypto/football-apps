// 득점 기록 목록(시안 39 아래) — 새 골이 위로. 팀장은 잘못 넣은 골을 골라 지울 수 있다.
import { StyleSheet, View } from 'react-native';
import { IconButton } from '../../../components/IconButton';
import { ListGroup } from '../../../components/ListGroup';
import { Text } from '../../../components/nativeText';
import { Kit } from '../../../kickday/Kit';
import { colors, font } from '../../../theme';
import type { GoalRow } from '../services/matchdayService';
import { OPP, runningScores } from '../utils/matchday';
import type { Side } from './Arena';

export function goalTitle(g: GoalRow, sides: Side[], nameOf: (id: string) => string) {
  const who = g.scorer_guest ?? (g.scorer_id ? nameOf(g.scorer_id) : null);
  if (who) return `${who} ${g.own_goal ? '자책골' : '득점'}`;
  return `${sides.find((s) => s.key === g.side)?.label ?? g.side} 득점`;
}

export function GoalLog({ sides, goals, unlisted, nameOf, onRemove }: { sides: Side[]; goals: GoalRow[]; unlisted: Record<string, number>; nameOf: (id: string) => string; onRemove?: (g: GoalRow) => void }) {
  const extra = sides.reduce((n, s) => n + Math.max(0, unlisted[s.key] ?? 0), 0);
  const scores = sides.length === 2 && extra === 0 ? runningScores(goals, sides.map((s) => s.key)) : null;
  return (
    <ListGroup>
      {goals.map((g, i) => {
        const at = sides.findIndex((s) => s.key === g.side);
        const assist = g.assist_guest ?? (g.assist_id ? nameOf(g.assist_id) : null);
        const title = goalTitle(g, sides, nameOf);
        return (
          <View key={g.id} style={styles.row}>
            <Kit index={Math.max(0, at)} text={g.side === OPP ? undefined : sides[at]?.letter} size={40} />
            <View style={styles.body}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.sub}>{g.quarter}쿼터{assist ? ` · 도움 ${assist}` : ''}</Text>
            </View>
            {scores && <Text style={styles.score}>{scores[i]}</Text>}
            {onRemove && <IconButton bare icon="x" label={`${title} 지우기`} onPress={() => onRemove(g)} />}
          </View>
        );
      }).reverse()}
      {extra > 0 && <Text style={styles.extra}>득점자 없이 점수만 적은 골이 {extra}개 더 있어요.</Text>}
      {goals.length === 0 && extra === 0 && <Text style={styles.extra}>아직 득점 기록이 없어요.</Text>}
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 8 },
  body: { flex: 1, minWidth: 0 },
  title: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  sub: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16, ...font.num },
  score: { color: colors.text, ...font.cardTitle, ...font.num, lineHeight: 24 },
  extra: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center', paddingVertical: 16 },
});
