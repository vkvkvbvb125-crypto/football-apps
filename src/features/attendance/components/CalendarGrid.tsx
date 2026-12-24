// 달력 칸(.days) — 경기일은 초록 점, 오늘은 옅은 초록 원, 고른 날은 채운 초록 원. 토 파랑·일 빨강.
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const weekend = (weekday: number) => (weekday === 0 ? { color: colors.sunday } : weekday === 6 ? { color: colors.saturday } : null);
export const dateKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

interface CalendarGridProps {
  year: number;
  month: number; // 0-indexed
  selectedDate: Date | null;
  /** 경기가 있는 날 (dateKey) */
  markedDates?: Set<string>;
  /** 이 날보다 앞은 고를 수 없다 */
  minDate?: Date;
  /** 이 날보다 뒤는 고를 수 없다 */
  maxDate?: Date;
  onSelectDate: (date: Date) => void;
}

export function CalendarGrid({ year, month, selectedDate, markedDates, minDate, maxDate, onSelectDate }: CalendarGridProps) {
  const today = dateKey(new Date());
  const lead = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) =>
    i < lead || i >= lead + days ? null : new Date(year, month, i - lead + 1)
  );
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const min = minDate && new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());

  return (
    <View>
      <View style={styles.row}>
        {WEEKDAYS.map((w, i) => <Text key={w} style={[styles.weekday, weekend(i)]}>{w}</Text>)}
      </View>
      {weeks.map((week, wi) => (
        <View key={wi} style={styles.row}>
          {week.map((date, di) => {
            if (!date) return <View key={di} style={styles.cell} />;
            const key = dateKey(date);
            const on = !!selectedDate && key === dateKey(selectedDate);
            const game = !!markedDates?.has(key);
            const off = (!!min && date < min) || (!!maxDate && date > maxDate);
            return (
              <Pressable
                key={di}
                disabled={off}
                style={[styles.cell, off && styles.off]}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: off }}
                accessibilityLabel={`${month + 1}월 ${date.getDate()}일 ${WEEKDAYS[di]}요일${key === today ? ', 오늘' : ''}${game ? ', 경기 있음' : ''}`}
                onPress={() => onSelectDate(date)}
              >
                <View style={[styles.circle, key === today && styles.today, on && styles.chosen]}>
                  <Text maxFontSizeMultiplier={1.4} style={[styles.day, weekend(di), key === today && styles.todayText, on && styles.chosenText]}>{date.getDate()}</Text>
                </View>
                {game && <View style={styles.dot} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 13, lineHeight: 24, fontWeight: '500' },
  // 패키지 40 → 터치 기준 44
  cell: { flex: 1, minWidth: 0, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  today: { backgroundColor: colors.greenSurface, borderWidth: 1, borderColor: colors.green },
  chosen: { backgroundColor: colors.greenFill, borderWidth: 0 },
  day: { color: colors.text, fontSize: 15, lineHeight: 24, fontWeight: '600', ...font.num },
  todayText: { color: colors.green, fontWeight: '700' },
  chosenText: { color: colors.onGreen, fontWeight: '800' },
  dot: { position: 'absolute', bottom: 0, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.green },
});
