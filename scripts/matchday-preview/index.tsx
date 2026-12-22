// 매치데이 세 단계 캡처용 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (scripts/ 아래, 앱 진입점은 index.ts).
// 홈 탭으로 열기: &tab=home (다른 탭: &tab=Attendance|Settlement|Team)
// 실제 MainTabNavigator·MatchdayScreen 을 가짜 데이터로 띄운다. 스토어의 불러오기 함수는 아무것도 안 하게 바꿔 네트워크·DB 를 쓰지 않는다.
// 실행 방법: scripts/matchday-preview/capture.mjs 참고. 주소 ?phase=pre|day|post
import { registerRootComponent } from 'expo';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { MainTabNavigator } from '../../src/navigation/MainTabNavigator';
import { colors } from '../../src/theme';
import { useTeamStore } from '../../src/features/team/stores/teamStore';
import { useAttendanceStore } from '../../src/features/attendance/stores/attendanceStore';
import { useAssignmentStore } from '../../src/features/assignment/stores/assignmentStore';
import { useSettlementStore } from '../../src/features/settlement/stores/settlementStore';
import { useNotificationsStore } from '../../src/features/notifications/stores/notificationsStore';
import { useBookingStore } from '../../src/features/booking/bookingStore';
import { useMatchdayStore } from '../../src/features/matchday/stores/matchdayStore';
import { useAppFonts } from '../../src/lib/fonts';
import { useAnnouncementsStore } from '../../src/features/announcements/stores/announcementsStore';
import { usePollsStore } from '../../src/features/polls/stores/pollsStore';

const q = new URLSearchParams(globalThis.location?.search ?? '').get('phase') ?? 'pre';
// autopost = 총무가 종료를 안 눌렀는데 시간이 지나 '종료 후'가 된 경기 + 서버 테이블 없음(기기 보관 모드)
const autoPost = q === 'autopost';
const phase = autoPost ? 'post' : q;
// 일반 회원으로 보기: &role=member
const role = new URLSearchParams(globalThis.location?.search ?? '').get('role') === 'member' ? ('member' as const) : ('admin' as const);
const tab = new URLSearchParams(globalThis.location?.search ?? '').get('tab');
const noop = async () => {};
const H = 3600_000;
const now = Date.now();
const kstToday20 = (() => {
  const k = new Date(now + 9 * H);
  return Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), 20 - 9);
})();
const iso = (t: number) => new Date(t).toISOString();

