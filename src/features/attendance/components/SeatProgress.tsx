// 투표를 받는 동안 카드 안에 보이는 남은 자리 — 막대 + '2자리 남았어요 · 미응답 3명' + 마감 시각. 마감되면 그리지 않는다.
import { StyleSheet, View } from 'react-native';
import { ProgressBar } from '../../../components/ProgressBar';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import type { MatchWithVotes } from '../services/attendanceService';
import { resolveCapacity, seatText } from '../utils/capacity';
import { closingText, isVoteClosed } from '../utils/matchWhen';

export function SeatProgress({ match, memberCount }: { match: MatchWithVotes; memberCount: number }) {
  if (isVoteClosed(match)) return null;
  const cap = resolveCapacity(match.votes, match.capacity, memberCount);
  const closing = closingText(match);
  return (
    <View style={styles.wrap}>
      <ProgressBar now={cap.attendCount} max={match.capacity} />
      <View style={styles.line}>
        <Text style={styles.text}>{seatText(cap, match.capacity, memberCount - match.votes.length)}</Text>
        {!!closing && <Text style={styles.text}>{closing}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 8 },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8, marginTop: 4 },
  text: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
});
