// 점수판(.arena) — 팀원 경기 화면 41·경기 결과 40·42 의 '유니폼 2 : 1 유니폼'과 상태 표시. 기록 화면 39 는 RecordPanel 이 같은 조각을 쓴다.
import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ForestSurface } from '../../../components/ForestSurface';
import { Text } from '../../../components/nativeText';
import { Kit } from '../../../kickday/Kit';
import { colors, font } from '../../../theme';
import { GoalScore } from './GoalScore';

export interface Side {
  key: string;
  label: string;
  /** 유니폼 글자 — 대외전은 비우고 이름을 아래에 적는다 */
  letter?: string;
  score: number;
}

export const tintOf = (i: number) => [colors.green, colors.blue, colors.gold, colors.purple, colors.danger][i % 5];

export function useScoreSize() {
  const { width } = useWindowDimensions();
  return width < 354 ? { big: 48, kit: 44 } : { big: 54, kit: 56 }; // @container(max-width:353px)
}

/** scoreKey: 경기나 기록 출처가 바뀌면 달라진다 — 불러온 점수를 새 골로 보고 축하하지 않게 */
export function Score({ side, index, scoreKey }: { side: Side; index: number; scoreKey: string }) {
  const { big } = useScoreSize();
  return <GoalScore key={`${side.key}${scoreKey}`} value={side.score} color={tintOf(index)} style={[styles.big, { fontSize: big, lineHeight: 64 }]} />;
}

export function Stamp({ label }: { label: string }) {
  return <View style={styles.stamp}><Text style={styles.stampText}>{label}</Text></View>;
}

export function ArenaTop({ stamp, info }: { stamp: string; info: string }) {
  return (
    <View style={styles.top}>
      <Stamp label={stamp} />
      <Text style={styles.info} numberOfLines={1}>{info}</Text>
    </View>
  );
}

export function ScoreBoard({ sides, scoreKey, top, children }: { sides: Side[]; scoreKey: string; top: ReactNode; children?: ReactNode }) {
  const { kit } = useScoreSize();
  const jersey = (s: Side, i: number) => (
    <View style={styles.jersey}>
      <Kit index={i} text={s.letter} size={kit} />
      {!s.letter && <Text style={styles.name} numberOfLines={1}>{s.label}</Text>}
    </View>
  );
  return (
    <ForestSurface kind="arena">
      {top}
      {sides.length === 2 ? (
        <View style={styles.pair} accessible accessibilityLiveRegion="polite" accessibilityLabel={sides.map((s) => `${s.label} ${s.score}`).join(', ')}>
          {jersey(sides[0], 0)}
          <View style={styles.numbers}>
            <Score side={sides[0]} index={0} scoreKey={scoreKey} />
            <Text style={[styles.big, styles.colon]}>:</Text>
            <Score side={sides[1]} index={1} scoreKey={scoreKey} />
          </View>
          {jersey(sides[1], 1)}
        </View>
      ) : (
        <View style={styles.many}>
          {sides.map((s, i) => (
            <View key={s.key} style={styles.one} accessible accessibilityLabel={`${s.label} ${s.score}`}>
              {jersey(s, i)}
              <Score side={s} index={i} scoreKey={scoreKey} />
            </View>
          ))}
        </View>
      )}
      {children}
    </ForestSurface>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  stamp: { backgroundColor: colors.green, borderRadius: 8, paddingHorizontal: 8 },
  stampText: { color: colors.onGreen, fontSize: 12, lineHeight: 24, fontWeight: '800', fontStyle: 'italic' },
  info: { flexShrink: 1, color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginTop: 8 },
  numbers: { flexDirection: 'row', alignItems: 'center', gap: 8, transform: [{ translateX: -4 }] }, // 기울인 숫자는 오른쪽으로 쏠려 보인다
  big: { color: colors.text, fontWeight: '800', fontStyle: 'italic', letterSpacing: -2, ...font.num },
  colon: { fontSize: 44, lineHeight: 64 },
  jersey: { alignItems: 'center', maxWidth: 80 },
  name: { color: colors.textBody, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  many: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, marginTop: 8 },
  one: { minWidth: 80, alignItems: 'center' },
});
