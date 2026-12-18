// src/features/attendance/components/SelectedMatchSection.tsx — 캘린더에서 고른 날짜의 경기 상세 + 명단 링크
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, touch } from '../../../theme';
import { daysUntil, ddayLabel, formatMatchHeadline, formatTime } from '../../../lib/format';
import { MatchDetailCard, type WaitlistEntry } from './MatchDetailCard';
import { toMatchWeatherBlockData } from './MatchWeatherBlock';
import { resolveCapacity } from '../utils/capacity';
import type { MatchWeather } from '../services/weatherService';
import type { MatchWithVotes } from '../services/attendanceService';
import type { TeamMemberWithProfile } from '../../team/services/teamService';
import type { AttendanceStatus } from '../../../types/database';

interface Props {
  match: MatchWithVotes;
  members: TeamMemberWithProfile[];
  membershipId: string;
  isAdmin: boolean;
  weather: MatchWeather | null;
  weatherDecision: 'keep' | 'indoor' | null;
  onVote: (status: AttendanceStatus) => void;
  onOpenMenu: () => void;
  onPickVenue: () => void;
  onKeepOutdoor: () => void;
  onFindIndoor: () => void;
  onOpenRoster: () => void;
}

const venueKindOf = (match: MatchWithVotes): 'indoor' | 'outdoor' | 'pending' => {
  if (!match.location) return 'pending';
  return match.place_category?.includes('실내') ? 'indoor' : 'outdoor';
};

export function SelectedMatchSection({
  match,
  members,
  membershipId,
  isAdmin,
  weather,
  weatherDecision,
  onVote,
  onOpenMenu,
  onPickVenue,
  onKeepOutdoor,
  onFindIndoor,
  onOpenRoster,
}: Props) {
  const myVote = match.votes.find((v) => v.team_member_id === membershipId)?.status;
  const deadlinePassed = match.vote_deadline ? new Date(match.vote_deadline) < new Date() : false;
  const isLocked = match.status !== 'open' || deadlinePassed;
  const cap = resolveCapacity(match.votes, match.capacity, members.length, membershipId);
  const d = new Date(match.match_date);
  const waitlist: WaitlistEntry[] = cap.waitlist.map((id, i) => ({
    position: i + 1,
    name: members.find((m) => m.id === id)?.displayName ?? '멤버',
    isMe: id === membershipId,
  }));

  return (
    <View style={styles.detailWrap}>
      <MatchDetailCard
        headline={formatMatchHeadline(d)}
        ddayLabel={ddayLabel(match.match_date)}
        placeLabel={match.location ?? '장소 미정'}
        venueKind={venueKindOf(match)}
        daysUntil={daysUntil(match.match_date)}
        timeLabel={formatTime(d)}
        weather={toMatchWeatherBlockData(weather)}
        capacity={match.capacity}
        capacityResult={cap}
        memberCount={members.length}
        deadlineLabel={match.vote_deadline ? ddayLabel(match.vote_deadline) : undefined}
        myVote={myVote}
        isLocked={isLocked}
        isAdmin={isAdmin}
        waitlist={waitlist}
        weatherDecision={weatherDecision}
        onVote={onVote}
        onOpenMenu={onOpenMenu}
        onPickVenue={onPickVenue}
        onKeepOutdoor={onKeepOutdoor}
        onFindIndoor={onFindIndoor}
      />
      <Pressable onPress={onOpenRoster} hitSlop={touch.linkSlop} style={styles.rosterLinkRow}>
        <Text style={styles.rosterLinkText}>명단 보기 ›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  detailWrap: { paddingHorizontal: 20, paddingTop: 16, gap: 8 },
  rosterLinkRow: { alignSelf: 'flex-end', paddingHorizontal: 2 },
  rosterLinkText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
});
