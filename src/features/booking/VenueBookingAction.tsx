// 구장 정보 시트(37·90)의 '예약하러 가기'. 아는 예약 주소 → 카카오맵 구장 페이지 → 둘 다 모르면 그렇다고 적는다.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Text } from '../../components/nativeText';
import { colors, font } from '../../theme';
import { searchPlaces } from '../attendance/services/placeService';
import { useAttendanceStore } from '../attendance/stores/attendanceStore';
import { validCoords } from '../attendance/utils/venueFinder';
import { httpsHost, knownBookingUrl, openBookingUrl, placeUrl, samePlace, type BookingLink, type LinkVenue } from './bookingLink';
import { useBookingStore } from './bookingStore';

/** null 은 모름, 'loading' 은 카카오에서 같은 구장을 찾는 중 */
function useBookingLink(venue: LinkVenue & { placeId?: string }, matchId: string | undefined, visible: boolean): BookingLink | 'loading' | null {
  const byMatch = useBookingStore((s) => s.byMatch);
  const favorites = useBookingStore((s) => s.favorites);
  const matches = useAttendanceStore((s) => s.matches);
  const known = knownBookingUrl(venue, matchId, { byMatch, favorites, matches });
  const { name, latitude, longitude, placeId } = venue;
  const key = !known && !placeId && validCoords(venue) ? `${name}|${latitude}|${longitude}` : '';
  const [found, setFound] = useState<{ key: string; id?: string } | null>(null);
  useEffect(() => {
    if (!visible || !key) return;
    let stop = false;
    const spot = { name, latitude, longitude };
    searchPlaces(name, { latitude: latitude!, longitude: longitude! })
      .then((r) => samePlace(spot, r)?.id, () => undefined)
      .then((id) => !stop && setFound({ key, id }));
    return () => { stop = true; };
  }, [visible, key]);
  if (known) return { kind: 'booking', url: known };
  if (key && found?.key !== key) return 'loading';
  const url = placeUrl(placeId ?? (key ? found?.id : undefined));
  return url ? { kind: 'place', url } : null;
}

interface Props {
  venue: LinkVenue & { placeId?: string };
  matchId?: string;
  visible: boolean;
  /** 시트에 이미 채운 버튼이 있으면 켠다 */
  quiet?: boolean;
  /** 페이지를 실제로 연 뒤에만 부른다 */
  onOpened: () => void;
}

export function VenueBookingAction({ venue, matchId, visible, quiet, onOpened }: Props) {
  const link = useBookingLink(venue, matchId, visible);
  const opening = useRef(false);
  if (!link) return <Text style={styles.hint}>예약 주소를 모르는 구장이에요. 주소를 알면 구장 예약 기록에 적어 주세요. 다음부터 여기서 바로 열려요.</Text>;
  const waiting = link === 'loading';
  const open = async () => {
    if (waiting || opening.current) return;
    opening.current = true;
    const ok = await openBookingUrl(link.url);
    opening.current = false;
    if (ok) onOpened();
  };
  return (
    <View style={styles.box}>
      <PrimaryButton quiet={quiet} loading={waiting} loadingLabel="예약 방법을 찾고 있어요" label={!waiting && link.kind === 'place' ? '카카오맵에서 예약 알아보기' : '예약하러 가기'} onPress={open} />
      <Text style={styles.hint}>
        {waiting ? '잠시만 기다려 주세요.' : link.kind === 'booking' ? `${httpsHost(link.url)} 페이지로 나가요. 예약과 결제는 그곳에서 해요.` : '예약 주소를 몰라 카카오맵의 구장 페이지를 열어요.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 16 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
