// src/features/booking/bookingStore.ts — 경기 구장 예약 기록(셀프 기록) + 대관비 → 정산 반영
// 저장은 save_match_booking RPC 하나: 예약 기록 upsert 와 연결된 정산 금액 재계산이 한 트랜잭션이고,
// "정산에 이미 반영된 대관비"와의 차액만 더하므로 두 번 눌러도 이중 반영되지 않는다.
// 입금이 시작됐거나 끝난 정산은 서버가 건드리지 않고 'locked' 를 돌려준다.
// 서버 준비: supabase/migrations/20261219_match_booking_settlement.sql
import { create } from 'zustand';
import { supabase } from '../../lib/supabase';
import type { BookingSync, Database } from '../../types/database';
import { useTeamStore } from '../team/stores/teamStore';
import { useSettlementStore } from '../settlement/stores/settlementStore';
import { isHttpUrl } from '../settlement/utils/split';

export type Booking = Database['public']['Tables']['match_bookings']['Row'];
export type FavoriteVenue = Database['public']['Tables']['favorite_venues']['Row'];

/** 저장 결과를 사용자 문구로 */
export const SYNC_MESSAGE: Record<BookingSync, string> = {
  no_settlement: '저장했어요. 경기 후 정산을 만들면 대관비가 총 비용에 자동으로 들어가요',
  updated: '저장했어요. 진행 중인 정산 금액도 새 대관비로 다시 계산했어요',
  unchanged: '저장했어요. 정산 금액은 그대로예요',
  locked: '저장했어요. 정산에 입금이 시작됐거나 끝나서 정산 금액은 바꾸지 않았어요',
  unlinked: '저장했어요. 예약 기록 전에 만든 정산이라 금액은 바꾸지 않았어요',
};

interface BookingState {
  byMatch: Record<string, Booking>;
  /** 팀 즐겨찾기 구장 — 마이그레이션 전 서버면 빈 목록 */
  favorites: FavoriteVenue[];
  loaded: boolean;
  error: string | null;
  load: (teamId: string) => Promise<void>;
  save: (input: { matchId: string; venueName: string; fee: number; bookingRef?: string; bookingUrl?: string }) => Promise<BookingSync>;
  addFavorite: (input: { teamId: string; name: string; defaultFee: number | null; bookingUrl: string | null }) => Promise<void>;
}

export const useBookingStore = create<BookingState>((set, get) => ({
  byMatch: {},
  favorites: [],
  loaded: false,
  error: null,

  async load(teamId) {
    // 즐겨찾기는 부가 기능 — 실패(마이그레이션 전 서버)해도 예약 기록은 그대로 쓴다
    supabase
      .from('favorite_venues')
      .select('*')
      .eq('team_id', teamId)
      .order('created_at')
      .then(({ data: favs }) => {
        if (useTeamStore.getState().activeTeam?.team.id === teamId) set({ favorites: favs ?? [] });
      });
    const { data, error } = await supabase.from('match_bookings').select('*').eq('team_id', teamId);
    if (error) {
      // 마이그레이션 전 서버면 테이블이 없다 — 예약 기록 기능만 숨기고 나머지는 그대로
      set({ error: error.message, loaded: true });
      return;
    }
    set({ byMatch: Object.fromEntries((data ?? []).map((b) => [b.match_id, b])), loaded: true, error: null });
  },

  async save({ matchId, venueName, fee, bookingRef, bookingUrl }) {
    const url = bookingUrl?.trim() || null;
    if (url && !isHttpUrl(url)) throw new Error('예약 링크는 http:// 또는 https:// 로 시작하는 주소만 쓸 수 있어요');
    const { data, error } = await supabase.rpc('save_match_booking', {
      p_match_id: matchId,
      p_venue_name: venueName,
      p_fee: fee,
      p_booking_ref: bookingRef ?? null,
      // 링크가 없으면 인자를 빼서 링크 마이그레이션 전 서버에서도 저장되게
      ...(url ? { p_booking_url: url } : {}),
    });
    if (error) throw error;
    const now = new Date().toISOString();
    const prev = get().byMatch[matchId];
    set((s) => ({
      byMatch: {
        ...s.byMatch,
        [matchId]: {
          match_id: matchId,
          team_id: prev?.team_id ?? '',
          venue_name: venueName.trim(),
          fee,
          booking_ref: bookingRef?.trim() || null,
          booking_url: url,
          memo: prev?.memo ?? null,
          created_by: prev?.created_by ?? null,
          created_at: prev?.created_at ?? now,
          updated_at: now,
        },
      },
    }));
    // 서버가 정산 금액을 다시 계산했을 수 있으니 정산도 새로 불러온다 (실시간 구독이 없어도 바로 보이게)
    const team = useTeamStore.getState().activeTeam;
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
    set((s) => ({ favorites: [...s.favorites.filter((f) => f.id !== data.id && f.name !== data.name), data] }));
  },
}));
