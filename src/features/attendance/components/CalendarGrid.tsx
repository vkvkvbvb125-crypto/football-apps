// src/features/attendance/components/CalendarGrid.tsx
// 캘린더는 경기 유무 점(dot)만 표시한다 — 날씨는 MatchWeatherBlock에서만 다룬다
// (예전엔 날짜 칸에 날씨 이모지 틴트 + 애니메이션을 넣었었는데, 리디자인에서 캘린더와
// 날씨 표시를 분리하기로 하면서 뺐다).
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors } from '../../../theme';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

interface CalendarGridProps {
  year: number;
  month: number; // 0-indexed
  selectedDate: Date | null;
  markedDates: Set<string>; // 'YYYY-MM-DD' keys that have a match
  onSelectDate: (date: Date) => void;
}

function dateKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function CalendarGrid({ year, month, selectedDate, markedDates, onSelectDate }: CalendarGridProps) {
  const firstDayOfMonth = new Date(year, month, 1);
  const startWeekday = firstDayOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const today = new Date();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);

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

      {/* '경기일 · 12월 총 N일' 범례 줄은 뺐다 — 점이 이미 경기일이고, 경기 수는 아래 '이후 일정' 머리에 있다. 줄인 높이만큼 투표 버튼이 탭 바 위로 올라온다 */}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 4,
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
    marginBottom: 16,
  },
  // 주말: 토 파랑·일 빨강 (CEO 지시 2026-12-23). 대비는 check-chip-contrast
  weekdayTextSunday: {
    color: colors.sunday,
  },
  weekdayTextSaturday: {
    color: colors.saturday,
  },
  weekRow: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  dayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayTextMatch: { fontWeight: '700' },
  // 선택일은 초록 원이 표시 — 글자 색은 그대로 둬 토·일·오늘 색이 선택돼도 남는다
  dayTextSelected: { fontWeight: '800' },
  // 선택일: 초록 테두리 원 — 채운 초록은 화면의 주 버튼(참석)에만 남긴다
  dayCircleSelected: {
    borderWidth: 2,
    borderColor: colors.green,
  },
  dayText: {
    color: colors.text,
    fontSize: 17,
  },
  dayTextSunday: {
    color: colors.sunday,
  },
  dayTextSaturday: {
    color: colors.saturday,
  },
  dayTextToday: {
    color: colors.green,
    fontWeight: '700',
  },
  // 경기일: 초록 점 — 선택일 원과 붙지 않게 원 아래 2px 띄운다
  dot: {
    position: 'absolute',
    bottom: 0,
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.green,
  },
});
