// 경기 당일 팀장 화면 — 시작 전(38)·기록(39)·기록 복구(43)·종료 확인. 타이머와 호루라기를 쓰는 곳은 여기뿐이다.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LoadingState } from '../../../components/EmptyState';
import { ForestSurface } from '../../../components/ForestSurface';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Pressable } from '../../../components/Pressable';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { formatClock, isFresh, leftOf } from '../../timer/clock';
import { useTimerStore } from '../../timer/timerStore';
import { useTimer } from '../../timer/useTimer';
import { useMatchdayStore } from '../stores/matchdayStore';
import { scoreLine } from '../utils/matchday';
import { RecordPanel, type RecordView } from './RecordPanel';

interface Props {
  v: RecordView;
  /** 이 경기 타이머 보관 키 */
  timerKey: string;
  minutes: number;
  /** 이전 기록을 읽었다 */
  known: boolean;
  /** 시작 전에 보여 줄 편성 화면 */
  ready: ReactNode;
  /** 시작 버튼이나 기록 화면 아래에 이어 붙일 것 (체크인) */
  extra: ReactNode;
  onFinish: () => void;
  /** 기록 화면인지 — 머리의 '팀 편성' 버튼이 이것으로 바뀐다 */
  onLive: (live: boolean) => void;
}

export function AdminDay({ v, timerKey, minutes, known, ready, extra, onFinish, onLive }: Props) {
  const timer = useTimer(timerKey, v.quarter, minutes);
  const loaded = useTimerStore((s) => s.clocks[timerKey] !== undefined);
  const saved = useTimerStore((s) => s.interrupted[timerKey]);
  const load = useTimerStore((s) => s.load);
  const answer = useTimerStore((s) => s.answer);
  const { pending, stuck } = useMatchdayStore();
  const [opened, setOpened] = useState(false);
  useEffect(() => void load(timerKey), [timerKey]);

  const live = opened || timer.used || v.goals.length > 0 || v.quarter > 1 || v.sides.some((s) => s.score > 0);
  useEffect(() => onLive(live), [live]);

  if (!loaded) return <LoadingState />;
  const resume = !!saved && known && saved.quarter === v.quarter && !isFresh(saved);
  return (
    <>
      {live ? (
        <RecordPanel v={v} timer={timer} known={known} onFinish={onFinish} />
      ) : (
        <>
          {ready}
          <PrimaryButton icon="play" label={`경기 시작 · ${timer.minutes}분`} onPress={timer.start} style={styles.cta} />
          <Pressable onPress={() => setOpened(true)} accessibilityRole="button" style={styles.sub}><Text style={styles.subText}>타이머 없이 기록하기</Text></Pressable>
        </>
      )}
      {extra}
      <Sheet visible={resume} onClose={() => answer(timerKey, false)} title="기록이 중단됐어요">
        <Text style={styles.desc}>마지막으로 저장된 점수와 시간부터 이어갈 수 있어요.</Text>
        <ForestSurface>
          <Text style={styles.eyebrow}>저장된 기록</Text>
          <Text style={styles.score}>{scoreLine(v.sides)}</Text>
          <Text style={styles.left}>{v.quarter}쿼터 · 남은 시간 {formatClock(saved ? leftOf(saved, Date.now()) : 0)}</Text>
        </ForestSurface>
        <View style={styles.facts}>
          {[
            pending > 0 ? `이 기기에만 있던 기록 ${pending}건은 연결되면 서버 기록에 더해요. 같은 기록이 두 번 들어가지는 않아요.` : '저장한 득점은 모두 들어 있어요. 다른 기기에서 넣은 골도 함께 보여요.',
            '두 기기에서 같은 골을 각각 눌렀다면 둘 다 남아요. 득점 기록에서 하나를 지워 주세요.',
            '득점자를 고르던 중에 꺼졌다면 그 골은 저장되지 않았어요.',
            saved?.endAt != null && '타이머는 앱이 꺼져 있던 시간도 흐른 것으로 셌어요.',
            stuck > 0 && `서버가 받지 않은 기록 ${stuck}건은 이 기기에만 있어요.`,
          ].filter(Boolean).map((t) => <Text key={t as string} style={styles.fact}>· {t}</Text>)}
        </View>
        <PrimaryButton label="기록 이어가기" onPress={() => answer(timerKey, true)} />
        <Pressable onPress={() => { answer(timerKey, false); onFinish(); }} accessibilityRole="button" style={styles.sub}><Text style={styles.subText}>이대로 경기 종료</Text></Pressable>
      </Sheet>
    </>
  );
}

/** 경기 종료 확인 — 되돌리기 어려워 점수와 남은 기록을 보여 주고 한 번 더 묻는다 */
export function FinishSheet({ visible, onClose, v, matchId, onDone }: { visible: boolean; onClose: () => void; v: RecordView; matchId: string; onDone: () => void }) {
  const updateMatchStatus = useAttendanceStore((s) => s.updateMatchStatus);
  const pending = useMatchdayStore((s) => s.pending);
  const [error, setError] = useState<string | null>(null);
  const lock = useLock();
  const close = () => { setError(null); onClose(); };
  const finish = () => lock.run('finish', async () => {
    setError(null);
    if (await updateMatchStatus(matchId, 'completed')) { close(); onDone(); }
    else setError(useAttendanceStore.getState().error ?? '경기를 끝내지 못했어요. 다시 시도해 주세요.');
  });
  return (
    <Sheet visible={visible} onClose={close} title="경기를 종료할까요?">
      <Text style={styles.finishScore}>{scoreLine(v.sides)}</Text>
      <Text style={styles.desc}>종료하면 다시 경기 중으로 돌릴 수 없어요. 점수는 종료한 뒤에도 고칠 수 있어요.</Text>
      {pending > 0 && <Text style={styles.warn}>{`아직 서버에 못 올린 기록이 ${pending}건 있어요. 종료해도 이 기기에 남아 있다가 연결되면 올라가요.`}</Text>}
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      <PrimaryButton label="결과 확정" loading={lock.busy('finish')} loadingLabel="저장하는 중" onPress={finish} style={styles.cta} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  cta: { marginTop: 16 },
  sub: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  subText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  desc: { color: colors.textBody, ...font.body, lineHeight: 24, marginBottom: 16 },
  eyebrow: { color: colors.iconTile, fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 1.2 },
  score: { marginTop: 8, color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6, ...font.num },
  left: { marginTop: 8, color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  facts: { marginVertical: 16, gap: 8 },
  fact: { color: colors.textMuted, ...font.sub, lineHeight: 16 },
  finishScore: { color: colors.text, fontSize: 24, lineHeight: 32, fontWeight: '800', letterSpacing: -1, marginBottom: 8, ...font.num },
  warn: { color: colors.gold, ...font.sub, lineHeight: 24 },
  error: { color: colors.danger, ...font.sub, lineHeight: 24, marginTop: 8 },
});
