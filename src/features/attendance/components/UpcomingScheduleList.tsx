// src/features/attendance/components/UpcomingScheduleList.tsx — "이후 일정" 목록
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { EmptyState } from '../../../components/EmptyState';
import { colors } from '../../../theme';
import { formatTime } from '../../../lib/format';
import { ScheduleRow, resolveBadge } from './ScheduleRow';
import { toMatchWeatherBlockData } from './MatchWeatherBlock';
import { resolveCapacity } from '../utils/capacity';
import { dateKey } from '../utils/schedule';
import type { MatchWeather } from '../services/weatherService';
import type { MatchWithVotes } from '../services/attendanceService';

interface Props {
  matches: MatchWithVotes[];
  memberCount: number;
  membershipId: string;
  weatherById: Record<string, MatchWeather>;
  selectedDate: Date;
  onSelect: (date: Date) => void;
}

export function UpcomingScheduleList({ matches, memberCount, membershipId, weatherById, selectedDate, onSelect }: Props) {
  return (
    <View style={styles.scheduleSection}>
      <View style={styles.scheduleHead}>
        <Text style={styles.scheduleTitle}>이후 일정</Text>
        <Text style={styles.scheduleCount}>{matches.length}경기</Text>
      </View>

      {matches.length === 0 ? (
        <EmptyState
          emoji="🗓️"
          title="아직 등록된 경기가 없어요"
          subtitle="홈 화면의 경기 만들기 버튼으로 새 경기를 만들어보세요"
        />
      ) : (
        matches.map((match) => {
          const cap = resolveCapacity(match.votes, match.capacity, memberCount, membershipId);
          const badge = resolveBadge({
            confirmed: cap.attendCount,
            capacity: match.capacity,
            voteDeadline: match.vote_deadline,
            status: match.status,
          });
          const d = new Date(match.match_date);
          const blockWeather = toMatchWeatherBlockData(weatherById[match.id] ?? null);
          const subLabel = !match.location
            ? '장소 미정 · 투표 먼저 진행'
            : blockWeather
              ? `${match.location} · ${blockWeather.stateText} ${blockWeather.temp}`
              : match.location;

          return (
            <ScheduleRow
              key={match.id}
              monthLabel={`${d.getMonth() + 1}월`}
              dayLabel={String(d.getDate())}
              dowLabel={d.toLocaleDateString('ko-KR', { weekday: 'short' })}
              timeLabel={formatTime(d)}
              subLabel={subLabel}
              confirmed={cap.attendCount}
              capacity={match.capacity}
              badge={badge}
              selected={dateKey(d) === dateKey(selectedDate)}
              onPress={() => onSelect(d)}
            />
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scheduleSection: { paddingHorizontal: 20, paddingTop: 22 },
  scheduleHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 10 },
  scheduleTitle: { color: colors.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  scheduleCount: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
});
