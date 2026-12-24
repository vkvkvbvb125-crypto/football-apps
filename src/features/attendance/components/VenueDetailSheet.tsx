// 구장 정보 — Kickday 시안 37. 구장 찾기 목록에서 고르기 전에 확인한다. 모르는 값은 채우지 않고 구장에 물어보게 한다.
import { Image, StyleSheet, type ImageStyle } from 'react-native';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow } from '../../../components/ListGroup';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { sportOf } from '../../../lib/sport';
import { colors, font } from '../../../theme';
import { VenueBookingAction } from '../../booking/VenueBookingAction';
import { useTeamStore } from '../../team/stores/teamStore';
import { isIndoorPlace } from '../utils/venueFinder';
import type { VenuePick } from './PlaceSearchModal';

export function VenueDetailSheet({ venue, visible, onClose, onSelect, onBooked }: { venue: VenuePick; visible: boolean; onClose: () => void; onSelect: () => void; /** 예약 페이지를 연 뒤 */ onBooked: () => void }) {
  const side = useTeamStore((s) => sportOf(s.activeTeam?.team).playersPerSide);
  // 카카오 분류의 마지막 마디('스포츠,레저 > 풋살장' → '풋살장')
  const kind = venue.category?.split('>').pop()?.trim();
  const type = isIndoorPlace(venue) ? ['실내', kind && !kind.includes('실내') ? kind : ''].filter(Boolean).join(' · ') : kind;
  const fee = venue.favorite?.default_fee;
  return (
    <Sheet visible={visible} onClose={onClose} title="구장 정보">
      <Image source={require('../../../kickday/assets/venue.png')} accessible={false} resizeMode="contain" style={styles.court as ImageStyle} />
      <ForestSurface style={styles.venue}>
        <Text style={styles.name}>{venue.name}</Text>
        {!!venue.address && <Text style={styles.address}>{venue.address}</Text>}
      </ForestSurface>
      <ListGroup plain>
        <ListRow icon="users" tile={false} title="우리 팀 경기" value={`${side} vs ${side}`} />
        {!!type && <ListRow icon="sun" tile={false} title="구장 유형" value={type} />}
        {fee != null && <ListRow icon="wallet" tile={false} title="저장한 대관비" value={`${fee.toLocaleString()}원`} />}
        <ListRow icon="car" tile={false} title="주차 안내" value="구장에 문의" />
      </ListGroup>
      <VenueBookingAction quiet venue={venue} visible={visible} onOpened={onBooked} />
      <PrimaryButton label="이 구장으로 선택" onPress={onSelect} style={styles.ok} />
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
