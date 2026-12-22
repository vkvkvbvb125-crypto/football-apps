// 홈 전후 캡처 진입점 — 샘플 데이터만 쓰고 서버에는 가지 않는다. ?v=after 면 시안.
import { registerRootComponent } from 'expo';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { MainTabNavigator } from './src/navigation/MainTabNavigator';
import { colors } from './src/theme';
import { useTeamStore } from './src/features/team/stores/teamStore';
import { useAttendanceStore } from './src/features/attendance/stores/attendanceStore';
import { useSettlementStore } from './src/features/settlement/stores/settlementStore';
import { useNotificationsStore } from './src/features/notifications/stores/notificationsStore';
import { useAnnouncementsStore } from './src/features/announcements/stores/announcementsStore';
import { usePollsStore } from './src/features/polls/stores/pollsStore';
import { useAppFonts } from './src/lib/fonts';

const noop = async () => {};
const H = 3600_000;
const now = Date.now();
const k = new Date(now + 9 * H);
const today20 = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), 20 - 9);
const iso = (t: number) => new Date(t).toISOString();

const NAMES = ['김민준', '이서준', '박도윤', '최예준', '정시우', '강하준', '조지호', '윤주원', '장지후', '임준우', '한도현', '오건우', '서우진'];
const members = NAMES.map((n, i) => ({ id: `m${i + 1}`, userId: `u${i + 1}`, role: i === 0 ? 'admin' : 'member', skillTag: ['상', '중', '하'][i % 3], position: null, displayName: n, avatarUrl: null }));
const team = { id: 't1', name: 'FC 킥데이', invite_code: 'X', sport: 'futsal', created_by: 'u1', created_at: iso(now) };
// from~to 번째 멤버가 참석
const match = (id: string, days: number, location: string, from: number, to: number, extra = {}) => ({
  id, team_id: 't1', match_date: iso(today20 + days * 24 * H), location, address: null, latitude: 37.5, longitude: 127, place_category: null,
  vote_deadline: null, status: 'open', quarter_minutes: 12, team_count: 2, capacity: 10, venue_id: null, location_pending: false, match_type: 'intra', opponent_name: null, created_by: 'm1', created_at: iso(now),
  votes: members.slice(from, to).map((m, i) => ({ id: `${id}${i}`, match_id: id, team_member_id: m.id, status: 'attend', updated_at: iso(now - (20 - i) * H) })), ...extra,
});
const next = match('g1', 2, '잠실 풋살파크 A구장', 1, 9, { vote_deadline: iso(today20 + 24 * H) });
next.votes.push({ id: 'g1x', match_id: 'g1', team_member_id: 'm10', status: 'absent', updated_at: iso(now) });

useTeamStore.setState({ activeTeam: { membershipId: 'm1', role: 'admin', team }, members, loaded: true, loadMembers: noop, loadMemberships: noop } as any);
useAttendanceStore.setState({
  teamId: 't1', loaded: true, loadMatches: noop,
  // 응답 후 화면을 찍으려고 화면 안에서만 내 표를 바꾼다
  // 움직임 시안(m=1): 서버 응답이 1.2초 걸리는 상황 — 화면은 그 전에 바뀌어야 한다
  vote: async (matchId: string, status: string) => (new URLSearchParams(location.search).get('m') === '1' && await new Promise((r) => setTimeout(r, 1200)), useAttendanceStore.setState((st: any) => ({
    matches: st.matches.map((m: any) => m.id !== matchId ? m : { ...m, votes: [...m.votes.filter((v: any) => v.team_member_id !== 'm1'), { id: 'me', match_id: matchId, team_member_id: 'm1', status, updated_at: iso(Date.now()) }] }),
  }))),
  matches: [next, match('g2', 7, '성수 풋살아레나', 1, 6), match('g3', 14, '잠실 풋살파크 B구장', 1, 4, { match_type: 'external', opponent_name: '레드폭스' })],
} as any);
const share = (i: number, paid: boolean, markedPaid = false) => ({ id: `s${i}`, teamMemberId: `m${i}`, guestName: null, name: NAMES[i - 1], amount: 12000, exempt: false, paid, markedPaid, isMe: i === 1 });
useSettlementStore.setState({
  load: noop, loaded: true, past: [],
  current: {
    id: 'st1', matchId: 'g0', totalAmount: 120000, perPerson: 12000, surplus: 0, memo: '12월 15일 경기', bankName: '카카오뱅크', accountNo: '3333-01-1234567', accountHolder: '김민준', status: 'open', createdAt: iso(now), bookingFee: null,
    shares: [share(1, false), ...[2, 3, 4, 5, 6].map((i) => share(i, true)), share(7, false, true), share(8, false, true), share(9, false), share(10, false)],
  },
} as any);
useNotificationsStore.setState({ load: noop } as any);
useAnnouncementsStore.setState({ loaded: true, loadAnnouncements: noop, announcements: [{ id: 'a1', team_id: 't1', author_id: 'u1', title: '이번 주는 조끼를 꼭 챙겨주세요', body: '', is_pinned: true, created_at: iso(now), updated_at: iso(now) }] } as any);
usePollsStore.setState({ loaded: true, loadPolls: noop, polls: [{ id: 'p1', team_id: 't1', author_id: 'u1', question: '연말 회식 언제가 좋아요?', options: ['12월 26일', '12월 27일'], deadline: null, created_at: iso(now), responses: [2, 3, 4, 5, 6, 7].map((i) => ({ id: `r${i}`, poll_id: 'p1', team_member_id: `m${i}`, option_index: 0, updated_at: iso(now) })) }] } as any);

function Preview() {
  useAppFonts();
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bgRoot }}>
        <NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } }}>
          <MainTabNavigator />
        </NavigationContainer>
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
