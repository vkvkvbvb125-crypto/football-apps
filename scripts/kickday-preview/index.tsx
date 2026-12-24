// Kickday-Kit 홈(시안 20·21) 대조 캡처용 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (scripts/ 아래, 앱 진입점은 index.ts).
// 실제 MainTabNavigator·HomeScreen 을 시안과 같은 예시 데이터로 띄운다. 스토어 불러오기 함수는 아무것도 안 하게 바꿔 네트워크·DB 를 쓰지 않는다.
// 주소: ?role=admin(20) | ?role=member(21). 시계는 capture.mjs 가 2026-12-24 10:00 KST 로 고정한다.
import { registerRootComponent } from 'expo';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { MainTabNavigator } from '../../src/navigation/MainTabNavigator';
import { colors } from '../../src/theme';
import { useTeamStore } from '../../src/features/team/stores/teamStore';
import { useAttendanceStore } from '../../src/features/attendance/stores/attendanceStore';
import { useSettlementStore } from '../../src/features/settlement/stores/settlementStore';
import { useNotificationsStore } from '../../src/features/notifications/stores/notificationsStore';
import { useAnnouncementsStore } from '../../src/features/announcements/stores/announcementsStore';
import { usePollsStore } from '../../src/features/polls/stores/pollsStore';
import { useAppFonts } from '../../src/lib/fonts';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const role = params.get('role') === 'member' ? ('member' as const) : ('admin' as const);
const noop = async () => {};
const iso = (s: string) => new Date(s).toISOString();

// 시안 예시: 범준(나, 미응답) + 참석 10명(정원 10, 김·이·최·강 …) + 미응답 2명 → 나는 '대기 신청'. 투표 마감 12/25 22시, 이후 일정 1개, 공지·투표
const NAMES = ['김범준', '김민준', '이서준', '최예준', '강하준', '정시우', '조지호', '윤주원', '장지후', '임준우', '한도현', '오건우', '서우진'];
const members = NAMES.map((n, i) => ({
  id: `m${i + 1}`, userId: `u${i + 1}`, role: i === 0 ? role : ('member' as const),
  skillTag: null, position: null, displayName: n, avatarUrl: null,
}));
const team = { id: 't1', name: '킥데이 FC', invite_code: 'SAMPLE-01', home_place_name: '서울 송파구', home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' as const, created_by: 'u1', created_at: iso('2026-11-01T00:00:00+09:00') };
const match = {
  id: 'g1', team_id: 't1', match_date: iso('2026-12-26T20:00:00+09:00'), location: '잠실 풋살파크 A구장', address: null, latitude: null, longitude: null,
  place_category: null, vote_deadline: iso('2026-12-25T22:00:00+09:00'), status: 'open' as const, quarter_minutes: 10, team_count: 2, capacity: 10, venue_id: null, location_pending: false,
  match_type: 'intra' as const, opponent_name: null, created_by: 'm1', created_at: iso('2026-12-20T00:00:00+09:00'),
  votes: members.slice(1, 11).map((m, i) => ({ id: `v${i}`, match_id: 'g1', team_member_id: m.id, status: 'attend' as const, updated_at: iso(`2026-12-2${1 + Math.floor(i / 3)}T1${i % 3}:00:00+09:00`) })),
};

const later = { ...match, id: 'g2', match_date: iso('2026-12-31T20:00:00+09:00'), location: '성수 하이퍼풋살 2구장', match_type: 'external' as const, opponent_name: 'FC 왕십리', vote_deadline: null, capacity: 12,
  votes: match.votes.slice(0, 6).map((v) => ({ ...v, id: `l${v.id}`, match_id: 'g2' })) };

useTeamStore.setState({ activeTeam: { membershipId: 'm1', role, team }, members, loaded: true, loadMembers: noop, loadMemberships: noop });
useAttendanceStore.setState({ teamId: 't1', matches: [match, later], loaded: true, loadMatches: noop, vote: noop });
useSettlementStore.setState({ load: noop, loaded: true, current: null, past: [] });
useNotificationsStore.setState({ load: noop, loaded: true, notifications: [
  { id: 'n1', user_id: 'u1', team_id: 't1', title: '새 공지가 올라왔어요', body: '토요일은 흰색 상의 챙겨 주세요', is_read: false, created_at: iso('2026-12-24T09:00:00+09:00') } as never,
] });
useAnnouncementsStore.setState({ loaded: true, loadAnnouncements: noop, announcements: [
  { id: 'a1', team_id: 't1', author_id: 'm1', title: '토요일은 흰색 상의 챙겨 주세요', body: '12월 26일 자체전은 흰색 상의를 입고 진행해요.', is_pinned: true, created_at: iso('2026-12-24T08:00:00+09:00'), updated_at: iso('2026-12-24T08:00:00+09:00') },
] });
usePollsStore.setState({ loaded: true, loadPolls: noop, polls: [
  { id: 'p1', team_id: 't1', author_id: 'm1', question: '연말 회식 언제가 좋을까요?', options: ['12월 27일 (일) 저녁', '12월 30일 (수) 경기 후'], deadline: iso('2026-12-27T00:00:00+09:00'), created_at: iso('2026-12-23T00:00:00+09:00'),
    responses: ['m2', 'm3', 'm4', 'm5', 'm6'].map((id, i) => ({ id: `pr${i}`, poll_id: 'p1', team_member_id: id, option_index: i % 2, updated_at: iso('2026-12-23T12:00:00+09:00') })) } as never,
] });

// 점검용 상태: &state=voted|waiting|absent|dues|long|empty|error (기본 = 투표 전)
const state = params.get('state');
const withMyVote = (status: 'attend' | 'absent', votes = match.votes) => ({ ...match, votes: [...votes, { id: 'mine', match_id: 'g1', team_member_id: 'm1', status, updated_at: iso('2026-12-24T11:00:00+09:00') }] });
if (state === 'voted') useAttendanceStore.setState({ matches: [withMyVote('attend', match.votes.slice(0, 6)), later] as never });
if (state === 'waiting') useAttendanceStore.setState({ matches: [withMyVote('attend'), later] as never });
if (state === 'absent') useAttendanceStore.setState({ matches: [withMyVote('absent'), later] as never });
if (state === 'long') useAttendanceStore.setState({ matches: [{ ...match, match_date: iso('2026-12-26T22:30:00+09:00'), location: '서울특별시 송파구 잠실종합운동장 실내 풋살파크 A구장', capacity: 22 }, { ...later, location: '성수 하이퍼풋살 스타디움 옥상 2구장', opponent_name: '왕십리 유나이티드 풋살클럽' }] as never });
if (state === 'empty') useAttendanceStore.setState({ matches: [] });
if (state === 'error') useAttendanceStore.setState({ matches: [], loaded: true, error: '연결 실패' } as never);
if (state === 'dues') useSettlementStore.setState({ current: { id: 's1', memo: '12월 19일 구장비', perPerson: 12000, bankName: '카카오뱅크', accountNo: '3333-00-0000000',
  shares: members.slice(0, 10).map((m, i) => ({ id: `s${i}`, memberId: m.id, name: m.displayName, amount: 12000, paid: i > 0 && i < 6, markedPaid: i === 6, isMe: i === 0 })) } as never });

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
