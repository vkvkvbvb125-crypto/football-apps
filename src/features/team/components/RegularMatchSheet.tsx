// 정기 경기 시트 — 요일·시작 시간·정원. 여기서 정한 값으로 매주 반복 경기를 바로 만들 수 있다.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field, FieldButton, FieldLabel } from '../../../components/Field';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { dayKey } from '../../../lib/kst';
import { colors, font } from '../../../theme';
import { DateTimeSheet } from '../../attendance/components/DateTimeSheet';

/** days: 0=월 … 6=일 (team_settings.default_weekdays 와 같다) */
export interface Regular { days: number[]; time: string | null; capacity: number }
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

export const regularLabel = (r: Regular) => (r.days.length ? `매주 ${r.days.map((d) => DAYS[d]).join('·')}요일${r.time ? ` ${r.time}` : ''} · ${r.capacity}명` : '아직 정하지 않았어요');

/** 오늘 다음으로 오는 가장 가까운 정기 경기 날 */
export function nextDay(days: number[], from = new Date()): string {
  const day = [1, 2, 3, 4, 5, 6, 7].map((n) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + n)).find((d) => days.includes((d.getDay() + 6) % 7));
  return dayKey(day ?? from);
}

interface Props {
  visible: boolean;
  value: Regular;
  onClose: () => void;
  onChange: (v: Regular) => void;
  onCreate: (params: { date: string; time: string; capacity: number; repeat: true }) => void;
}

export function RegularMatchSheet(props: Props) {
  // 열 때마다 지금 값에서 새로 시작한다
  const [session, setSession] = useState(0);
  useEffect(() => { if (props.visible) setSession((n) => n + 1); }, [props.visible]);
  return <Sheet visible={props.visible} onClose={props.onClose} title="정기 경기"><Body key={session} {...props} /></Sheet>;
}

function Body({ value, onChange, onCreate }: Props) {
  const [days, setDays] = useState(value.days);
  const [time, setTime] = useState(value.time);
  const [capacity, setCapacity] = useState(String(value.capacity));
  const [clock, setClock] = useState(false);
  const [error, setError] = useState('');
  const toggle = (d: number) => setDays((v) => (v.includes(d) ? v.filter((x) => x !== d) : [...v, d].sort((a, b) => a - b)));
  const use = (then: (v: Regular) => void) => {
    const n = Number(capacity);
    if (n < 2 || n > 99) return setError('정원은 2명부터 99명까지 적어 주세요.');
    if (days.length > 0 && !time) return setError('시작 시간을 골라 주세요.');
    then({ days, time, capacity: n });
  };
  return (
    <>
      <FieldLabel>요일</FieldLabel>
      <View style={styles.days}>
        {DAYS.map((d, i) => {
          const on = days.includes(i);
          return (
            <Pressable key={d} onPress={() => toggle(i)} accessibilityRole="checkbox" accessibilityLabel={`${d}요일`} aria-checked={on} style={[styles.day, on && styles.dayOn]}>
              <Text style={[styles.dayText, on && styles.dayTextOn]}>{d}</Text>
            </Pressable>
          );
        })}
      </View>
      <FieldLabel>시작 시간</FieldLabel>
      <FieldButton label="시작 시간" value={time ?? '시간을 골라 주세요'} onPress={() => setClock(true)} />
      <FieldLabel>정원 (명)</FieldLabel>
      <Field value={capacity} onChangeText={(t) => setCapacity(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={2} accessibilityLabel="정원 (명)" style={font.num} />
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <PrimaryButton label="이대로 정하기" onPress={() => use(onChange)} style={styles.main} />
      {days.length > 0 && <PrimaryButton quiet icon="calendar-plus" label="이 시간으로 경기 만들기" onPress={() => use((v) => onCreate({ date: nextDay(v.days), time: v.time!, capacity: v.capacity, repeat: true }))} style={styles.second} />}
      <DateTimeSheet visible={clock} title="시작 시간" mode="time" value={{ day: dayKey(new Date()), time: time ?? '20:00' }} onClose={() => setClock(false)} onConfirm={(v) => { setTime(v.time); setError(''); setClock(false); }} />
    </>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 48, borderRadius: 12, backgroundColor: colors.bgRoot },
  dayOn: { backgroundColor: colors.green },
  dayText: { color: colors.textBody, ...font.body, lineHeight: 24, fontWeight: '700' },
  dayTextOn: { color: colors.onGreen },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  main: { marginTop: 24 },
  second: { marginTop: 8 },
});
