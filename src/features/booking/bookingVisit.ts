// 마지막으로 예약 페이지를 열어 본 경기 하나. 앱이 꺼졌다 켜져도 그 경기의 예약 기록으로 이어 갈 수 있게 기기에만 둔다.
// 예약이 됐다는 뜻이 아니다 — 안내 문구를 바꾸는 데만 쓰고, 기록은 팀장이 확인해 저장할 때만 생긴다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export interface BookingVisit { teamId: string; matchId: string; venueName: string }
const KEY = 'booking-visit';

export const useBookingVisit = create<{ visit: BookingVisit | null }>(() => ({ visit: null }));

let changed = false; // 저장된 값을 읽는 사이 새로 열었거나 지웠으면 늦게 온 옛 값을 쓰지 않는다
export function rememberVisit(visit: BookingVisit | null) {
  changed = true;
  useBookingVisit.setState({ visit });
  void (visit ? AsyncStorage.setItem(KEY, JSON.stringify(visit)) : AsyncStorage.removeItem(KEY)).catch(() => {});
}

export async function restoreVisit() {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null');
    if (!changed && v && [v.teamId, v.matchId, v.venueName].every((x) => typeof x === 'string')) useBookingVisit.setState({ visit: v });
  } catch {}
}
void restoreVisit();

/** 이 경기에서 연 것이고, 그 뒤 구장을 바꾸지 않았을 때만 */
export const visitOf = (visit: BookingVisit | null, match: { id: string; team_id: string; location: string | null }) =>
  visit && visit.matchId === match.id && visit.teamId === match.team_id && (!match.location || match.location.trim() === visit.venueName) ? visit : null;