const NAMES = ['김민준', '이서준', '박도윤', '최예준', '정시우', '강하준', '조지호', '윤주원', '장지후', '임준우', '한도현', '오건우', '서우진'];
const members = NAMES.map((n, i) => ({
  id: `m${i + 1}`, userId: `u${i + 1}`, role: i === 0 ? ('admin' as const) : ('member' as const),
  skillTag: (['상', '중', '하'] as const)[i % 3], position: null, displayName: n, avatarUrl: null,
}));
const team = { id: 't1', name: 'FC 킥데이', invite_code: 'X', home_place_name: null, home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' as const, created_by: 'u1', created_at: iso(now) };

const matchDate = autoPost ? now - 5 * H : phase === 'pre' ? kstToday20 + 2 * 24 * H : phase === 'day' ? kstToday20 : kstToday20 - 24 * H;
const match = {
  id: 'g1', team_id: 't1', match_date: iso(matchDate), location: '잠실 풋살파크 A구장', address: null, latitude: null, longitude: null,
  place_category: null, vote_deadline: phase === 'pre' ? iso(matchDate - 24 * H) : null, status: phase === 'post' && !autoPost ? ('completed' as const) : ('open' as const),
  quarter_minutes: 12, team_count: 2, capacity: 10, venue_id: null, location_pending: false, match_type: 'intra' as const, opponent_name: null,
  created_by: 'm1', created_at: iso(now),
  // 앞 11명 참석(정원 10 → 1명 대기), 1명 불참, 나머지 미응답. 총무(m1)는 경기 전 화면에서 아직 미응답
  votes: members.slice(phase === 'pre' ? 1 : 0, 12).map((m, i) => ({
    id: `v${i}`, match_id: 'g1', team_member_id: m.id, status: i === 11 ? ('absent' as const) : ('attend' as const), updated_at: iso(now - (20 - i) * H),
  })),
};
// 자동으로 뜬 경기 말고 다음 주 경기 — 팀을 미리 나눠 볼 수 있어야 한다
const nextWeek = { ...match, id: 'g2', match_date: iso(kstToday20 + 7 * 24 * H), status: 'open' as const, votes: match.votes.map((v) => ({ ...v, match_id: 'g2' })) };
const confirmed = match.votes.filter((v) => v.status === 'attend').slice(0, 10).map((v) => v.team_member_id);
const split = (matchId: string) => confirmed.map((id, i) => ({ id: `${matchId}-${i}`, match_id: matchId, team_member_id: id, group_label: i % 2 ? 'B' : 'A', updated_at: iso(now) }));
// 경기 전 총무 화면은 아직 안 나눈 상태, 일반 회원 화면은 나눠 둔 명단을 보는 상태
const assignments = [...(phase === 'pre' && role === 'admin' ? [] : split('g1')), ...split('g2')];
const goal = (i: number, quarter: number, side: string, scorer: string | null, assist: string | null) => ({
  id: `goal${i}`, match_id: 'g1', quarter, side, scorer_id: scorer, assist_id: assist, created_at: iso(now - (10 - i) * 60_000),
});
const goals = phase === 'pre' ? [] : [goal(1, 1, 'A', 'm3', 'm5'), goal(2, 1, 'B', 'm2', null), goal(3, 2, 'A', 'm3', null)].concat(phase === 'post' ? [goal(4, 3, 'A', 'm7', 'm3'), goal(5, 4, 'B', 'm4', 'm6')] : []);
const quarters = phase === 'day' ? [{ match_id: 'g1', quarter: 1, ended_at: iso(now) }] : phase === 'post' ? [1, 2, 3, 4].map((q) => ({ match_id: 'g1', quarter: q, ended_at: iso(now) })) : [];
const checkins = phase === 'pre' ? [] : confirmed.slice(0, phase === 'day' ? 7 : 10).filter((id) => phase === 'post' || id !== 'm1').map((id) => ({ match_id: 'g1', team_id: 't1', team_member_id: id, checked_in_at: iso(now) }));
const mvpVotes = phase === 'post' ? ['m3', 'm3', 'm3', 'm7', 'm4'].map((c, i) => ({ match_id: 'g1', team_id: 't1', voter_id: `m${i + 5}`, candidate_id: c, updated_at: iso(now) })) : [];
const memberRecords = members.map((m, i) => ({ team_member_id: m.id, team_id: 't1', goals: [0, 1, 7, 3, 2, 0, 4][i] ?? 0, assists: [0, 0, 3, 0, 5, 2, 1][i] ?? 0, wins: 0, draws: 0, losses: 0, attend_count: 8, checkins: 8, mvps: [0, 0, 3, 1, 0, 0, 1][i] ?? 0 }));

useTeamStore.setState({ activeTeam: { membershipId: 'm1', role, team }, members, loaded: true, loadMembers: noop, loadMemberships: noop });
useAttendanceStore.setState({ teamId: 't1', matches: [match, nextWeek], loaded: true, loadMatches: noop, vote: noop, updateMatchStatus: noop });
useAssignmentStore.setState({ assignments, loaded: true, loadAssignments: noop, randomize: noop });
useSettlementStore.setState({ load: noop, loaded: true, current: null, past: [] });
useNotificationsStore.setState({ load: noop });
useBookingStore.setState({ load: noop });
// 팀·홈 화면의 공지·투표 — 가짜 공지 2건, 투표는 없음 (불러오기 대기 화면 대신)
const notice = (id: string, title: string, body: string, pinned: boolean, ago: number) =>
  ({ id, team_id: 't1', author_id: 'm1', title, body, is_pinned: pinned, created_at: iso(now - ago * H), updated_at: iso(now - ago * H) }) as any;
useAnnouncementsStore.setState({ loaded: true, loadAnnouncements: noop, announcements: [notice('a1', '12월 회비 안내', '이번 달 회비는 2만 원이에요. 24일까지 보내주세요.', true, 30), notice('a2', '연말 친선전 상대 구해요', '아는 팀 있으면 총무에게 알려주세요.', false, 70)] });
usePollsStore.setState({ loaded: true, loadPolls: noop, polls: [] });
// 서버가 거절해 기기에만 남은 기록이 있는 상태: &stuck=1
const stuck = new URLSearchParams(globalThis.location?.search ?? '').has('stuck')
  ? { stuck: 1, stuckElsewhere: 2, device: 'failed' as const, error: '기록 1건을 서버에 올리지 못했어요 · 이 기기에만 남아 있어요: 득점자가 이 팀 멤버가 아닙니다.' }
  : { stuck: 0, stuckElsewhere: 0, error: null };
useMatchdayStore.setState({
  // 서버 없이 화면에만 더한다 ('골!' 효과 확인용)
  addGoal: async (g) =>
    useMatchdayStore.setState((st) => ({ goals: [...st.goals, { ...goal(st.goals.length + 1, g.quarter, g.side, g.scorerId, g.assistId), id: `new${st.goals.length}` }] })),
  load: async (matchId: string) =>
    useMatchdayStore.setState({ teamId: 't1', matchId, goals, quarters, checkins, mvpVotes: phase === 'post' ? mvpVotes : [], memberRecords, available: !autoPost, noTables: autoPost, pending: autoPost ? goals.length : 0, ...stuck }),
});

const nav = createNavigationContainerRef<any>();
function Preview() {
  useAppFonts();
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bgRoot }}>
        <NavigationContainer ref={nav} theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } }} onReady={() => nav.navigate(tab === 'home' ? 'Home' : tab ?? 'Matchday')}>
          <MainTabNavigator />
        </NavigationContainer>
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
