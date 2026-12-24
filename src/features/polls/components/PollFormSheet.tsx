// 팀 투표 만들기 시트 — Kickday 시안 61. 한 사람이 하나만 고르는 투표다(복수 선택은 저장할 곳이 없다: 계획 문서 §4).
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field, FieldButton, FieldLabel } from '../../../components/Field';
import { IconButton } from '../../../components/IconButton';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Segmented } from '../../../components/Segmented';
import { Sheet } from '../../../components/Sheet';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { DAY_MS, dayKey, kstDate } from '../../../lib/kst';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { DateTimeSheet, type DayTime } from '../../attendance/components/DateTimeSheet';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { usePollsStore } from '../stores/pollsStore';

const MAX = 6;
interface Props { visible: boolean; onClose: () => void }

export function PollFormSheet(props: Props) {
  const [session, setSession] = useState(0);
  const dirty = useRef(false);
  useEffect(() => {
    dirty.current = false;
    if (props.visible) setSession((n) => n + 1); // 열 때마다 새로 시작한다
  }, [props.visible]);
  const close = () => (dirty.current ? confirmThen('작성 그만두기', '쓰던 내용이 사라져요. 그만둘까요?', '그만두기', props.onClose) : props.onClose());
  return (
    <Sheet visible={props.visible} onClose={close} title="팀 투표 만들기">
      <Body key={session} onClose={props.onClose} setDirty={(on) => { dirty.current = on; }} />
    </Sheet>
  );
}

function Body({ onClose, setDirty }: { onClose: () => void; setDirty: (on: boolean) => void }) {
  const createPoll = usePollsStore((s) => s.createPoll);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [until, setUntil] = useState<DayTime | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const lock = useLock();
  const saving = lock.busy('save');
  useEffect(() => setDirty(!!question || options.some(Boolean)), [question, options]);
  const past = (v: DayTime) => (kstDate(v.day, v.time).getTime() <= Date.now() ? '지금보다 뒤로 골라 주세요' : null);
  const when = until && matchWhen(kstDate(until.day, until.time).toISOString());

  const submit = () => {
    const filled = options.map((o) => o.trim()).filter(Boolean);
    const problem = !question.trim() ? '질문을 입력해 주세요.' : filled.length < 2 ? '선택지를 두 개 이상 적어 주세요.' : new Set(filled).size < filled.length ? '같은 선택지가 있어요. 다르게 적어 주세요.' : until && past(until) ? '마감이 이미 지났어요. 다시 골라 주세요.' : '';
    if (problem) return setError(problem);
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    return lock.run('save', async () => {
      setError('');
      try {
        await createPoll({ question: question.trim(), options: filled, deadline: until && kstDate(until.day, until.time).toISOString() });
        if (!isActiveTeam(teamId)) return;
        onClose();
        showToast({ message: '투표를 만들었어요' });
      } catch (e) {
        if (isActiveTeam(teamId)) setError(errorText(e, '투표를 만들지 못했어요. 쓴 내용은 그대로 있으니 다시 눌러 주세요'));
      }
    });
  };

  return (
    <>
      <FieldLabel>질문</FieldLabel>
      <Field value={question} onChangeText={setQuestion} editable={!saving} maxLength={80} placeholder="예: 다음 주 몇 시가 좋으세요?" accessibilityLabel="질문" containerStyle={styles.dark} />
      {options.map((o, i) => (
        <View key={i}>
          <FieldLabel>{`선택지 ${i + 1}`}</FieldLabel>
          <Field
            value={o}
            onChangeText={(t) => setOptions((v) => v.map((x, k) => (k === i ? t : x)))}
            editable={!saving}
            maxLength={40}
            placeholder={['예: 토요일 오후 8시', '예: 일요일 오전 9시'][i] ?? '선택지'}
            accessibilityLabel={`선택지 ${i + 1}`}
            containerStyle={styles.dark}
            right={options.length > 2 ? <IconButton icon="x" label={`선택지 ${i + 1} 빼기`} onPress={() => !saving && setOptions((v) => v.filter((_, k) => k !== i))} /> : undefined}
          />
        </View>
      ))}
      {options.length < MAX && (
        <Pressable onPress={() => setOptions((v) => [...v, ''])} disabled={saving} accessibilityRole="button" style={styles.add}>
          <Icon name="plus" size={16} color={colors.textBody} />
          <Text style={styles.addText}>선택지 추가</Text>
        </Pressable>
      )}
      <FieldLabel>마감</FieldLabel>
      <Segmented options={[{ key: 'none', label: '마감 없음' }, { key: 'set', label: '직접 설정' }]} value={until ? 'set' : 'none'} onChange={(k) => (k === 'none' ? setUntil(null) : setPicking(true))} accessibilityLabel="마감" style={styles.dark} />
      {when && <FieldButton label="마감 시각" value={`${when.date} ${when.time}`} onPress={() => setPicking(true)} style={styles.until} />}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <PrimaryButton label="투표 만들기" loading={saving} loadingLabel="만드는 중" onPress={submit} style={styles.main} />
      <DateTimeSheet visible={picking} title="투표 마감" mode="both" value={until ?? { day: dayKey(new Date(Date.now() + DAY_MS)), time: '21:00' }} minDate={new Date()} validate={past} onClose={() => setPicking(false)} onConfirm={(v) => { setUntil(v); setError(''); setPicking(false); }} />
    </>
  );
}

const styles = StyleSheet.create({
  dark: { backgroundColor: colors.bgRoot },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48, marginTop: 8 },
  addText: { color: colors.textBody, ...font.body, lineHeight: 24 },
  until: { marginTop: 8, backgroundColor: colors.bgRoot },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  main: { marginTop: 24 },
});
