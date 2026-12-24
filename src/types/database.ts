import type { Sport } from '../lib/sport';

export type TeamRole = 'admin' | 'member';
export type SkillTag = '상' | '중' | '하';
export type MatchStatus = 'open' | 'locked' | 'completed';
/** 자체전 / 대외전 */
export type MatchType = 'intra' | 'external';
/** 예약 대관비 → 정산 반영 결과 */
export type BookingSync = 'no_settlement' | 'updated' | 'unchanged' | 'locked' | 'unlinked';
export type AttendanceStatus = 'attend' | 'absent' | 'undecided';
/** 팀장 설정. 팀 분배 균형 계산에 사용 (3 상 / 2 중 / 1 하) */
export type SkillLevel = 1 | 2 | 3;
export type SettlementStatus = 'open' | 'done' | 'skipped';
export type FeeMode = 'per_match' | 'monthly';

/** 내가 계정을 지우면 그 팀이 어떻게 되는지 (내가 팀장이거나 혼자인 팀만) */
export type AccountDeletionTeam = { team_id: string; team_name: string } & (
  | { action: 'handover'; heir_id: string; heir_name: string; other_admins: number }
  | { action: 'delete'; other_members: number }
);

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          kakao_id: string | null;
          display_name: string;
          avatar_url: string | null;
          push_token: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          kakao_id?: string | null;
          display_name: string;
          avatar_url?: string | null;
          push_token?: string | null;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
        Relationships: [];
      };
      teams: {
        Row: {
          id: string;
          name: string;
          invite_code: string;
          home_place_name: string | null;
          home_address: string | null;
          home_latitude: number | null;
          home_longitude: number | null;
          /** 종목 — 팀 단위 고정 (20261219000300_team_sport.sql 적용 전 서버엔 없음) */
          sport?: Sport;
          created_by: string | null; // 계정 삭제 시 null (20261220000100)
          created_at: string;
        };
        Insert: {
          name: string;
          created_by: string;
          home_place_name?: string | null;
          home_address?: string | null;
          home_latitude?: number | null;
          home_longitude?: number | null;
          sport?: Sport;
        };
        Update: Partial<Database['public']['Tables']['teams']['Insert']>;
        Relationships: [];
      };
      team_members: {
        Row: {
          id: string;
          team_id: string;
          user_id: string;
          role: TeamRole;
          skill_tag: SkillTag | null;
          position: string | null;
          skill_level: SkillLevel;
          joined_at: string;
        };
        Insert: {
          team_id: string;
          user_id: string;
          role?: TeamRole;
          skill_tag?: SkillTag | null;
          position?: string | null;
          skill_level?: SkillLevel;
        };
        Update: Partial<Database['public']['Tables']['team_members']['Insert']>;
        Relationships: [];
      };
      matches: {
        Row: {
          id: string;
          team_id: string;
          match_date: string;
          location: string | null;
          address: string | null;
          latitude: number | null;
          longitude: number | null;
          place_category: string | null;
          vote_deadline: string | null;
          status: MatchStatus;
          quarter_minutes: number;
          team_count: number;
          capacity: number;
          venue_id: string | null;
          location_pending: boolean;
          /** 20261219000400_match_type.sql 적용 전 서버엔 없음 → 없으면 자체전 */
          match_type?: MatchType;
          opponent_name?: string | null;
          created_by: string | null; // 계정 삭제 시 null (20261220000100)
          created_at: string;
        };
        Insert: {
          team_id: string;
          match_date: string;
          location?: string | null;
          address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          place_category?: string | null;
          vote_deadline?: string | null;
          status?: MatchStatus;
          quarter_minutes?: number;
          team_count?: number;
          capacity?: number;
          venue_id?: string | null;
          location_pending?: boolean;
          match_type?: MatchType;
          opponent_name?: string | null;
          created_by: string;
        };
        Update: Partial<Database['public']['Tables']['matches']['Insert']>;
        Relationships: [];
      };
      attendance_votes: {
        Row: {
          id: string;
          match_id: string;
          team_member_id: string;
          status: AttendanceStatus;
          updated_at: string;
        };
        Insert: {
          match_id: string;
          team_member_id: string;
          status?: AttendanceStatus;
        };
        Update: Partial<Database['public']['Tables']['attendance_votes']['Insert']>;
        Relationships: [];
      };
      settlements: {
        Row: {
          id: string;
          match_id: string;
          team_id: string;
          total_amount: number;
          per_person: number;
          surplus: number;
          memo: string | null;
          bank_name: string | null;
          account_no: string | null;
          account_holder: string | null;
          status: SettlementStatus;
          created_by: string | null;
          created_at: string;
          completed_at: string | null;
          /** 이 정산 총액에 들어 있는 예약 대관비. null = 예약 기록과 연결 안 됨 (20261219000200_match_booking_settlement.sql) */
          booking_fee: number | null;
        };
        Insert: {
          match_id: string;
          team_id: string;
          total_amount: number;
          per_person: number;
          surplus?: number;
          memo?: string | null;
          bank_name?: string | null;
          account_no?: string | null;
          account_holder?: string | null;
          status?: SettlementStatus;
          created_by?: string | null;
          completed_at?: string | null;
        };
        Update: Partial<Database['public']['Tables']['settlements']['Insert']>;
        Relationships: [];
      };
      match_bookings: {
        Row: {
          match_id: string;
          team_id: string;
          venue_name: string;
          fee: number;
          booking_ref: string | null;
          memo: string | null;
          /** 외부 예약 페이지(http/https). 20261219000500_booking_link.sql 적용 전 서버엔 없음 */
          booking_url?: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      /** 팀 즐겨찾기 구장 (20261219000500_booking_link.sql). 읽기 팀 멤버, 쓰기 팀장 */
      favorite_venues: {
        Row: {
          id: string;
          team_id: string;
          name: string;
          default_fee: number | null;
          booking_url: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          team_id: string;
          name: string;
          default_fee?: number | null;
          booking_url?: string | null;
          created_by?: string | null;
        };
        Update: Partial<Database['public']['Tables']['favorite_venues']['Insert']>;
        Relationships: [];
      };
      settlement_shares: {
        Row: {
          id: string;
          settlement_id: string;
          team_member_id: string | null;
          guest_name: string | null;
          amount: number;
          exempt: boolean;
          marked_paid_at: string | null;
          confirmed_at: string | null;
        };
        Insert: {
          settlement_id: string;
          team_member_id?: string | null;
          guest_name?: string | null;
          amount: number;
          exempt?: boolean;
          marked_paid_at?: string | null;
          confirmed_at?: string | null;
        };
        Update: Partial<Database['public']['Tables']['settlement_shares']['Insert']>;
        Relationships: [];
      };
      venues: {
        Row: {
          id: string;
          name: string;
          address: string | null;
          latitude: number | null;
          longitude: number | null;
          is_indoor: boolean;
          is_partner: boolean;
          hourly_price: number | null;
          max_players: number | null;
          amenities: string[];
          used_by_teams: number;
          created_at: string;
        };
        Insert: {
          name: string;
          address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          is_indoor?: boolean;
          is_partner?: boolean;
          hourly_price?: number | null;
          max_players?: number | null;
          amenities?: string[];
          used_by_teams?: number;
        };
        Update: Partial<Database['public']['Tables']['venues']['Insert']>;
        Relationships: [];
      };
      venue_slots: {
        Row: {
          id: string;
          venue_id: string;
          slot_date: string;
          start_time: string;
          end_time: string;
          is_available: boolean;
          created_at: string;
        };
        Insert: {
          venue_id: string;
          slot_date: string;
          start_time: string;
          end_time: string;
          is_available?: boolean;
        };
        Update: Partial<Database['public']['Tables']['venue_slots']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'venue_slots_venue_id_fkey';
            columns: ['venue_id'];
            isOneToOne: false;
            referencedRelation: 'venues';
            referencedColumns: ['id'];
          },
        ];
      };
      waitlist: {
        Row: {
          id: string;
          match_id: string;
          team_member_id: string;
          position: number;
          created_at: string;
        };
        Insert: {
          match_id: string;
          team_member_id: string;
          position: number;
        };
        Update: Partial<Database['public']['Tables']['waitlist']['Insert']>;
        Relationships: [];
      };
      team_settings: {
        Row: {
          team_id: string;
          default_weekdays: number[];
          default_time: string | null;
          default_venue_id: string | null;
          default_capacity: number;
          fee_mode: FeeMode;
          default_fee: number | null;
          bank_name: string | null;
          account_no: string | null;
          account_holder: string | null;
          guest_allowed: boolean;
          guest_fee: number | null;
          join_approval_required: boolean;
          updated_at: string;
        };
        Insert: {
          team_id: string;
          default_weekdays?: number[];
          default_time?: string | null;
          default_venue_id?: string | null;
          default_capacity?: number;
          fee_mode?: FeeMode;
          default_fee?: number | null;
          bank_name?: string | null;
          account_no?: string | null;
          account_holder?: string | null;
          guest_allowed?: boolean;
          guest_fee?: number | null;
          join_approval_required?: boolean;
        };
        Update: Partial<Database['public']['Tables']['team_settings']['Insert']>;
        Relationships: [];
      };
      team_assignments: {
        Row: {
          id: string;
          match_id: string;
          team_member_id: string;
          group_label: string;
          updated_at: string;
        };
        Insert: {
          match_id: string;
          team_member_id: string;
          group_label: string;
        };
        Update: Partial<Database['public']['Tables']['team_assignments']['Insert']>;
        Relationships: [];
      };
      /** 매치데이 기록 — 20261221000200_matchday_records.sql 적용 전 서버엔 없음 (앱은 기기 안에서만 유지) */
      match_checkins: {
        Row: { match_id: string; team_id: string; team_member_id: string; checked_in_at: string };
        Insert: { match_id: string; team_id: string; team_member_id: string };
        Update: Partial<Database['public']['Tables']['match_checkins']['Insert']>;
        Relationships: [];
      };
      /** 판(쿼터)별 기록 — 20261220000200_match_records.sql. 쓰기는 record_match_goal·remove_match_goal·end_match_game */
      match_games: {
        Row: { id: string; match_id: string; game_no: number; created_by: string | null; created_at: string; ended_at: string | null };
        Insert: { match_id: string; game_no: number; created_by?: string | null; ended_at?: string | null };
        Update: Partial<Database['public']['Tables']['match_games']['Insert']>;
        Relationships: [];
      };
      match_game_scores: {
        Row: { game_id: string; group_label: string; score: number };
        Insert: { game_id: string; group_label: string; score?: number };
        Update: Partial<Database['public']['Tables']['match_game_scores']['Insert']>;
        Relationships: [
          { foreignKeyName: 'match_game_scores_game_id_fkey'; columns: ['game_id']; isOneToOne: false; referencedRelation: 'match_games'; referencedColumns: ['id'] },
        ];
      };
      match_goals: {
        Row: {
          id: string;
          game_id: string;
          /** 골이 들어간 쪽: 자체전 'A'~'E', 대외전 'US'/'OPP' */
          group_label: string;
          scorer_member_id: string | null;
          scorer_guest_name: string | null;
          assist_member_id: string | null;
          assist_guest_name: string | null;
          is_own_goal: boolean;
          minute: number | null;
          created_at: string;
        };
        Insert: { game_id: string; group_label: string };
        Update: Partial<Database['public']['Tables']['match_goals']['Insert']>;
        Relationships: [
          { foreignKeyName: 'match_goals_game_id_fkey'; columns: ['game_id']; isOneToOne: false; referencedRelation: 'match_games'; referencedColumns: ['id'] },
        ];
      };
      match_mvp_votes: {
        Row: { match_id: string; team_id: string; voter_id: string; candidate_id: string; updated_at: string };
        Insert: { match_id: string; team_id: string; voter_id: string; candidate_id: string; updated_at?: string };
        Update: Partial<Database['public']['Tables']['match_mvp_votes']['Insert']>;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          team_id: string;
          user_id: string;
          title: string;
          body: string;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          team_id: string;
          user_id: string;
          title: string;
          body: string;
          is_read?: boolean;
        };
        Update: Partial<Database['public']['Tables']['notifications']['Insert']>;
        Relationships: [];
      };
      announcements: {
        Row: {
          id: string;
          team_id: string;
          author_id: string | null; // 계정 삭제 시 null
          title: string;
          body: string;
          is_pinned: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          team_id: string;
          author_id: string;
          title: string;
          body: string;
          is_pinned?: boolean;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['announcements']['Insert']>;
        Relationships: [];
      };
      polls: {
        Row: {
          id: string;
          team_id: string;
          author_id: string | null; // 계정 삭제 시 null
          question: string;
          options: string[];
          deadline: string | null;
          created_at: string;
        };
        Insert: {
          team_id: string;
          author_id: string;
          question: string;
          options: string[];
          deadline?: string | null;
        };
        Update: Partial<Database['public']['Tables']['polls']['Insert']>;
        Relationships: [];
      };
      poll_responses: {
        Row: {
          id: string;
          poll_id: string;
          team_member_id: string;
          option_index: number;
          updated_at: string;
        };
        Insert: {
          poll_id: string;
          team_member_id: string;
          option_index: number;
        };
        Update: Partial<Database['public']['Tables']['poll_responses']['Insert']>;
        Relationships: [];
      };
    };
    Views: {
      /** 멤버 누적 기록 — 20261220000200_match_records.sql, checkins·mvps 는 20261221000200 에서 추가 */
      team_member_records: {
        Row: {
          team_member_id: string; team_id: string;
          goals: number; assists: number; wins: number; draws: number; losses: number; attend_count: number;
          checkins: number; mvps: number;
        };
        Relationships: [];
      };
      team_member_stats: {
        Row: {
          team_member_id: string;
          team_id: string;
          attend_count: number;
          vote_count: number;
          attendance_rate: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      // 20261221000100_account_deletion_handover.sql — p_plan 은 account_deletion_plan 결과 그대로. 그 사이 달라졌으면 'PLAN_CHANGED' 예외
      account_deletion_plan: {
        Args: Record<string, never>;
        Returns: AccountDeletionTeam[];
      };
      delete_my_account: {
        Args: { p_plan: AccountDeletionTeam[] };
        Returns: undefined;
      };
      // 매치데이 득점·쿼터 종료 (20261221000200_matchday_records.sql, 팀장 전용)
      record_match_goal: {
        Args: {
          p_id: string; p_match_id: string; p_game_no: number; p_group_label: string;
          p_scorer_member_id?: string | null; p_assist_member_id?: string | null; p_created_at?: string | null;
        };
        Returns: Database['public']['Tables']['match_goals']['Row'];
      };
      remove_match_goal: { Args: { p_id: string; p_match_id: string }; Returns: undefined };
      end_match_game: { Args: { p_match_id: string; p_game_no: number; p_ended_at?: string | null }; Returns: undefined };
      save_match_booking: {
        Args: { p_match_id: string; p_venue_name: string; p_fee: number; p_booking_ref?: string | null; p_memo?: string | null; p_booking_url?: string | null };
        Returns: { sync: BookingSync; settlement_id: string | null };
      };
      create_team: {
        Args: { p_name: string; p_sport?: Sport };
        Returns: Database['public']['Tables']['teams']['Row'];
      };
      join_team_by_invite: {
        Args: { p_invite_code: string };
        // 틀린 코드면 null (실패 횟수 기록 때문에 예외 대신 null을 돌려준다)
        Returns: Database['public']['Tables']['team_members']['Row'] | null;
      };
      /** 내가 팀장인 팀들의 초대 코드 (docs/server-approval/04 — 적용 전 서버엔 없음) */
      team_invite_codes: { Args: Record<string, never>; Returns: { team_id: string; invite_code: string }[] };
      /** 팀원별 실력, 팀장만 (docs/server-approval/04) */
      team_member_skills: { Args: { p_team_id: string }; Returns: { team_member_id: string; skill_tag: SkillTag | null }[] };
      /** 실력 레벨 (docs/server-approval/12 — 적용 전 서버엔 없음). 본인 것만 / 팀장만 */
      my_skill: { Args: { p_team_id: string }; Returns: { self_level: number | null; captain_level: number | null; goalkeeper: boolean }[] };
      set_my_skill: { Args: { p_team_id: string; p_level: number | null; p_goalkeeper: boolean }; Returns: undefined };
      team_skills: { Args: { p_team_id: string }; Returns: { team_member_id: string; self_level: number | null; captain_level: number | null }[] };
      set_member_skill: { Args: { p_member_id: string; p_level: number | null }; Returns: undefined };
      create_settlement: {
        Args: {
          p_match_id: string;
          p_total_amount: number;
          p_targets: { team_member_id?: string; guest_name?: string }[];
          p_memo: string | null;
          p_bank_name: string;
          p_account_no: string;
          p_account_holder: string;
        };
        Returns: string;
      };
    };
  };
}
