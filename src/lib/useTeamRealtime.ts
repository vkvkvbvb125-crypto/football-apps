// src/lib/useTeamRealtime.ts — 팀 데이터 실시간 반영
// 다른 사람이 투표·경기 수정·팀 분배·입금 표시를 하면 Supabase Realtime(postgres_changes)으로 받아
// 해당 store 를 다시 불러온다. 변경이 몰려도 400ms 로 묶어 한 번만 부른다.
// 서버 쪽 준비: supabase/migrations/20261219000100_vote_order_realtime.sql (publication 등록). 없으면 이벤트가 안 올 뿐 앱은 그대로 동작.
// 놓친 변경(백그라운드·연결 끊김)은 앱이 포그라운드로 돌아올 때 한 번 다시 불러와 메운다.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';
import { useTeamStore } from '../features/team/stores/teamStore';
import { useAttendanceStore } from '../features/attendance/stores/attendanceStore';
import { useAssignmentStore } from '../features/assignment/stores/assignmentStore';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useBookingStore } from '../features/booking/bookingStore';
import { flushStoredRecords, useMatchdayStore } from '../features/matchday/stores/matchdayStore';
import { useOnline } from './online';

export function useTeamRealtime() {
  const teamId = useTeamStore((s) => s.activeTeam?.team.id);
  const membershipId = useTeamStore((s) => s.activeTeam?.membershipId);
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');

  // 연결이 돌아오면 기기에 보관한 경기 기록부터 바로 올린다 (어느 화면을 보고 있든)
  const online = useOnline((s) => s.online);
  useEffect(() => {
    if (!online) return;
    const { matchId, load } = useMatchdayStore.getState();
    if (matchId) void load(matchId);
    void flushStoredRecords();
  }, [online]);

  useEffect(() => {
    if (!teamId || !membershipId) return;
    const timers: Record<string, ReturnType<typeof setTimeout>> = {};
    const later = (key: string, fn: () => void) => {
      clearTimeout(timers[key]);
      timers[key] = setTimeout(fn, 400);
    };
    const reloadMatches = () => later('matches', () => useAttendanceStore.getState().loadMatches());
    const reloadAssignments = () => later('assignments', () => useAssignmentStore.getState().loadAssignments());
    const reloadSettlements = () => later('settlements', () => useSettlementStore.getState().load(teamId, membershipId));

    const reloadBookings = () => later('bookings', () => useBookingStore.getState().load(teamId));
    // 매치데이 기록 — 지금 띄운 경기만. 기기에 보관 중인 기록이 있으면 이때 다시 올린다
    const reloadMatchday = () =>
      later('matchday', () => {
        const { matchId, load } = useMatchdayStore.getState();
        if (matchId) load(matchId);
      });
    // 다른 기기에서 팀장이 바뀌거나 내보내졌는지 — 역할이 바뀌면 각 store 가 팀장만 보는 자료를 지운다
    const reloadMe = () => later('me', () => useTeamStore.getState().loadMemberships());
    useBookingStore.getState().load(teamId);

    const byTeam = `team_id=eq.${teamId}`;
    // attendance_votes / team_assignments / settlement_shares 에는 team_id 가 없다 — RLS 가 내 팀 행만 보내 준다
    const channel = supabase
      .channel(`team-${teamId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: byTeam }, () => {
        reloadMatches();
        if (isAdmin) reloadSettlements(); // 다른 기기에서 끝냈으면 '정산할 경기'도 바뀐다
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_votes' }, reloadMatches)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_assignments' }, reloadAssignments)
      // 정산 변경에는 행 전체(계좌 포함)가 실려 온다 — 팀장만 구독하고, 팀원은 자기 납부 행만 듣는다
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlement_shares', ...(isAdmin ? {} : { filter: `team_member_id=eq.${membershipId}` }) }, reloadSettlements)
      // 예약 대관비가 바뀌면 정산 금액도 서버에서 다시 계산되므로 둘 다
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_bookings', filter: byTeam }, () => {
        reloadBookings();
        reloadSettlements();
      });
    // 내 멤버 행 (publication 에 넣는 SQL 은 docs/server-approval/04 — 그 전에는 앱으로 돌아올 때와 멤버 목록을 읽을 때 알아챈다)
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'team_members', filter: `id=eq.${membershipId}` }, reloadMe);
    // 지워진 행은 조건으로 거를 수 없고 id 만 실려 온다
    channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'team_members' }, (p) => { if ((p.old as { id?: string }).id === membershipId) reloadMe(); });
    if (isAdmin) channel.on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter: byTeam }, reloadSettlements);
    channel.subscribe();
    // 매치데이 기록 테이블은 따로 구독 — 마이그레이션 전 서버에서 없는 테이블 구독이 실패해도 위 채널(투표·정산)은 살아 있게
    const matchdayChannel = supabase.channel(`matchday-${teamId}`);
    ['match_checkins', 'match_mvp_votes'].forEach((table) =>
      matchdayChannel.on('postgres_changes', { event: '*', schema: 'public', table, filter: byTeam }, reloadMatchday)
    );
    // 판·점수·골에는 team_id 가 없다 — RLS 가 내 팀 행만 보내 준다
    ['match_games', 'match_game_scores', 'match_goals'].forEach((table) =>
      matchdayChannel.on('postgres_changes', { event: '*', schema: 'public', table }, reloadMatchday)
    );
    matchdayChannel.subscribe();

    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      reloadMe();
      reloadMatches();
      reloadSettlements();
      reloadBookings();
      reloadMatchday();
    });

    return () => {
      Object.values(timers).forEach(clearTimeout);
      appState.remove();
      supabase.removeChannel(channel);
      supabase.removeChannel(matchdayChannel);
    };
  }, [teamId, membershipId, isAdmin]);
}
