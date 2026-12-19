// src/features/attendance/components/CalendarGrid.tsx
// 캘린더는 경기 유무 점(dot)만 표시한다 — 날씨는 MatchWeatherBlock에서만 다룬다
// (예전엔 날짜 칸에 날씨 이모지 틴트 + 애니메이션을 넣었었는데, 리디자인에서 캘린더와
// 날씨 표시를 분리하기로 하면서 뺐다).
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { alpha, colors } from '../../../theme';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

interface CalendarGridProps {
  year: number;
  month: number; // 0-indexed
  selectedDate: Date | null;
  showCount?: boolean;
  markedDates: Set<string>; // 'YYYY-MM-DD' keys that have a match
  onSelectDate: (date: Date) => void;
}

function dateKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function CalendarGrid({ year, month, selectedDate, markedDates, showCount, onSelectDate }: CalendarGridProps) {
  const firstDayOfMonth = new Date(year, month, 1);
  const startWeekday = firstDayOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const today = new Date();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const matchDays = cells.filter((day) => day && markedDates.has(dateKey(day))).length;
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <View style={styles.container}>
      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((w, i) => (
          <Text
            key={w}
            style={[styles.weekdayText, i === 0 && styles.weekdayTextSunday, i === 6 && styles.weekdayTextSaturday]}
          >
            {w}
          </Text>
        ))}
      </View>

      {weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((date, di) => {
            if (!date) return <View key={di} style={styles.cell} />;

            const isSelected = !!selectedDate && dateKey(date) === dateKey(selectedDate);
            const isToday = dateKey(date) === dateKey(today);
            const hasMatch = markedDates.has(dateKey(date));
            const weekday = date.getDay();

            return (
              <Pressable
                key={di}
                style={({ pressed }) => [styles.cell, pressed && { opacity: 0.65 }]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${date.getMonth() + 1}월 ${date.getDate()}일${isToday ? ", 오늘" : ""}${hasMatch ? ", 경기 예정" : ""}`}
                onPress={() => onSelectDate(date)}
              >
                <View style={[styles.dayCircle, isSelected && styles.dayCircleSelected]}>
                  <Text
                    style={[
                      styles.dayText,
                      weekday === 0 && styles.dayTextSunday,
                      weekday === 6 && styles.dayTextSaturday,
                      hasMatch && styles.dayTextMatch,
                      isToday && styles.dayTextToday,
                      isSelected && styles.dayTextSelected,
                    ]}
                  >
                    {date.getDate()}
                  </Text>
                </View>
                {hasMatch && <View style={styles.dot} />}
              </Pressable>
            );
          })}
        </View>
      ))}

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={styles.legendDot} />
          <Text style={styles.legendText}>경기일</Text>
          {showCount && <Text style={styles.matchCount}>{month + 1}월 총 {matchDays}일</Text>}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 4,
    paddingVertical: 16,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    color: colors.textBody,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
  },
  weekdayTextSunday: {
    color: colors.danger,
  },
  weekdayTextSaturday: {
    color: colors.blue,
  },
  weekRow: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayTextMatch: { fontWeight: '800' },
  dayTextSelected: { color: colors.bgRoot, fontWeight: '800' },
  // 선택일: 초록 원 + 글로우
  dayCircleSelected: {
    backgroundColor: colors.green,
    borderWidth: 1,
    borderColor: colors.green,
    shadowColor: colors.green,
    shadowOpacity: 0.7,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  dayText: {
    color: colors.text,
    fontSize: 17,
  },
  dayTextSunday: {
    color: colors.danger,
  },
  dayTextSaturday: {
    color: colors.blue,
  },
  dayTextToday: {
    color: colors.green,
    fontWeight: '700',
  },
  // 경기일: 앰버 점
  dot: {
    position: 'absolute',
    bottom: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.amber,
    shadowColor: colors.amber,
    shadowOpacity: 0.6,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: alpha(colors.text, 0.06),
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.amber,
  },
  matchCount: { color: colors.textStrong, fontSize: 13, fontWeight: '800', marginLeft: 8 },
  legendText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
