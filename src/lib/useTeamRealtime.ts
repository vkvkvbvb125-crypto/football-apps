// src/lib/useTeamRealtime.ts — 팀 데이터 실시간 반영
// 다른 사람이 투표·경기·팀 분배·정산·공지·멤버를 바꾸면 Supabase Realtime(postgres_changes)으로 받아
// 해당 store 를 다시 불러온다. 변경이 몰려도 400ms 로 묶어 한 번만 부른다.
// 채널은 표마다 따로 연다: 한 채널에 여러 표를 넣으면 그중 하나만 publication 에 없어도 서버가 채널 전체를 거절한다.
//   (예: team_members 는 docs/server-approval/04 전이라, 한 채널일 때는 투표·경기까지 오지 않았다)
// 서버 쪽 준비: 이미 있는 마이그레이션과 docs/server-approval/04·10. 없는 표는 그 표의 이벤트만 안 온다.
// 놓친 변경(백그라운드·연결 끊김)은 앱으로 돌아오거나 다시 이어질 때 전부 다시 불러와 메운다.
// 점검: node scripts/check-realtime.mjs
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';
import { useTeamStore } from '../features/team/stores/teamStore';
import { useAttendanceStore } from '../features/attendance/stores/attendanceStore';
import { useAssignmentStore } from '../features/assignment/stores/assignmentStore';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useBookingStore } from '../features/booking/bookingStore';
import { flushStoredRecords, useMatchdayStore } from '../features/matchday/stores/matchdayStore';
import { useAnnouncementsStore } from '../features/announcements/stores/announcementsStore';
import { usePollsStore } from '../features/polls/stores/pollsStore';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { useAuthStore } from '../features/auth/stores/authStore';
import { useOnline } from './online';

type Old = { id?: string; match_id?: string };

export function useTeamRealtime() {
  const teamId = useTeamStore((s) => s.activeTeam?.team.id);
  const membershipId = useTeamStore((s) => s.activeTeam?.membershipId);
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  const userId = useAuthStore((s) => s.session?.user.id);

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
    // 공지·투표·알림은 한 번이라도 본 뒤에만 — 아직이면 여는 화면이 스스로 부른다
    const reloadAnnouncements = () => later('announcements', () => useAnnouncementsStore.getState().loaded && useAnnouncementsStore.getState().loadAnnouncements());
    const reloadPolls = () => later('polls', () => usePollsStore.getState().loaded && usePollsStore.getState().loadPolls());
    const reloadNotices = () => later('notices', () => useNotificationsStore.getState().load());
    const reloadMembers = () => later('members', () => useTeamStore.getState().loadMembers());
    const reloadAll = () => {
      reloadMe(); // 멤버 목록도 함께 읽는다
      reloadMatches();
      reloadAssignments();
      reloadSettlements();
      reloadBookings();
      reloadMatchday();
      reloadAnnouncements();
      reloadPolls();
      reloadNotices();
    };
    useBookingStore.getState().load(teamId);

    /**
     * 표 하나를 듣는다. mine: 지워진 행이 지금 보는 자료인가.
     * 조건(filter)은 지워진 행에 듣지 않고(서버가 기본 키만 안다) 남의 팀 것도 id 만 실려 오므로, 삭제는 조건 없이 따로 받아 앱에서 거른다.
     * ponytail: 조건도 mine 도 없는 표(투표·편성·판·골)는 남의 팀 삭제에도 한 번 다시 읽는다. 서비스가 커지면 그 표에 team_id 를 둔다.
     */
    const listen = (table: string, filter: string | undefined, reload: () => void, mine?: (old: Old) => boolean) => {
      const channel = supabase
        .channel(`${table}-${teamId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter && { filter }) }, reload);
      if (mine) channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (p) => { if (mine(p.old as Old)) reload(); });
      let joined = false;
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        if (joined) reloadAll(); // 끊겼다 다시 이어졌다 — 그사이 놓친 것을 메운다
        joined = true;
      });
      return channel;
    };
    const byTeam = `team_id=eq.${teamId}`;
    const onMatchday = (old: Old) => old.match_id === useMatchdayStore.getState().matchId;
    const settlements = () => { const s = useSettlementStore.getState(); return [...(s.current ? [s.current] : []), ...s.others, ...s.past]; };
    const channels = [
      listen('matches', byTeam, () => {
        reloadMatches();
        if (isAdmin) reloadSettlements(); // 다른 기기에서 끝냈으면 '정산할 경기'도 바뀐다
      }, (old) => useAttendanceStore.getState().matches.some((m) => m.id === old.id)),
      // 조건이 없는 표에는 team_id 가 없다 — RLS 가 내 팀 행만 보내 준다
      listen('attendance_votes', undefined, reloadMatches),
      listen('team_assignments', undefined, reloadAssignments),
      // 정산 변경에는 행 전체(계좌 포함)가 실려 온다 — 팀장만 구독하고, 팀원은 자기 납부 행만 듣는다
      listen('settlement_shares', isAdmin ? undefined : `team_member_id=eq.${membershipId}`, reloadSettlements,
        isAdmin ? undefined : (old) => settlements().some((s) => s.shares.some((x) => x.id === old.id))),
      ...(isAdmin ? [listen('settlements', byTeam, reloadSettlements, (old) => settlements().some((s) => s.id === old.id))] : []),
      // 예약 대관비가 바뀌면 정산 금액도 서버에서 다시 계산되므로 둘 다
      listen('match_bookings', byTeam, () => {
        reloadBookings();
        reloadSettlements();
      }, (old) => !!useBookingStore.getState().byMatch[old.match_id ?? '']),
      // 멤버: 명단과 참석 집계(미응답 수). 명단의 내 역할이 다르거나 내가 없으면 loadMembers 가 내 역할부터 다시 읽는다
      listen('team_members', byTeam, () => {
        reloadMembers();
        reloadMatches();
      }, (old) => useTeamStore.getState().members.some((m) => m.id === old.id)),
      listen('announcements', byTeam, reloadAnnouncements, (old) => useAnnouncementsStore.getState().announcements.some((a) => a.id === old.id)),
      listen('polls', byTeam, reloadPolls, (old) => usePollsStore.getState().polls.some((x) => x.id === old.id)),
      listen('poll_responses', undefined, reloadPolls),
      ...(userId ? [listen('notifications', `user_id=eq.${userId}`, reloadNotices)] : []),
      // 매치데이 기록
      listen('match_checkins', byTeam, reloadMatchday, onMatchday),
      listen('match_mvp_votes', byTeam, reloadMatchday, onMatchday),
      listen('match_games', undefined, reloadMatchday),
      listen('match_game_scores', undefined, reloadMatchday),
      listen('match_goals', undefined, reloadMatchday),
    ];
    // 내 역할이 바뀌거나 내보내졌는지는 명단을 거치지 않고 바로 (publication 에 넣는 SQL 은 docs/server-approval/04)
    const me = supabase
      .channel(`me-${membershipId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'team_members', filter: `id=eq.${membershipId}` }, reloadMe)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'team_members' }, (p) => { if ((p.old as Old).id === membershipId) reloadMe(); });
    me.subscribe();
    channels.push(me);

    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') reloadAll(); });

    return () => {
      Object.values(timers).forEach(clearTimeout);
      appState.remove();
      channels.forEach((c) => void supabase.removeChannel(c));
    };
  }, [teamId, membershipId, isAdmin, userId]);
}
