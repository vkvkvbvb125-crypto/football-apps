// src/features/booking/bookingStore.ts — 경기 구장 예약 기록(셀프 기록) + 대관비 → 정산 반영
// 저장은 save_match_booking RPC 하나: 예약 기록 upsert 와 연결된 정산 금액 재계산이 한 트랜잭션이고,
// "정산에 이미 반영된 대관비"와의 차액만 더하므로 두 번 눌러도 이중 반영되지 않는다.
// 입금이 시작됐거나 끝난 정산은 서버가 건드리지 않고 'locked' 를 돌려준다.
// 서버 준비: supabase/migrations/20261219000200_match_booking_settlement.sql
import { create } from 'zustand';
import { readAll } from '../../lib/readAll';
import { supabase } from '../../lib/supabase';
import { errorText } from '../../lib/useLock';
import { missingTable } from '../team/services/teamSettingsService';
import type { BookingSync, Database } from '../../types/database';
import { useTeamStore } from '../team/stores/teamStore';
import { useAttendanceStore } from '../attendance/stores/attendanceStore';
import { useSettlementStore } from '../settlement/stores/settlementStore';
import { isHttpUrl } from '../settlement/utils/split';

export type Booking = Database['public']['Tables']['match_bookings']['Row'];
export type FavoriteVenue = Database['public']['Tables']['favorite_venues']['Row'];

/**
 * 화면에서 고른 즐겨찾기 구장이 지금 목록(활성 팀 것)에 있을 때만 그 구장, 아니면 null.
 * 팀을 바꾸면 store 가 목록을 비우므로 이전 팀에서 고른 구장·대관비·링크가 새 팀 일정 작성·저장에 남지 않는다.
 */
export function pickedFavorite(picked: FavoriteVenue | null, favorites: FavoriteVenue[]): FavoriteVenue | null {
  return (picked && favorites.find((f) => f.id === picked.id)) ?? null;
}

/**
 * 일정 작성에서 고른 즐겨찾기 구장에 기본 대관비가 있으면 만든 경기마다 예약 기록(구장·대관비·링크)을 붙인다 → 정산 총 비용으로 이어짐.
 * teamId 는 경기 생성을 시작한 시점의 팀 — 생성 응답을 기다리는 사이 다른 팀으로 바꿨으면 save 가 저장을 거부한다(다른 팀 경기·구장 혼입 방지).
 * 예약 기록 실패는 경기 생성과 별개 — 일정 화면의 "구장 예약 기록"에서 다시 남길 수 있다.
 */
export function attachFavoriteBooking(teamId: string, matchIds: string[], fav: FavoriteVenue | null) {
  if (!fav || fav.team_id !== teamId || fav.default_fee == null) return;
  for (const matchId of matchIds) {
    useBookingStore
      .getState()
      .save({ teamId, matchId, venueName: fav.name, fee: fav.default_fee, bookingUrl: fav.booking_url ?? undefined, venueTeamId: fav.team_id })
      .catch(() => {});
  }
}

/** 저장 결과를 사용자 문구로 */
export const SYNC_MESSAGE: Record<BookingSync, string> = {
  no_settlement: '저장했어요. 경기 후 정산을 만들면 대관비가 총 비용에 자동으로 들어가요',
  updated: '저장했어요. 진행 중인 정산 금액도 새 대관비로 다시 계산했어요',
  unchanged: '저장했어요. 정산 금액은 그대로예요',
  locked: '저장했어요. 정산에 입금이 시작됐거나 끝나서 정산 금액은 바꾸지 않았어요',
  unlinked: '저장했어요. 예약 기록 전에 만든 정산이라 금액은 바꾸지 않았어요',
};

