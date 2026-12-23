// src/features/attendance/services/venueService.ts
// 제휴구장 + 예약 슬롯 조회. 경기 만들기 시트의 구장 목록이 이걸 쓴다.
// venues/venue_slots 테이블엔 아직 실제 데이터가 없어서 지금은 대부분 빈 배열을
// 돌려주지만, 쿼리 자체는 실제라서 나중에 구장 데이터를 채우면 코드 변경 없이 뜬다.
import { supabase } from '../../../lib/supabase';
import { dayKey } from '../../../lib/kst';

export interface VenueSlot {
  id: string;
  startTime: string; // "20:00"
  endTime: string; // "21:00"
  isAvailable: boolean;
}

export interface Venue {
  id: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  isIndoor: boolean;
  isPartner: boolean;
  hourlyPrice: number | null;
  maxPlayers: number | null;
  amenities: string[];
  usedByTeams: number;
  /** 대표 사진(https) — 없으면 카드가 기본 그림을 쓴다 */
  photoUrl: string | null;
  slots: VenueSlot[];
  /** 서버 데이터가 없어 화면에 채운 샘플 구장 — 카드에 '샘플' 표시 */
  isSample?: boolean;
}

const hhmm = (t: string) => t.slice(0, 5);

/** 특정 날짜의 제휴구장 + 그 날 예약 슬롯 */
export async function fetchPartnerVenues(date: Date): Promise<Venue[]> {
  // slot_date는 KST 날짜(date). toISOString()은 UTC라 KST 자정 → 전날 슬롯을 가져오던 버그.
  const slotDate = dayKey(date);

  const { data, error } = await supabase
    .from('venues')
    .select(
      `id, name, address, latitude, longitude, is_indoor, is_partner,
       hourly_price, max_players, amenities, used_by_teams,
       venue_slots ( id, start_time, end_time, is_available, slot_date )`
    )
    .eq('is_partner', true)
    .eq('venue_slots.slot_date', slotDate)
    .order('used_by_teams', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((v) => ({
    id: v.id,
    name: v.name,
    address: v.address,
    latitude: v.latitude,
    longitude: v.longitude,
    isIndoor: v.is_indoor,
    isPartner: v.is_partner,
    hourlyPrice: v.hourly_price,
    maxPlayers: v.max_players,
    amenities: v.amenities ?? [],
    usedByTeams: v.used_by_teams ?? 0,
    photoUrl: null,
    slots: (v.venue_slots ?? [])
      .map((s) => ({ id: s.id, startTime: hhmm(s.start_time), endTime: hhmm(s.end_time), isAvailable: s.is_available }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
  }));
}

/** 우천 대응 — 실내 구장만 (거리순 정렬은 호출부에서) */
export async function fetchIndoorVenues(): Promise<Venue[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('id, name, address, latitude, longitude, is_indoor, is_partner, hourly_price, max_players, amenities, used_by_teams')
    .eq('is_indoor', true)
    .order('used_by_teams', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((v) => ({
    id: v.id,
    name: v.name,
    address: v.address,
    latitude: v.latitude,
    longitude: v.longitude,
    isIndoor: v.is_indoor,
    isPartner: v.is_partner,
    hourlyPrice: v.hourly_price,
    maxPlayers: v.max_players,
    amenities: v.amenities ?? [],
    usedByTeams: v.used_by_teams ?? 0,
    photoUrl: null,
    slots: [],
  }));
}

/**
 * 풋살장 찾기(지도 탐색) — 좌표 있는 구장 전부. select('*') 라 photo_url 마이그레이션 전 서버에서도 실패하지 않는다.
 * 구장 데이터가 없거나 조회에 실패하면 SAMPLE_VENUES 를 돌려준다(isSample=true, 화면에 '샘플' 표시).
 */
export async function fetchExploreVenues(): Promise<Venue[]> {
  const { data, error } = await supabase.from('venues').select('*').order('used_by_teams', { ascending: false });
  const rows = (data ?? []).filter((v) => v.latitude != null && v.longitude != null);
  if (error || rows.length === 0) return SAMPLE_VENUES;
  return rows.map((v) => ({
    id: v.id,
    name: v.name,
    address: v.address,
    latitude: v.latitude,
    longitude: v.longitude,
    isIndoor: v.is_indoor,
    isPartner: v.is_partner,
    hourlyPrice: v.hourly_price,
    maxPlayers: v.max_players,
    amenities: v.amenities ?? [],
    usedByTeams: v.used_by_teams ?? 0,
    photoUrl: v.photo_url?.startsWith('https://') ? v.photo_url : null,
    slots: [],
  }));
}

// ponytail: venues 테이블이 비어 있어 보여 주기용 가상 구장(이름·좌표·가격 모두 지어낸 값). 실제 구장 데이터를 넣으면 자동으로 안 쓰인다.
const sample = (id: string, name: string, address: string, latitude: number, longitude: number, isIndoor: boolean, hourlyPrice: number, maxPlayers: number, amenities: string[], usedByTeams: number): Venue => ({
  id: `sample-${id}`, name, address, latitude, longitude, isIndoor, isPartner: false, hourlyPrice, maxPlayers, amenities, usedByTeams, photoUrl: null, slots: [], isSample: true,
});
export const SAMPLE_VENUES: Venue[] = [
  sample('1', '성수 하이퍼풋살 2구장', '서울 성동구 성수동2가', 37.5445, 127.0557, false, 70000, 12, ['주차 가능', '샤워실'], 14),
  sample('2', '뚝섬 리버사이드 풋살', '서울 광진구 자양동', 37.5313, 127.0668, false, 60000, 10, ['풋살화 대여'], 9),
  sample('3', '왕십리 인도어 아레나', '서울 성동구 행당동', 37.5612, 127.0371, true, 90000, 12, ['실내', '샤워실', '주차 가능'], 21),
  sample('4', '건대 루프탑 풋살장', '서울 광진구 화양동', 37.5420, 127.0710, false, 65000, 10, ['조명', '풋살화 대여'], 6),
  sample('5', '서울숲 그린 필드', '서울 성동구 성수동1가', 37.5465, 127.0400, false, 55000, 10, ['주차 가능'], 11),
  sample('6', '한양 실내 체육관', '서울 성동구 사근동', 37.5585, 127.0475, true, 80000, 12, ['실내', '샤워실'], 4),
];

/** 슬롯 예약 요청 — 경기 생성과 함께 호출 */
export async function requestSlot(slotId: string, matchId: string) {
  const { error } = await supabase.from('venue_slots').update({ is_available: false }).eq('id', slotId).eq('is_available', true);
  if (error) throw error;
  return matchId;
}

/** UI 표기용 요약: "도보 8분 · 12명 · 시간당 60,000원" */
export function venueMeta(v: Venue, walkMinutes?: number) {
  return [
    walkMinutes != null ? `도보 ${walkMinutes}분` : null,
    v.maxPlayers != null ? `${v.maxPlayers}명` : null,
    v.hourlyPrice != null ? `시간당 ${v.hourlyPrice.toLocaleString()}원` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
