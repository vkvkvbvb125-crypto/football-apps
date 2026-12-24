// 구장 예약 페이지로 나가는 주소 고르기·열기. 우리가 아는 주소만 쓴다 — 이름으로 주소를 지어내지 않는다.
import { Linking } from 'react-native';
import { showToast } from '../../components/Toast';
import { distanceKm } from '../attendance/utils/venueFinder';
import type { MatchWithVotes } from '../attendance/services/attendanceService';
import type { PlaceResult } from '../attendance/services/placeService';
import type { Booking, FavoriteVenue } from './bookingStore';

/** booking: 팀이 적어 둔 예약 페이지, place: 카카오맵 구장 페이지(예약 주소를 모를 때) */
export interface BookingLink { kind: 'booking' | 'place'; url: string }
export interface LinkVenue { name: string; latitude: number | null; longitude: number | null }

const SAME_SPOT_KM = 0.1;

/** 열어도 되는 주소면 사이트 이름, 아니면 null. https 만 — 'https://아는곳@다른곳' 처럼 속이는 주소도 거른다 */
export function httpsHost(url: string | null | undefined): string | null {
  const s = url?.trim() ?? '';
  if (s.length > 500 || /[\s\\]/.test(s)) return null;
  return /^https:\/\/([^/?#@:]+\.[^/?#@:]+)(?::\d+)?(?:[/?#]|$)/i.exec(s)?.[1].toLowerCase().replace(/^www\./, '') ?? null;
}

/** 이 구장의 예약 주소: 이 경기 기록 → 자주 가는 구장 → 같은 구장의 가장 최근 기록 */
export function knownBookingUrl(venue: LinkVenue, matchId: string | undefined, { byMatch, favorites, matches }: { byMatch: Record<string, Booking>; favorites: FavoriteVenue[]; matches: MatchWithVotes[] }): string | null {
  const name = venue.name.trim();
  if (!name) return null;
  const here = (b: Booking) => {
    if (b.venue_name.trim() !== name) return false;
    // 이름만 같은 다른 지역 구장의 기록은 쓰지 않는다
    const far = distanceKm(venue, matches.find((m) => m.id === b.match_id && m.location?.trim() === name) ?? null);
    return far === null || far <= SAME_SPOT_KM;
  };
  const past = Object.values(byMatch).filter(here).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const own = past.find((b) => b.match_id === matchId);
  return [own?.booking_url, favorites.find((f) => f.name.trim() === name)?.booking_url, ...past.map((b) => b.booking_url)].find((u) => httpsHost(u))?.trim() ?? null;
}

/** 카카오가 안내하는 장소 링크. 장소 번호는 카카오 검색 결과에서 온 숫자만 */
export const placeUrl = (id: string | undefined) => (id && /^\d+$/.test(id) ? `https://map.kakao.com/link/map/${id}` : null);

/** 검색 결과 가운데 이름과 자리가 모두 같은 구장 — 하나라도 모르면 없는 것으로 */
export const samePlace = (venue: LinkVenue, results: PlaceResult[]) =>
  results.find((p) => p.name.trim() === venue.name.trim() && (distanceKm(venue, p) ?? Infinity) <= SAME_SPOT_KM);

/** 외부 브라우저(그 서비스 앱이 있으면 앱)로 연다. 못 열면 안내하고 false */
export async function openBookingUrl(url: string | null | undefined): Promise<boolean> {
  if (!url || !httpsHost(url)) {
    showToast({ message: 'https:// 로 시작하는 예약 주소만 열 수 있어요. 예약 기록에서 주소를 확인해 주세요', duration: 3500 });
    return false;
  }
  try {
    await Linking.openURL(url.trim());
    return true;
  } catch {
    showToast({ message: '페이지를 열지 못했어요. 잠시 뒤 다시 시도해 주세요', duration: 3500 });
    return false;
  }
}