interface BookingState {
  /** byMatch·favorites 가 어느 팀 것인지 — 활성 팀과 다르면 화면에 쓰지 않고 비운다 */
  teamId: string | null;
  byMatch: Record<string, Booking>;
  /** 팀 즐겨찾기 구장 — 마이그레이션 전 서버면 빈 목록 */
  favorites: FavoriteVenue[];
  loaded: boolean;
  error: string | null;
  /** 서버에 예약 표가 아직 없다 — 다시 시도해도 소용없다 */
  missing: boolean;
  load: (teamId: string) => Promise<void>;
  /**
   * teamId: 이 경기가 속한 팀(matches.team_id) — 지금 활성 팀과 다르면 저장을 거부한다. 응답 때 활성 팀이 다르면 화면 캐시에 쓰지 않는다.
   * venueTeamId: 즐겨찾기 구장에서 골랐으면 그 구장의 팀 — 경기 팀과 다르면 거부한다.
   */
  save: (input: { teamId: string; matchId: string; venueName: string; fee: number; bookingRef?: string; bookingUrl?: string; memo?: string; venueTeamId?: string }) => Promise<BookingSync>;
  addFavorite: (input: { teamId: string; name: string; defaultFee: number | null; bookingUrl: string | null }) => Promise<void>;
}

// 요청을 보낸 팀이 지금 활성 팀이고 store 도 그 팀 것인지 — 팀을 바꾼 뒤 늦게 온 이전 팀 응답이 새 팀 화면을 덮지 않게
// (settlementStore.isActiveTeam 과 같은 방식)
const isCurrentTeam = (teamId: string) =>
  useTeamStore.getState().activeTeam?.team.id === teamId && useBookingStore.getState().teamId === teamId;

