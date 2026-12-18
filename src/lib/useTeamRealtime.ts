// src/lib/useTeamRealtime.ts — 팀 데이터 실시간 반영
// 다른 사람이 투표·경기 수정·팀 분배·입금 표시를 하면 Supabase Realtime(postgres_changes)으로 받아
// 해당 store 를 다시 불러온다. 변경이 몰려도 400ms 로 묶어 한 번만 부른다.
// 서버 쪽 준비: supabase/migrations/20261219_vote_order_realtime.sql + 20261220_realtime_more_tables.sql (publication 등록). 없으면 이벤트가 안 올 뿐 앱은 그대로 동작.
// 놓친 변경(백그라운드·연결 끊김)은 앱이 포그라운드로 돌아올 때 한 번 다시 불러와 메운다.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';
import { useTeamStore } from '../features/team/stores/teamStore';
import { useAttendanceStore } from '../features/attendance/stores/attendanceStore';
import { useAssignmentStore } from '../features/assignment/stores/assignmentStore';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useBookingStore } from '../features/booking/bookingStore';
import { useAnnouncementsStore } from '../features/announcements/stores/announcementsStore';
import { usePollsStore } from '../features/polls/stores/pollsStore';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { useAuthStore } from '../features/auth/stores/authStore';

export function useTeamRealtime() {
  const teamId = useTeamStore((s) => s.activeTeam?.team.id);
  const membershipId = useTeamStore((s) => s.activeTeam?.membershipId);
  const userId = useAuthStore((s) => s.session?.user.id);

  useEffect(() => {
    if (!teamId || !membershipId || !userId) return;
    const timers: Record<string, ReturnType<typeof setTimeout>> = {};
    const later = (key: string, fn: () => void) => {
      clearTimeout(timers[key]);
      timers[key] = setTimeout(fn, 400);
    };
    const reloadMatches = () => later('matches', () => useAttendanceStore.getState().loadMatches());
    const reloadAssignments = () => later('assignments', () => useAssignmentStore.getState().loadAssignments());
    const reloadSettlements = () => later('settlements', () => useSettlementStore.getState().load(teamId, membershipId));

    const reloadBookings = () => later('bookings', () => useBookingStore.getState().load(teamId));
    const reloadAnnouncements = () => later('announcements', () => useAnnouncementsStore.getState().loadAnnouncements());
    const reloadPolls = () => later('polls', () => usePollsStore.getState().loadPolls());
    const reloadMembers = () => later('members', () => useTeamStore.getState().loadMembers());
    const reloadNotifications = () => later('notifications', () => useNotificationsStore.getState().load());
    const reloadAll = () => {
      reloadMatches();
      reloadAssignments();
      reloadSettlements();
      reloadBookings();
      reloadAnnouncements();
      reloadPolls();
      reloadMembers();
      reloadNotifications();
    };
    useBookingStore.getState().load(teamId);

    let connectedOnce = false;
    const byTeam = `team_id=eq.${teamId}`;
    // attendance_votes / team_assignments / settlement_shares 에는 team_id 가 없다 — RLS 가 내 팀 행만 보내 준다
    const channel = supabase
      .channel(`team-${teamId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: byTeam }, reloadMatches)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_votes' }, reloadMatches)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_assignments' }, reloadAssignments)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter: byTeam }, reloadSettlements)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlement_shares' }, reloadSettlements)
      // 예약 대관비가 바뀌면 정산 금액도 서버에서 다시 계산되므로 둘 다
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_bookings', filter: byTeam }, () => {
        reloadBookings();
        reloadSettlements();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements', filter: byTeam }, reloadAnnouncements)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'polls', filter: byTeam }, reloadPolls)
      // poll_responses 에는 team_id 가 없다 — RLS 로 내 팀 것만 온다
      .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_responses' }, reloadPolls)
      // 가입·탈퇴·역할/실력 변경 → 명단, 인원이 바뀌면 참석 집계(미투표 수)도 달라진다
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_members', filter: byTeam }, () => {
        reloadMembers();
        reloadMatches();
      })
      // 알림벨: 엣지 함수가 notifications 에 넣는 순간 배지가 뜨게
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, reloadNotifications)
      .subscribe((status) => {
        // 끊겼다가 다시 붙으면(네트워크 전환·절전) 그 사이 놓친 변경을 한 번에 메운다. 첫 연결은 화면이 이미 불러옴.
        if (status === 'SUBSCRIBED') {
          if (connectedOnce) reloadAll();
          connectedOnce = true;
        }
      });

    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      reloadAll();
    });

    return () => {
      Object.values(timers).forEach(clearTimeout);
      appState.remove();
      supabase.removeChannel(channel);
    };
  }, [teamId, membershipId, userId]);
}
