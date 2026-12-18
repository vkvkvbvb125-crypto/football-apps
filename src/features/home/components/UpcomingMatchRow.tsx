// src/features/home/components/UpcomingMatchRow.tsx — 홈 "이후 일정" 한 줄
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, radius } from '../../../theme';
import { formatTime } from '../../../lib/format';
import { useMatchWeatherText } from '../../attendance/hooks/useMatchWeather';
import { DEFAULT_CAPACITY, resolveCapacity } from '../../attendance/utils/capacity';
import { BADGE_TONE, resolveBadge } from '../../attendance/components/ScheduleRow';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';

function MatchWeatherText({ match }: { match: MatchWithVotes }) {
  const text = useMatchWeatherText(match);
  if (!text) return null;
  return <Text style={styles.rowMeta}>{text}</Text>;
}

interface Props {
  match: MatchWithVotes;
  memberCount: number;
  membershipId: string;
  onPress: () => void;
}

export function UpcomingMatchRow({ match, memberCount, membershipId, onPress }: Props) {
  const d = new Date(match.match_date);
  const cap = match.capacity ?? DEFAULT_CAPACITY;
  const a = resolveCapacity(match.votes, cap, memberCount, membershipId).attendCount;
  const badge = resolveBadge({ confirmed: a, capacity: cap, voteDeadline: match.vote_deadline, status: match.status });
  const chip = { text: badge, ...BADGE_TONE[badge] };

  return (
    <Pressable
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={onPress}
    >
      <View style={styles.rowDate}>
        <Text style={styles.rowMon}>{d.getMonth() + 1}월</Text>
        <Text style={styles.rowDay}>{d.getDate()}</Text>
        <Text style={styles.rowDow}>{d.toLocaleDateString('ko-KR', { weekday: 'short' }).replace('요일', '')}</Text>
      </View>
      <View style={styles.rowDivider} />
      <View style={styles.rowBody}>
        <Text style={styles.rowTime}>{formatTime(d)}</Text>
        <View style={styles.rowMetaRow}>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {match.location ?? '장소 미정'}
          </Text>
          <MatchWeatherText match={match} />
        </View>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowCount}>
          {a}/{cap}
        </Text>
        <View style={[styles.rowChip, { backgroundColor: chip.bg }]}>
          <Text style={[styles.rowChipText, { color: chip.fg }]}>{chip.text}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.tile,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  rowDate: { width: 44, alignItems: 'center', gap: 1 },
  rowMon: { color: colors.green, fontSize: 10, fontWeight: '800' },
  rowDay: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  rowDow: { color: colors.textDim, fontSize: 10, fontWeight: '700' },
  rowDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border },
  rowBody: { flex: 1, gap: 3 },
  rowTime: {
    color: colors.textStrong,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowMeta: { color: colors.textMuted, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  rowCount: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rowChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  rowChipText: { fontSize: 10, fontWeight: '800' },
});
