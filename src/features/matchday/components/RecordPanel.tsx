// 팀장 기록 화면 — Kickday 시안 39(경기 기록), 42 의 '점수 수정', 38 의 '경기 시작'. 득점·쿼터·타이머를 여기서만 바꾼다.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field } from '../../../components/Field';
import { ForestSurface } from '../../../components/ForestSurface';
import { SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { SwitchRow } from '../../../components/SwitchRow';
import { Text } from '../../../components/nativeText';
import { Kit } from '../../../kickday/Kit';
import { Icon } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { colors, font } from '../../../theme';
import { formatClock } from '../../timer/clock';
import { useSound } from '../../timer/sound';
import type { useTimer } from '../../timer/useTimer';
import { useVoice } from '../../timer/voice';
import type { GoalRow } from '../services/matchdayService';
import { useMatchdayStore } from '../stores/matchdayStore';
import { ArenaTop, Score, useScoreSize, type Side } from './Arena';
import { GoalLog, goalTitle } from './GoalLog';

export interface RecordView {
  sides: Side[];
  goals: GoalRow[];
  unlisted: Record<string, number>;
  /** 새 골이 들어갈 쿼터 */
  quarter: number;
  scoreKey: string;
  info: string;
  /** 득점 추가 시트를 연다 — 시트는 화면이 들고 있어, 고르는 사이 경기가 자동으로 끝나도 닫히지 않는다 */
  onScore: (side: Side) => void;
  nameOf: (id: string) => string;
}

function RecordArena({ v, stamp, center, children }: { v: RecordView; stamp: string; center?: ReactNode; children?: ReactNode }) {
  const { kit } = useScoreSize();
  const two = v.sides.length === 2;
  const column = (s: Side, i: number) => (
    <View key={s.key} style={two ? styles.column : styles.narrow}>
      <Kit index={i} text={s.letter} size={kit} />
      {!s.letter && <Text style={styles.name} numberOfLines={1}>{s.label}</Text>}
      <Score side={s} index={i} scoreKey={v.scoreKey} />
      <Pressable onPress={() => v.onScore(s)} accessibilityRole="button" accessibilityLabel={`${s.label} 득점 추가`} style={styles.add}>
        <Icon name="plus" size={16} color={colors.text} />
        <Text style={styles.addText}>득점</Text>
      </Pressable>
    </View>
  );
  return (
    <ForestSurface kind="arena">
      <ArenaTop stamp={stamp} info={v.info} />
      {!two && center}
      <View style={[styles.columns, !two && styles.wrap]}>
        {column(v.sides[0], 0)}
        {two && <View style={styles.center}>{center}</View>}
        {v.sides.slice(1).map((s, i) => column(s, i + 1))}
      </View>
      {children}
    </ForestSurface>
  );
}

function useRemove(v: RecordView) {
  const removeGoal = useMatchdayStore((s) => s.removeGoal);
  return (g: GoalRow) => confirmThen('득점 지우기', `${g.quarter}쿼터 ${goalTitle(g, v.sides, v.nameOf)}을 지울까요? 점수도 1점 내려가요.`, '지우기', () => void removeGoal(g.id));
}

export function RecordPanel({ v, timer, known, onFinish }: { v: RecordView; timer: ReturnType<typeof useTimer>; /** 서버나 기기에서 이전 기록을 읽었다 */ known: boolean; onFinish: () => void }) {
  const endQuarter = useMatchdayStore((s) => s.endQuarter);
  const remove = useRemove(v);
  const [timeOpen, setTimeOpen] = useState(false);
  const last = v.goals[v.goals.length - 1];
  const over = timer.left === 0;
  const nextQuarter = () => {
    const end = () => { timer.end(); void endQuarter(v.quarter); };
    if (over) end();
    else confirmThen('쿼터 종료', `${v.quarter}쿼터를 끝내고 ${v.quarter + 1}쿼터로 넘어갈까요? 남은 시간 ${formatClock(timer.left)}은 사라지고 되돌릴 수 없어요.`, '쿼터 종료', end);
  };
  return (
    <>
      <RecordArena
        v={v}
        stamp={timer.running ? 'LIVE' : over ? '쿼터 종료' : timer.fresh ? '시작 전' : '일시 정지'}
        center={
          <View style={styles.clock}>
            <Text style={styles.time} maxFontSizeMultiplier={1.2} numberOfLines={1}>{formatClock(timer.left)}</Text>
            <Text style={styles.quarter}>{v.quarter}쿼터 남은 시간</Text>
          </View>
        }
      >
        {over ? (
          <PrimaryButton icon="play" label={`${v.quarter + 1}쿼터로 넘어가기`} disabled={!known} onPress={nextQuarter} style={styles.main} />
        ) : (
          <PrimaryButton icon={timer.running ? 'pause' : 'play'} label={timer.running ? '일시 정지' : timer.fresh ? `${v.quarter}쿼터 시작` : '경기 재개'} onPress={timer.running ? timer.pause : timer.start} style={styles.main} />
        )}
      </RecordArena>
      <View style={styles.grid}>
        <PrimaryButton quiet label="득점 취소" disabled={!last} onPress={() => last && remove(last)} style={styles.half} />
        <PrimaryButton quiet label="경기 종료" onPress={onFinish} style={styles.half} />
        <PrimaryButton quiet label={`${v.quarter}쿼터 종료`} disabled={!known || over} onPress={nextQuarter} style={styles.half} />
        <PrimaryButton quiet label="시간 조정" onPress={() => setTimeOpen(true)} style={styles.half} />
      </View>
      <SoundSwitch />
      <SectionTitle title="득점 기록" />
      <GoalLog sides={v.sides} goals={v.goals} unlisted={v.unlisted} nameOf={v.nameOf} onRemove={remove} />
      <TimeSheet visible={timeOpen} onClose={() => setTimeOpen(false)} timer={timer} />
    </>
  );
}

/** 경기 중에 바로 끄기 — 항목별로는 설정에서 */
export function SoundSwitch() {
  const all = useSound((s) => s.all);
  const turn = useSound((s) => s.turn);
  const korean = useVoice((s) => s.korean);
  return <SwitchRow title="소리 안내" sub={all === false ? '꺼져 있어요. 휘슬도 음성도 나오지 않아요.' : `타이머를 쓰면 이 기기에서 ${korean === false ? '휘슬로' : '휘슬과 음성으로'} 알려요.`} value={all === true} disabled={all === null} onChange={(on) => turn('all', on)} />;
}

/** 끝난 경기의 점수 고치기 — 타이머는 없다 */
export function ScoreFix({ v, onDone }: { v: RecordView; onDone: () => void }) {
  const remove = useRemove(v);
  return (
    <>
      <RecordArena v={v} stamp="점수 수정" center={<Text style={styles.quarter}>{v.quarter}쿼터에{'\n'}기록돼요</Text>}>
        <PrimaryButton label="수정 마치기" onPress={onDone} style={styles.main} />
      </RecordArena>
      <SectionTitle title="득점 기록" />
      <GoalLog sides={v.sides} goals={v.goals} unlisted={v.unlisted} nameOf={v.nameOf} onRemove={remove} />
    </>
  );
}

function TimeSheet({ visible, onClose, timer }: { visible: boolean; onClose: () => void; timer: ReturnType<typeof useTimer> }) {
  const [text, setText] = useState<string | null>(null);
  const minutes = Number(text ?? timer.minutes);
  const ok = Number.isInteger(minutes) && minutes >= 1 && minutes <= 120;
  const close = () => { setText(null); onClose(); };
  const apply = () => {
    const go = () => { timer.reset(minutes); close(); };
    if (timer.fresh) go();
    else confirmThen('시간 처음부터', `남은 시간 ${formatClock(timer.left)}을 버리고 ${minutes}분부터 다시 셀까요? 득점 기록은 그대로예요.`, '처음부터', go);
  };
  return (
    <Sheet visible={visible} onClose={close} title="시간 조정">
      <Text style={styles.sheetTime}>{formatClock(timer.left)}</Text>
      <PrimaryButton quiet icon="plus" label="1분 추가" onPress={timer.addMinute} />
      <Text style={styles.fieldName}>쿼터 길이(분)</Text>
      <Field value={text ?? String(timer.minutes)} onChangeText={(t) => setText(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={3} accessibilityLabel="쿼터 길이(분)" error={!ok} />
      <Text style={styles.fieldHelp}>{ok ? '이번 쿼터는 처음부터 다시 세고, 다음 쿼터도 이 길이로 시작해요.' : '1분에서 120분 사이로 적어 주세요.'}</Text>
      <PrimaryButton label={`${ok ? minutes : '-'}분으로 처음부터`} disabled={!ok} onPress={apply} style={styles.apply} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  wrap: { flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  column: { flex: 1, alignItems: 'center' },
  narrow: { width: 88, alignItems: 'center' },
  center: { width: '38%', alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.textBody, fontSize: 12, lineHeight: 16, fontWeight: '600', maxWidth: '100%' },
  add: { alignSelf: 'stretch', minHeight: 48, marginTop: 8, borderRadius: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff12' },
  addText: { color: colors.text, ...font.control, lineHeight: 24 },
  clock: { alignItems: 'center', marginTop: 8 },
  time: { color: colors.text, fontSize: 28, lineHeight: 32, fontWeight: '700', letterSpacing: -1.2, ...font.num },
  quarter: { color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24, textAlign: 'center' },
  main: { marginTop: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  half: { flexBasis: '40%', flexGrow: 1, minHeight: 48 },
  sheetTime: { color: colors.text, fontSize: 40, lineHeight: 48, fontWeight: '800', letterSpacing: -2, textAlign: 'center', marginBottom: 8, ...font.num },
  fieldName: { color: colors.textBody, ...font.sub, lineHeight: 24, marginTop: 16 },
  fieldHelp: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 24 },
  apply: { marginTop: 8 },
});
