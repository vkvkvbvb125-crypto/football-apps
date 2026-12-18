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
import { toUserMessage } from '../../lib/errorMessage';

export type Booking = Database['public']['Tables']['match_bookings']['Row'];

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
  loaded: boolean;
  error: string | null;
  load: (teamId: string) => Promise<void>;
  save: (input: { matchId: string; venueName: string; fee: number; bookingRef?: string }) => Promise<BookingSync>;
}

export const useBookingStore = create<BookingState>((set, get) => ({
  byMatch: {},
  loaded: false,
  error: null,

  async load(teamId) {
    const { data, error } = await supabase.from('match_bookings').select('*').eq('team_id', teamId);
    if (error) {
      // 마이그레이션 전 서버면 테이블이 없다 — 예약 기록 기능만 숨기고 나머지는 그대로
      set({ error: toUserMessage(error, '예약 기록을 불러오지 못했어요'), loaded: true });
      return;
    }
    set({ byMatch: Object.fromEntries((data ?? []).map((b) => [b.match_id, b])), loaded: true, error: null });
  },

  async save({ matchId, venueName, fee, bookingRef }) {
    const { data, error } = await supabase.rpc('save_match_booking', {
      p_match_id: matchId,
      p_venue_name: venueName,
      p_fee: fee,
      p_booking_ref: bookingRef ?? null,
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
}));