export const useBookingStore = create<BookingState>((set, get) => ({
  teamId: null,
  byMatch: {},
  favorites: [],
  loaded: false,
  error: null,
  missing: false,

  async load(teamId) {
    if (useTeamStore.getState().activeTeam?.team.id !== teamId) return;
    // 다른 팀으로 바뀌었으면 이전 팀 예약 기록·즐겨찾기 구장을 먼저 비운다
    if (get().teamId !== teamId) set({ teamId, byMatch: {}, favorites: [], loaded: false, error: null, missing: false });
    // 즐겨찾기는 부가 기능 — 실패(마이그레이션 전 서버)해도 예약 기록은 그대로 쓴다
    supabase
      .from('favorite_venues')
      .select('*')
      .eq('team_id', teamId)
      .order('created_at')
      .then(({ data: favs }) => {
        if (isCurrentTeam(teamId)) set({ favorites: favs ?? [] });
      });
    try {
      // 번호(id) 칸이 없는 표라 경기 번호로 이어 읽는다
      const rows = await readAll<Booking & { id: string }>(async (after, size) => {
        const query = supabase.from('match_bookings').select('*', { count: 'exact' }).eq('team_id', teamId);
        const { data, error, count } = await (after ? query.gt('match_id', after) : query).order('match_id').limit(size);
        return { data: data && data.map((b) => ({ ...b, id: b.match_id })), error, count };
      });
      if (isCurrentTeam(teamId)) set({ byMatch: Object.fromEntries(rows.map(({ id, ...b }) => [id, b])), loaded: true, error: null, missing: false });
    } catch (e) {
      // 마이그레이션 전 서버면 테이블이 없다 — 예약 기록 기능만 숨기고 나머지는 그대로
      if (isCurrentTeam(teamId)) set({ error: errorText(e, '구장비 기록을 불러오지 못했어요'), missing: missingTable(e as { code?: string }), loaded: true });
    }
  },

  async save({ teamId, matchId, venueName, fee, bookingRef, bookingUrl, memo, venueTeamId }) {
    // 최종 방어선: 활성 팀 일정에 있는 경기이고 경기 팀 = 활성 팀 = (즐겨찾기 구장 팀) 이 아니면 서버에 보내지 않는다.
    // 팀 전환 뒤 이전 팀 경기가 화면에 남아 있어도 새 팀 구장이 이전 팀 경기에 저장되지 않게.
    const activeId = useTeamStore.getState().activeTeam?.team.id;
    const match = useAttendanceStore.getState().matches.find((m) => m.id === matchId);
    if (teamId !== activeId || !match || match.team_id !== teamId || (venueTeamId !== undefined && venueTeamId !== teamId)) {
      throw new Error('지금 팀의 경기가 아니라 저장하지 않았어요. 일정을 다시 불러온 뒤 시도해주세요');
    }
    const url = bookingUrl?.trim() || null;
    if (url && !isHttpUrl(url)) throw new Error('예약 링크는 http:// 또는 https:// 로 시작하는 주소만 쓸 수 있어요');
    // teamId 는 호출자가 요청 시작 시점에 넘긴 값 — 저장 시점의 store 팀을 쓰면 그 사이 전환된 새 팀 캐시에 이전 팀 기록이 들어간다.
    // 서버 기록은 RPC 가 경기의 팀(matches.team_id)으로 남기므로 원래 팀에 정확히 저장된다.
    const { data, error } = await supabase.rpc('save_match_booking', {
      p_match_id: matchId,
      p_venue_name: venueName,
      p_fee: fee,
      p_booking_ref: bookingRef ?? null,
      p_memo: memo ?? null,
      // 링크가 없으면 인자를 빼서 링크 마이그레이션 전 서버에서도 저장되게
      ...(url ? { p_booking_url: url } : {}),
    });
    if (error) throw error;
    // 응답 사이 팀이 바뀌었으면 새 팀 화면·캐시·정산 다시 불러오기에 이전 팀 예약 기록을 쓰지 않는다
    if (!isCurrentTeam(teamId)) return data?.sync ?? 'no_settlement';
    const team = useTeamStore.getState().activeTeam;
    const now = new Date().toISOString();
    const prev = get().byMatch[matchId];
    set((s) => ({
      byMatch: {
        ...s.byMatch,
        [matchId]: {
          match_id: matchId,
          team_id: teamId,
          venue_name: venueName.trim(),
          fee,
          booking_ref: bookingRef?.trim() || null,
          booking_url: url,
          memo: memo?.trim() || null,
          created_by: prev?.created_by ?? null,
          created_at: prev?.created_at ?? now,
          updated_at: now,
        },
      },
    }));
    // 서버가 정산 금액을 다시 계산했을 수 있으니 정산도 새로 불러온다 (실시간 구독이 없어도 바로 보이게)
    if (team && data?.sync !== 'no_settlement') useSettlementStore.getState().load(team.team.id, team.membershipId);
    return data?.sync ?? 'no_settlement';
  },

  async addFavorite({ teamId, name, defaultFee, bookingUrl }) {
    const url = bookingUrl?.trim() || null;
    if (url && !isHttpUrl(url)) throw new Error('예약 링크는 http:// 또는 https:// 로 시작하는 주소만 쓸 수 있어요');
    const { data, error } = await supabase
      .from('favorite_venues')
      .upsert({ team_id: teamId, name: name.trim(), default_fee: defaultFee, booking_url: url }, { onConflict: 'team_id,name' })
      .select('*')
      .single();
    if (error) throw error;
    if (!isCurrentTeam(data.team_id)) return; // 저장 사이 팀이 바뀌었으면 새 팀 목록에 넣지 않는다
    set((s) => ({ favorites: [...s.favorites.filter((f) => f.id !== data.id && f.name !== data.name), data] }));
  },
}));

// 활성 팀이 바뀌는 순간(팀 생성·가입 후 전환, 로그아웃) 이전 팀 예약 기록·즐겨찾기 구장을 바로 비운다.
// 새 팀 load 가 끝나기 전 화면(일정 작성·예약 시트)에 이전 팀 구장이 보이거나 골라지지 않게.
useTeamStore.subscribe((s) => {
  const id = s.activeTeam?.team.id ?? null;
  if (useBookingStore.getState().teamId !== id) {
    useBookingStore.setState({ teamId: id, byMatch: {}, favorites: [], loaded: false, error: null, missing: false });
  }
});
