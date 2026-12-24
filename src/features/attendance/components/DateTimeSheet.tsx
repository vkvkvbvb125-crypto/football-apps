// 날짜·시각 고르기 시트 — 경기 날짜(달력), 시작 시간(휠), 직접 마감(달력 + 휠)이 같이 쓴다. 휴대폰 기본 달력·휠 대신.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Pressable } from '../../../components/Pressable';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { dayKey } from '../../../lib/kst';
import { colors, font } from '../../../theme';
import { CalendarGrid } from './CalendarGrid';
import { MonthNavigator } from './MonthNavigator';
import { TimeReel, pad } from './TimeWheelPicker';

export interface DayTime {
  /** 'YYYY-MM-DD' */
  day: string;
  /** 'HH:MM' */
  time: string;
}
const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

interface Props {
  visible: boolean;
  title: string;
  mode: 'date' | 'time' | 'both';
  value: DayTime;
  minDate?: Date;
  maxDay?: string;
  /** 고를 수 없는 값이면 이유를 돌려준다 */
  validate?: (v: DayTime) => string | null;
  /** 주면 '마감 없이 받기' 같은 비우기 버튼이 생긴다 */
  clearLabel?: string;
  onClear?: () => void;
  onConfirm: (v: DayTime) => void;
  onClose: () => void;
}

export function DateTimeSheet(props: Props) {
  // 열 때마다 지금 값에서 새로 시작한다
  const [session, setSession] = useState(0);
  useEffect(() => {
    if (props.visible) setSession((n) => n + 1);
  }, [props.visible]);
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title={props.title}>
      <Body key={session} {...props} />
    </Sheet>
  );
}

function Body({ mode, value, minDate, maxDay, validate, clearLabel, onClear, onConfirm, onClose }: Props) {
  const [draft, setDraft] = useState(value);
  const [month, setMonth] = useState(() => toDate(value.day));
  const [hour, minute] = draft.time.split(':').map(Number);
  const problem = validate?.(draft) ?? null;
  return (
    <View>
      {mode !== 'time' && (
        <>
          <MonthNavigator
            year={month.getFullYear()}
            month={month.getMonth()}
            onMove={(step) => setMonth(new Date(month.getFullYear(), month.getMonth() + step, 1))}
            onToday={() => setMonth(new Date())}
          />
          <CalendarGrid
            year={month.getFullYear()}
            month={month.getMonth()}
            selectedDate={toDate(draft.day)}
            minDate={minDate}
            maxDate={maxDay ? toDate(maxDay) : undefined}
            onSelectDate={(d) => setDraft({ ...draft, day: dayKey(d) })}
          />
        </>
      )}
      {mode !== 'date' && (
        <View style={styles.reel}>
          <TimeReel
            hour={hour}
            minute={minute}
            onHourChange={(h) => setDraft((v) => ({ ...v, time: `${pad(h)}:${v.time.slice(3)}` }))}
            onMinuteChange={(m) => setDraft((v) => ({ ...v, time: `${v.time.slice(0, 2)}:${pad(m)}` }))}
          />
        </View>
      )}
      <Text style={styles.problem} accessibilityLiveRegion="polite">{problem ?? ' '}</Text>
      <PrimaryButton
        label="확인"
        disabled={!!problem}
        onPress={() => {
          onConfirm(draft);
          onClose();
        }}
      />
      {!!clearLabel && (
        <Pressable
          onPress={() => {
            onClear?.();
            onClose();
          }}
          accessibilityRole="button"
          style={styles.clear}
        >
          <Text style={styles.clearText}>{clearLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  reel: { marginTop: 8 },
  problem: { color: colors.danger, ...font.sub, lineHeight: 24, textAlign: 'center', marginVertical: 8 },
  clear: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  clearText: { color: colors.textMuted, ...font.body, lineHeight: 24 },
});
