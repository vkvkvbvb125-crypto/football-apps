// 구장 정보 — Kickday 시안 90. 참석한 뒤 홈 경기 카드의 코트를 누르면 열린다.
import { Image, StyleSheet } from 'react-native';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow } from '../../../components/ListGroup';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import { matchTypeChip } from '../../attendance/components/ScheduleRow';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { matchWhen } from '../../attendance/utils/matchWhen';

export function VenueInfoSheet({ match, capacity, visible, onClose }: { match: MatchWithVotes; capacity: number; visible: boolean; onClose: () => void }) {
  const when = matchWhen(match.match_date);
  return (
    <Sheet visible={visible} onClose={onClose} title="구장 정보">
      <Image source={require('../../../kickday/assets/venue.png')} accessible={false} resizeMode="contain" style={styles.court} />
      <ForestSurface style={styles.venue}>
        <Text style={styles.name}>{match.location}</Text>
        {!!match.address && <Text style={styles.address}>{match.address}</Text>}
      </ForestSurface>
      <ListGroup plain>
        <ListRow icon="calendar-days" tile={false} title="경기 일시" value={`${when.date} ${when.time}`} />
        <ListRow icon="users" tile={false} title="경기 유형" value={`${matchTypeChip(match).label} · 정원 ${capacity}명`} />
        <ListRow icon="car" tile={false} title="주차 안내" value="구장에 문의" />
      </ListGroup>
      <PrimaryButton label="확인" onPress={onClose} style={styles.ok} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  court: { width: '86%', height: 128, alignSelf: 'center', marginBottom: 16 },
  venue: { marginBottom: 8 },
  name: { color: colors.text, ...font.sheetTitle, lineHeight: 32 },
  address: { color: colors.textBody, ...font.sub, lineHeight: 24 },
  ok: { marginTop: 16 },
});
