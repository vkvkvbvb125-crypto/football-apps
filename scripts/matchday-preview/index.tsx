// 매치데이 세 단계 캡처용 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (scripts/ 아래, 앱 진입점은 index.ts).
// 다른 탭으로 열기: &tab=home|attendance|settlement|team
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
import { useAnnouncementsStore } from '../../src/features/announcements/stores/announcementsStore';
import { usePollsStore } from '../../src/features/polls/stores/pollsStore';
import { useMatchdayStore } from '../../src/features/matchday/stores/matchdayStore';
import { useAppFonts } from '../../src/lib/fonts';
import { ToastHost } from '../../src/components/Toast';
import { RootNavigator } from '../../src/navigation/RootNavigator';
import { useAuthStore } from '../../src/features/auth/stores/authStore';
import { useOnboardingStore } from '../../src/features/onboarding/stores/onboardingStore';

const q = new URLSearchParams(globalThis.location?.search ?? '').get('phase') ?? 'pre';
// autopost = 총무가 종료를 안 눌렀는데 시간이 지나 '종료 후'가 된 경기 + 서버 테이블 없음(기기 보관 모드)
const autoPost = q === 'autopost';
const phase = autoPost ? 'post' : q;
// 일반 회원으로 보기: &role=member
const role = new URLSearchParams(globalThis.location?.search ?? '').get('role') === 'member' ? ('member' as const) : ('admin' as const);
const tab = new URLSearchParams(globalThis.location?.search ?? '').get('tab');
// &open=create — 일정 탭에서 경기 만들기 시트를 연 채로 (시트 캡처용)
const open = new URLSearchParams(globalThis.location?.search ?? '').get('open');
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
const team = { id: 't1', name: 'FC 성수유나이티드', invite_code: 'SEONG-7Q2M', home_place_name: '성동구 성수동2가', home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' as const, created_by: 'u1', created_at: iso(now) };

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
// 이후 일정을 실제처럼: 일요일 오전 대외전(모집 중)
const sunday = { ...match, id: 'g3', match_date: iso(kstToday20 + 4 * 24 * H - 11 * H), location: '성수 하이퍼풋살 2구장', match_type: 'external' as const, opponent_name: 'FC 왕십리', capacity: 12, status: 'open' as const,
  votes: members.slice(0, 7).map((m, i) => ({ id: `s${i}`, match_id: 'g3', team_member_id: m.id, status: 'attend' as const, updated_at: iso(now - i * H) })) };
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
// &state=empty(경기 없음)|error(불러오기 실패)|loading(불러오는 중) — 빈·오류·로딩 상태 캡처용
const state = new URLSearchParams(globalThis.location?.search ?? '').get('state');
useAttendanceStore.setState({ teamId: 't1', matches: state ? [] : [match, sunday, nextWeek], loaded: state !== 'loading', error: state === 'error' ? '일정을 불러오지 못했습니다.' : null, loadMatches: noop, vote: noop, updateMatchStatus: noop });
useAssignmentStore.setState({ assignments, loaded: true, loadAssignments: noop, randomize: noop });
// &settle=1 — 진행 중인 정산 + 미등록 경기 하나 (정산 화면 캡처용)
const settleQ = new URLSearchParams(globalThis.location?.search ?? '').get('settle');
const settle = settleQ === '1';
// &settle=pending — 정산 미등록 경기만 (계좌 입력 단계 캡처용)
const share = (i: number, paid: boolean, markedPaid = false) => ({ id: `s${i}`, teamMemberId: members[i].id, guestName: null, name: members[i].displayName, amount: 15000, exempt: false, paid, markedPaid, isMe: i === 0 });
useSettlementStore.setState({
  load: noop, loaded: true,
  // &past=1 — 지난 정산 두 건
  past: new URLSearchParams(globalThis.location?.search ?? '').get('past') === '1'
    ? [1, 2].map((k) => ({ id: `ps${k}`, matchId: `gp${k}`, totalAmount: 120000 + k * 10000, perPerson: 12000 + k * 1000, surplus: 0, memo: k === 1 ? '12월 둘째 주 구장비' : '12월 첫째 주 구장비', bankName: '카카오뱅크', accountNo: '3333-01-1234567', accountHolder: '김민준', status: 'done' as const, createdAt: iso(now - k * 7 * 24 * H), bookingFee: null, shares: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => share(i, true)) }))
    : [],
  current: settle ? { id: 'st1', matchId: 'g0', totalAmount: 150000, perPerson: 15000, surplus: 0, memo: '12월 구장비', bankName: '카카오뱅크', accountNo: '3333-01-1234567', accountHolder: '김민준', status: 'open', createdAt: iso(now - 26 * H), bookingFee: null,
    shares: [share(0, false), share(1, true), share(2, true), share(3, false, true), share(4, false, true), share(5, true), share(6, false), share(7, true), share(8, false), share(9, true)] } : null,
  pendingMatches: settle || settleQ === 'pending' ? [{ matchId: 'g9', label: '12월 20일 (토) 자체전', attendCount: 10, daysSince: 4 }] : [],
});
useNotificationsStore.setState({ load: noop });
useAnnouncementsStore.setState({ loaded: true, loadAnnouncements: noop, announcements: [
  { id: 'a1', team_id: 't1', author_id: 'm1', title: '1월 회비 2만 원 · 25일까지 입금 부탁드려요', body: '구장비 인상분 반영했어요. 계좌는 정산 탭에 있어요.', is_pinned: true, created_at: iso(now - 30 * H), updated_at: iso(now - 30 * H) },
  { id: 'a2', team_id: 't1', author_id: 'm1', title: '27일 일요일 FC 왕십리 친선전 확정', body: '오전 9시까지 성수 하이퍼풋살 2구장으로 와주세요. 흰 상의 챙기기.', is_pinned: false, created_at: iso(now - 52 * H), updated_at: iso(now - 52 * H) },
  { id: 'a3', team_id: 't1', author_id: 'm1', title: '새 팀원 서우진 님 환영해요', body: '포지션은 피보, 다음 주부터 같이 뜁니다.', is_pinned: false, created_at: iso(now - 120 * H), updated_at: iso(now - 120 * H) },
] });
usePollsStore.setState({ loaded: true, loadPolls: noop, polls: [
  { id: 'p1', team_id: 't1', author_id: 'm1', question: '연말 회식 언제가 좋을까요?', options: ['12월 27일 (일) 저녁', '12월 30일 (수) 경기 후', '1월 3일 (토) 저녁'], deadline: iso(now + 50 * H), created_at: iso(now - 20 * H),
    responses: ['m2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'].map((id, i) => ({ id: `pr${i}`, poll_id: 'p1', team_member_id: id, option_index: [1, 1, 0, 1, 2, 1, 0, 1][i], updated_at: iso(now - i * H) })) },
] });

useBookingStore.setState({ load: noop });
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

// 로그인 화면(실제 RootNavigator, 로그인 전 상태): &screen=login
const loginScreen = new URLSearchParams(globalThis.location?.search ?? '').get('screen') === 'login';
if (loginScreen) {
  useAuthStore.setState({ session: null, initialized: true });
  useOnboardingStore.setState({ loaded: true, seen: true, checkSeen: noop });
}

const nav = createNavigationContainerRef<any>();
function Preview() {
  useAppFonts();
  if (loginScreen)
    return (
      <SafeAreaProvider>
        <RootNavigator />
      </SafeAreaProvider>
    );
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bgRoot }}>
        <NavigationContainer ref={nav} theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } }} onReady={() => (open === 'create' ? nav.navigate('Attendance', { openCreate: true }) : nav.navigate(({ home: 'Home', attendance: 'Attendance', settlement: 'Settlement', team: 'Team' } as Record<string, string>)[tab ?? ''] ?? 'Matchday'))}>
          <MainTabNavigator />
        </NavigationContainer>
        <ToastHost />
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
