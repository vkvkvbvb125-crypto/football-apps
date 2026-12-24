// Kickday 시안 대조 캡처용 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (scripts/ 아래, 앱 진입점은 index.ts).
// 실제 MainTabNavigator·HomeScreen 을 시안과 같은 예시 데이터로 띄운다. 스토어 불러오기 함수는 아무것도 안 하게 바꿔 네트워크·DB 를 쓰지 않는다.
// 주소: ?role=admin|member &weather[=rain] &pop=60(강수확률, 빈 값이면 없음) &booked &nofav &geo &venues=many|same|none|error|loading &book(저장한 구장에 예약 주소) &notable(서버에 예약 표 없음) &state=voted|pending-venue|waiting|absent|locked|long|empty|loading|error &many &pend(나 말고 셋이 미응답) &settle=none|pending|past|allpaid|two|long|surplus &noaccount &posts=none|error|loading &set=error|loading|none &solo &longteam &fail &notify=partial|none|fail &tab=화면 이름 &rec=none|loading|error|nogoals &notes=none|error|loading &plan=handover|mixed|alone|member|error &perm=off|unknown|web &offline[=empty] &blocked(전체 오류) &recruit=many|none|error &open=many|none|error|loading|long(공개 경기 서버가 생긴 뒤의 모습) &chat=none|error &people=error &day=pre|live|post|auto &teams=3 &squad=none|big &external &saved(기록 중단) &records=error|local|stuck|none &voted &nowhistle(경기 휘슬 끔) &nosound(소리 안내 전체 끔) &voice=none(한국어 음성 없음) &inset=34|48(아래 안전 영역) &tour(홈 안내). 시계는 shots.mjs 가 2026-12-24 10:00 KST 로 고정한다(&now= 로 바꿈).
// 매치데이는 이미 진행된 것으로 만든 자료를 멈춘 타이머와 함께 보인다. 타이머 시작과 소리는 아래에서 막아 둔다 — 호루라기는 어떤 경우에도 울리지 않는다.
import { registerRootComponent } from 'expo';
import { prepareStart } from './start';
import { Linking, View } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainScreen } from '../../src/features/tour/MainScreen';
import { useTour } from '../../src/features/tour/tourStore';
import { RosterScreen } from '../../src/features/attendance/screens/RosterScreen';
import { MatchDetailScreen } from '../../src/features/attendance/screens/MatchDetailScreen';
import { MatchFormScreen } from '../../src/features/attendance/screens/MatchFormScreen';
import { BookingScreen } from '../../src/features/booking/BookingScreen';
import { useBookingStore } from '../../src/features/booking/bookingStore';
import { ApplicationsScreen } from '../../src/features/recruit/ApplicationsScreen';
import { HiringScreen } from '../../src/features/recruit/HiringScreen';
import { openMatches } from '../../src/features/discover/openMatchService';
import { OpenMatchScreen } from '../../src/features/discover/screens/OpenMatchScreen';
import { PublishMatchScreen } from '../../src/features/discover/screens/PublishMatchScreen';
import { recruiting } from '../../src/features/recruit/recruitService';
import { SettlementFormScreen } from '../../src/features/settlement/screens/SettlementFormScreen';
import { SettlementAccountScreen } from '../../src/features/settlement/screens/SettlementAccountScreen';
import { PastSettlementsScreen } from '../../src/features/settlement/screens/PastSettlementsScreen';
import { TeamSettingsScreen } from '../../src/features/team/screens/TeamSettingsScreen';
import { TeamStartScreen } from '../../src/features/team/screens/TeamStartScreen';
import { MembersScreen } from '../../src/features/team/screens/MembersScreen';
import { RegionScreen } from '../../src/features/team/screens/RegionScreen';
import { AnnouncementsScreen } from '../../src/features/announcements/screens/AnnouncementsScreen';
import { AnnouncementScreen } from '../../src/features/announcements/screens/AnnouncementScreen';
import { NotificationsScreen } from '../../src/features/notifications/NotificationsScreen';
import { MyPageScreen } from '../../src/features/profile/MyPageScreen';
import { RecordsScreen } from '../../src/features/profile/RecordsScreen';
import { AppSettingsScreen } from '../../src/features/account/AppSettingsScreen';
import { ConnectionErrorScreen } from '../../src/features/offline/ConnectionErrorScreen';
import { SavedScheduleScreen } from '../../src/features/offline/SavedScheduleScreen';
import { useRecordsStore } from '../../src/features/profile/recordsStore';
import { useAuthStore } from '../../src/features/auth/stores/authStore';
import { useOnline } from '../../src/lib/online';
import { device } from '../../src/lib/permissions';
import { toSaved, useSavedSchedule } from '../../src/lib/savedSchedule';
import { colors } from '../../src/theme';
import { useTeamStore } from '../../src/features/team/stores/teamStore';
import { useAttendanceStore } from '../../src/features/attendance/stores/attendanceStore';
import { splitAmount } from '../../src/features/settlement/utils/split';
import { useSettlementStore } from '../../src/features/settlement/stores/settlementStore';
import { useNotificationsStore } from '../../src/features/notifications/stores/notificationsStore';
import { useAnnouncementsStore } from '../../src/features/announcements/stores/announcementsStore';
import { usePollsStore } from '../../src/features/polls/stores/pollsStore';
import { ToastHost } from '../../src/components/Toast';
import { useAppFonts } from '../../src/lib/fonts';
import { useMatchdayStore } from '../../src/features/matchday/stores/matchdayStore';
import { balanceTeams, playerOf } from '../../src/features/skill/skillLevel';
import { useAssignmentStore } from '../../src/features/assignment/stores/assignmentStore';
import { clockKey, useTimerStore } from '../../src/features/timer/timerStore';
import { device as whistleDevice } from '../../src/features/timer/whistle';
import { device as voiceDevice } from '../../src/features/timer/voice';
import { useSound } from '../../src/features/timer/sound';

import { supabase } from '../../src/lib/supabase';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const role = params.get('role') === 'member' ? ('member' as const) : ('admin' as const);
const noop = async () => {};
const iso = (s: string) => new Date(s).toISOString();

// 시안과 같은 예시: 범준(나, 미응답) + 참석 9명 / 정원 10. many=1 이면 보류·불참·미응답·대기가 섞인 16명
const many = params.has('many');
const NAMES = ['김범준', '김민준', '이서준', '최예준', '강하준', '조현우', '박도윤', '정지우', '윤서진', '한승우', ...(many ? ['임준우', '한도현', '오건우', '서우진', '남궁민수', '알렉산더 킴'] : [])];
const members = NAMES.map((n, i) => ({
  id: `m${i + 1}`, userId: `u${i + 1}`, role: i === 0 ? role : i === 1 && role === 'member' ? ('admin' as const) : ('member' as const),
  skillTag: null, position: null, displayName: n, avatarUrl: null,
}));
const team = { id: 't1', name: '킥데이 FC', invite_code: 'SAMPLE-01', home_place_name: '서울 송파구', home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' as const, created_by: 'u1', created_at: iso('2026-11-01T00:00:00+09:00') };
const match = {
  id: 'g1', team_id: 't1', match_date: iso('2026-12-26T20:00:00+09:00'), location: '잠실 풋살파크 A구장', address: '서울 송파구 잠실동', latitude: params.has('weather') || params.get('venues') === 'same' ? 37.51 : null, longitude: params.has('weather') || params.get('venues') === 'same' ? 127.07 : null,
  place_category: null, vote_deadline: iso('2026-12-25T23:59:00+09:00'), status: 'open' as const, quarter_minutes: 10, team_count: 2, capacity: 10, venue_id: null, location_pending: false,
  match_type: 'intra' as const, opponent_name: null, created_by: 'm1', created_at: iso('2026-12-20T00:00:00+09:00'),
  votes: members.slice(params.has('pend') ? 4 : 1, 10).map((m, i) => ({ id: `v${i}`, match_id: 'g1', team_member_id: m.id, status: 'attend' as const, updated_at: iso(`2026-12-2${1 + Math.floor(i / 3)}T1${i % 3}:00:00+09:00`) })),
};

const fullMatch = { ...match, capacity: 9 };
const mixed = { ...match, votes: [...match.votes, ...members.slice(10, 15).map((m, k) => ({ ...match.votes[0], id: `x${k}`, team_member_id: m.id, updated_at: iso(`2026-12-24T0${k + 1}:00:00+09:00`), status: (['attend', 'attend', 'undecided', 'absent', 'absent'] as const)[k] }))] };
const roomy = many ? mixed : match;
// 지난 경기 하나 — 나도 참석했다 (이번 달 참석 %가 0이 아닌 보통 상태)
const past = { ...match, id: 'g0', match_date: iso('2026-12-19T20:00:00+09:00'), vote_deadline: null, votes: [...match.votes.slice(0, 9), { id: 'p-me', match_id: 'g0', team_member_id: 'm1', status: 'attend' as const, updated_at: iso('2026-12-18T10:00:00+09:00') }] };
const later = { ...match, id: 'g2', match_date: iso('2026-12-28T09:00:00+09:00'), location: '성수 하이파이브 2구장', address: '서울 성동구 성수동', match_type: 'external' as const, opponent_name: 'FC 왕십리', vote_deadline: null, capacity: 12,
  votes: ['m1', ...match.votes.slice(0, 6).map((v) => v.team_member_id)].map((id, i) => ({ ...match.votes[0], id: `l${i}`, team_member_id: id, match_id: 'g2' })) };
const filled = { ...match, id: 'g3', match_date: iso('2026-12-31T20:00:00+09:00'), votes: Array.from({ length: 10 }, (_, i) => ({ ...match.votes[0], id: `f${i}`, team_member_id: `x${i}`, match_id: 'g3' })) };

// 만들기·수정·취소는 서버 대신 화면 안의 목록만 바꾼다
const toRow = (i: any) => ({ match_date: i.matchDate, location: i.location || null, address: i.address, latitude: i.latitude, longitude: i.longitude, place_category: i.placeCategory, vote_deadline: i.voteDeadline, quarter_minutes: i.quarterMinutes, location_pending: !!i.locationPending, match_type: i.opponentName ? ('external' as const) : ('intra' as const), opponent_name: i.opponentName ?? null });
const addMatches = (inputs: unknown[]) => {
  const rows = inputs.map((i: any, n) => ({ ...match, votes: [], id: `new${Date.now()}${n}`, capacity: i.capacity, ...toRow(i) }));
  useAttendanceStore.setState((s) => ({ matches: [...s.matches, ...rows] }));
  return rows.map((r) => r.id);
};
// 밖으로 나가는 주소는 열지 않고 적어만 둔다
(globalThis as any).opened = [];
Linking.openURL = async (url: string) => void (globalThis as any).opened.push(url);
const fav = (id: string, name: string, default_fee: number | null) => ({ id, team_id: 't1', name, default_fee, booking_url: params.has('book') ? 'https://booking.example.com/jamsil-a' : null, created_by: 'm1', created_at: iso('2026-12-01T00:00:00+09:00') });
useBookingStore.setState({ teamId: 't1', loaded: true, error: params.has('notable') ? '표 없음' : null, missing: params.has('notable'), load: noop, favorites: params.has('nofav') ? [] : [fav('f1', '잠실 풋살파크 A구장', 150000)], addFavorite: noop,
  byMatch: params.has('booked') ? { g1: { match_id: 'g1', team_id: 't1', venue_name: '잠실 풋살파크 A구장', fee: 150000, booking_ref: null, booking_url: params.has('late') ? 'https://example.com/book' : null, memo: '조끼 대여 포함', created_by: 'm1', created_at: iso('2026-12-21T00:00:00+09:00'), updated_at: iso('2026-12-21T00:00:00+09:00') }, g0: { match_id: 'g0', team_id: 't1', venue_name: '잠실 풋살파크 A구장', fee: 150000, booking_ref: null, booking_url: null, memo: '조끼 대여 포함', created_by: 'm1', created_at: iso('2026-12-21T00:00:00+09:00'), updated_at: iso('2026-12-21T00:00:00+09:00') } } : {} } as never);
// 서버 함수: 예보·장소 검색은 예시 응답, 알림은 보내지 않고 결과만 흉내낸다 (&notify=partial|none|fail, 없으면 모두 성공)
const sendNotice = ({ userIds, excludeUserId }: { userIds?: string[]; excludeUserId?: string }) => {
  const n = userIds?.filter((id) => id !== excludeUserId).length ?? members.length - 1;
  const how = params.get('notify');
  if (how === 'fail') return { error: new Error('끊김'), data: null };
  if (how === 'none') return { error: null, data: { sent: 0, recipients: n } };
  return { error: null, data: { sent: n, recipients: n, result: { data: Array.from({ length: n }, (_, i) => ({ status: how === 'partial' && i % 2 ? 'error' : 'ok' })) } } };
};
const place = (id: string, place_name: string, address: string, lat: number, lng: number) => ({ id, name: place_name, category: '스포츠,레저 > 풋살장', address, phone: '', latitude: lat, longitude: lng });
// &late[=matches|booking] (일정까지 | 구장비만) — 화면이 뜬 뒤에 finishLate() 를 불러야 공지·정산·예약·편성·기록·날씨·간편 로그인 답이 온다 (늦게 온 자료가 버튼을 미는지 재는 용)
const late = params.has('late');
let arrive = () => {};
const arrived = late ? new Promise<void>((ok) => (arrive = ok)) : Promise.resolve();
(globalThis as any).arrived = arrived;
const wx = params.get('weather');
// &venues=many(겹치는 핀 포함)|same(경기 구장과 같은 곳)|none|error|loading — 장소 검색 답
const venues = async () => {
  const how = params.get('venues');
  if (how === 'loading') await new Promise(() => {});
  if (how === 'error') throw new Error('끊김');
  const two = [place('k1', '하이파이브 스타디움 1구장', '서울 성동구 성수동', 37.52, 127.08), place('k2', '뚝섬 풋살장', '서울 광진구 자양동', 37.53, 127.07)];
  if (how === 'same') return [{ ...two[0], id: '1234567', name: '잠실 풋살파크 A구장', latitude: match.latitude, longitude: match.longitude }];
  return how === 'none' ? [] : how === 'many' ? [...two, place('k3', '하이파이브 스타디움 2구장', '서울 성동구 성수동', 37.52, 127.08), place('k4', '석촌 풋살장', '서울 송파구 석촌동', 37.505, 127.1), place('k5', '자양 실내풋살장', '서울 광진구 자양동', 37.5305, 127.0705), place('k6', '올림픽 풋살장', '서울 송파구 방이동', 37.516, 127.12)] : two;
};
Object.defineProperty(supabase, 'functions', { value: { invoke: async (name: string, options?: { body: never }) => name === 'notify-team' ? sendNotice(options!.body) : (name === 'fetch-weather' && await arrived, { error: null, data: name === 'fetch-weather'
  ? params.has('pop') ? { available: true, range: 'short', temperature: '3', precipitationChance: params.get('pop') || null, precipitationType: '0', sky: '4' } : wx === 'rain' ? { available: true, range: 'short', temperature: '4', precipitationChance: '80', precipitationType: '1', sky: '4' } : { available: true, range: 'short', temperature: '3', precipitationChance: '10', precipitationType: '0', sky: '1' }
  : name === 'search-places' ? { results: await venues() } : {} }) } });
// 회원 탈퇴는 예시 응답만 — &fail 이면 실패, 성공해도 아무것도 지우지 않는다
const plans: Record<string, unknown[]> = {
  handover: [{ team_id: 't1', team_name: '킥데이 FC', action: 'handover', other_admins: 1, heir_id: 'u2', heir_name: '김민준' }],
  mixed: [{ team_id: 't1', team_name: '킥데이 FC', action: 'delete', other_members: 9 }, { team_id: 't2', team_name: '왕십리 유나이티드', action: 'handover', other_admins: 2, heir_id: 'u2', heir_name: '김민준' }],
  alone: [{ team_id: 't1', team_name: '킥데이 FC', action: 'delete', other_members: 0 }],
};
const planIs = params.get('plan') ?? (role === 'admin' ? 'handover' : 'member');
// &level=none|self|captain — 레벨 서버(docs/server-approval/12)가 있을 때. 내 레벨이 없음 | 본인이 고름 | 팀장이 정함. 없으면 지금 서버(상·중·하는 &skill). &fail 이면 저장 실패
const levelIs = params.get('level');
let mySkill = { self_level: levelIs === 'none' ? null : 3, captain_level: levelIs === 'captain' ? 4 : null, goalkeeper: false };
supabase.rpc = (async (name: string, args: any) => {
  if (name === 'my_skill') return levelIs ? { data: [mySkill], error: null } : { data: null, error: { code: 'PGRST202' } };
  if (name === 'set_my_skill' || name === 'set_member_skill') {
    await new Promise((r) => setTimeout(r, 300));
    if (params.has('fail')) return { data: null, error: { message: 'Network request failed' } };
    if (name === 'set_my_skill') mySkill = { ...mySkill, self_level: args.p_level ?? mySkill.self_level, goalkeeper: args.p_goalkeeper };
    return { data: null, error: null };
  }
  if (name === 'account_deletion_plan') await arrived;
  if (name === 'account_deletion_plan') return planIs === 'error' ? { data: null, error: { message: 'network' }, status: 0 } : { data: plans[planIs] ?? [], error: null, status: 200 };
  if (name === 'delete_my_account') { await new Promise((r) => setTimeout(r, 300)); return params.has('fail') ? { data: null, error: { message: 'boom', code: 'XX000' }, status: 500 } : { data: null, error: null, status: 204 }; }
  return { data: { sync: 'no_settlement' }, error: null, status: 200 };
}) as never;
if (params.has('geo')) {
  const pos = { coords: { latitude: 37.515, longitude: 127.08, accuracy: 10 }, timestamp: Date.now() };
  Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'granted' }) } });
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (ok: (p: unknown) => void) => ok(pos), watchPosition: () => 0, clearWatch() {} } });
}

const mine = { membershipId: 'm1', role, team };
const second = { membershipId: 'z1', role: planIs === 'mixed' ? ('admin' as const) : ('member' as const), team: { ...team, id: 't2', name: '왕십리 유나이티드' } };
useTeamStore.setState({ activeTeam: mine, memberships: planIs === 'alone' ? [mine] : [mine, second], members, loaded: true, loadMembers: noop, loadMemberships: noop });
// 시작할 때 로그인 확인이 '없음'으로 끝나면 계정이 바뀐 것으로 보고 자료를 비운다(sessionCleanup) — 기기에 남은 로그인을 흉내 낸다. 브라우저를 닫으면 사라진다
if (!params.has('start')) localStorage.setItem('sb-127-auth-token', JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 9e8, expires_at: 4e9, user: { id: 'u1', email: 'kickday@example.com' } }));
const session = { user: { id: 'u1', email: 'kickday@example.com' } } as never;
useAuthStore.setState({ session, initialized: true });
if (!params.has('start')) useAuthStore.subscribe((s) => { if (s.session !== session) useAuthStore.setState({ session }); }); // 시작 때 '로그인 없음'으로 덮이지 않게
useAttendanceStore.setState({ teamId: 't1', matches: [past, roomy, later, filled], loaded: true, loadMatches: noop,
  createMatch: async (input: unknown) => addMatches([input]), createMatches: async (inputs: unknown[]) => addMatches(inputs),
  updateMatch: async (id: string, input: unknown) => (useAttendanceStore.setState((s) => ({ matches: s.matches.map((m) => (m.id === id ? { ...m, ...toRow(input) } : m)) })), true),
  deleteMatch: async (id: string) => (useAttendanceStore.setState((s) => ({ matches: s.matches.filter((m) => m.id !== id) })), true),
  // 서버 대신 화면 안의 표만 바꾼다 — 실제 voteWithToast·토스트를 눌러 볼 수 있게
  vote: async (id: string, status: 'attend' | 'absent' | 'undecided') => useAttendanceStore.setState((s) => ({ matches: s.matches.map((m) => m.id !== id ? m : { ...m, votes: [...m.votes.filter((v) => v.team_member_id !== 'm1'), { id: 'mine', match_id: id, team_member_id: 'm1', status, updated_at: new Date().toISOString() }] }) })) } as never);
useSettlementStore.setState({ load: noop, loaded: true, current: null, past: [] });
const notes = params.get('notes');
const note = (id: string, title: string, body: string, at: string, is_read = true, team_id = 't1') => ({ id, user_id: 'u1', team_id, title: `${team_id === 't1' ? '킥데이 FC' : '왕십리 유나이티드'} ${title}`, body, is_read, created_at: iso(`2026-12-${at}+09:00`) });
useNotificationsStore.setState({ load: noop, loaded: notes !== 'loading', loading: notes === 'loading', failed: notes === 'error', markRead: async (id: string) => useNotificationsStore.setState((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n)) })),
  markAllRead: async () => { await new Promise((r) => setTimeout(r, 300)); if (params.has('fail')) throw new Error('network'); useNotificationsStore.setState((s) => ({ notifications: s.notifications.map((n) => ({ ...n, is_read: true })) })); },
  notifications: notes ? [] : [
    note('n1', '정산 요청', '12월 19일 경기 회비 15,000원을 보내 주세요', '24T09:50:00', false), note('n2', '공지사항', '토요일은 흰색 상의 챙겨 주세요', '24T09:00:00', false), note('n3', '참석 투표 독촉', '12월 26일 경기 참석 투표를 아직 안 하셨어요', '24T07:00:00'),
    note('n7', '경기 취소', '12월 27일 (일) 09:00 · 성수 하이파이브 경기가 취소됐어요', '24T06:00:00'), note('n4', '새 경기 4건', '12월 26일 (토) 20:00부터 매주 경기가 등록됐어요', '23T20:00:00'), note('n5', '경기 일정 변경', '12월 26일 (토) 20:00 · 잠실 풋살파크 A구장', '22T12:00:00'), note('n6', '정산 요청', '12월 5일 경기 회비 12,000원을 보내 주세요', '21T12:00:00', true, 't2'),
  ] as never });
// 내 기록: 시안 87·89 와 같은 숫자
const rec = params.get('rec');
const games = [past, { ...past, id: 'h1', match_date: iso('2026-12-12T20:00:00+09:00'), location: '성수 하이파이브' }, { ...past, id: 'h2', team_id: 't2', match_date: iso('2026-12-05T09:00:00+09:00'), location: null, match_type: 'external' as const, opponent_name: 'FC 서초' }];
const zero = rec === 'none';
useRecordsStore.setState({ key: 'preview', load: noop, failed: rec === 'error', data: rec === 'loading' || rec === 'error' ? null : {
  played: zero ? 0 : 32, goals: rec === 'nogoals' ? null : zero ? 0 : 18, assists: rec === 'nogoals' ? null : zero ? 0 : 7, month: zero ? { played: 0, total: 0 } : { played: 8, total: 10 },
  months: [4, 5, 3, 6, 6, 8].map((n, i) => ({ label: `${7 + i}월`, played: zero ? 0 : n })), recent: zero ? [] : games.map((m, i) => ({ match: m, score: ['3 : 2', '2 : 2', null][i] })) } });
// 기기 권한과 연결 상태. 미리보기의 요청은 모두 막혀 있으므로 &offline 이 아니면 연결된 것으로 붙잡아 둔다
const perm = params.get('perm');
for (const kind of ['notifications', 'location'] as const) {
  const now = { granted: kind === 'notifications' && !perm, canAskAgain: true };
  Object.assign(device[kind], { supported: !(perm === 'web' && kind === 'notifications'), get: async () => { if (perm === 'unknown') throw new Error('모름'); return now; }, ask: async () => ((now.granted = true), now) });
}
device.openSettings = async () => {};
const offline = params.has('offline');
useOnline.setState({ online: !offline });
useOnline.subscribe((s) => { if (s.online === offline) useOnline.setState({ online: !offline }); });
useSavedSchedule.setState({ saved: params.get('offline') === 'empty' ? null : toSaved({ userId: 'u1', teamId: 't1', teamName: team.name, membershipId: 'm1' }, [match, later, filled], Date.parse('2026-12-24T09:40:00+09:00')) });
useAnnouncementsStore.setState({ loaded: true, announcements: [
  { id: 'a1', team_id: 't1', author_id: role === 'member' ? 'm2' : 'm1', title: '토요일은 흰색 상의 챙겨 주세요', body: '이번 주 토요일 자체전은 흰색 상의를 입고 진행해요. 조끼는 제가 챙겨 갈게요.\n\n팀을 나누고 바로 시작할 수 있게 오후 7시 50분까지 A구장 입구에 모여 주세요!', is_pinned: true, created_at: iso('2026-12-24T08:00:00+09:00'), updated_at: iso('2026-12-24T08:00:00+09:00') },
  ...([['a2', '12월 구장비 안내', '구장비는 정산 화면에서 확인해 주세요.', 20], ['a3', '연말 경기 일정', '31일 경기까지 하고 1월 첫 주는 쉬어요.', 18], ['a4', '신규 팀원 소개', '한승우 님이 합류했어요. 반갑게 맞아 주세요.', 13]] as const).map(([id, title, body, day]) => ({ id, team_id: 't1', author_id: role === 'member' ? 'm2' : 'm1', title, body, is_pinned: false, created_at: iso(`2026-12-${day}T08:00:00+09:00`), updated_at: iso(`2026-12-${day}T08:00:00+09:00`) })),
] });
usePollsStore.setState({ loaded: true, polls: [
  { id: 'p1', team_id: 't1', author_id: role === 'member' ? 'm2' : 'm1', question: '연말 회식 언제가 좋을까요?', options: ['12월 27일 (일) 저녁', '12월 30일 (수) 경기 후'], deadline: iso('2026-12-27T00:00:00+09:00'), created_at: iso('2026-12-23T00:00:00+09:00'),
    responses: ['m2', 'm3', 'm4', 'm5', 'm6'].map((id, i) => ({ id: `pr${i}`, poll_id: 'p1', team_member_id: id, option_index: i % 2, updated_at: iso('2026-12-23T12:00:00+09:00') })) } as never,
] });

const dues = { id: 's1', matchId: 'g0', totalAmount: 150000, surplus: 0, accountHolder: '김범준', status: 'open', createdAt: iso('2026-12-20T10:00:00+09:00'), bookingFee: null, memo: '12월 구장비', perPerson: 15000, bankName: '킥데이은행', accountNo: '000-0000-0000',
  shares: members.slice(0, 10).map((m, i) => ({ id: `s${i}`, teamMemberId: m.id, guestName: null, exempt: false, name: m.displayName, amount: 15000, paid: i > 2 && i < 8, markedPaid: i === 1 || i === 2, isMe: i === 0 })) };
// 정산: 저장은 서버 대신 화면 안의 자료만 바꾼다. &settle=none 없음 · pending 끝난 경기만 · allpaid 모두 납부 · two 진행 중 둘, &fail 이면 모든 저장이 실패
const settle = params.get('settle');
const done = (id: string, day: string, totalAmount: number) => ({ ...dues, id, matchId: id, memo: `${+day.slice(5, 7)}월 ${+day.slice(8)}일 구장비`, totalAmount, perPerson: totalAmount / 10, status: 'done', createdAt: iso(`${day}T22:00:00+09:00`) });
const pastDues = [done('d1', '2026-11-20', 140000), done('d2', '2026-10-20', 150000), done('d3', '2026-09-20', 150000), done('d4', '2026-09-06', 135000)];
const bank = { bankName: '킥데이은행', accountNo: '000-0000-0000', accountHolder: '김범준' };
const saved = (change: () => void) => async () => { await new Promise((r) => setTimeout(r, 300)); if (params.has('fail')) throw new Error('network'); change(); };
const shares = (ids: string[], patch: object) => useSettlementStore.setState((s) => ({ current: s.current && { ...s.current, shares: s.current.shares.map((x) => (ids.includes(x.id) ? { ...x, ...patch } : x)) } }));
if (settle === 'long') Object.assign(dues, { memo: '12월 송년 풋살 대회 구장비와 음료, 조끼 대여비까지 모두', totalAmount: 99999990, perPerson: 9999999, bankName: 'iM뱅크(대구)', accountNo: '1234-5678-9012-3456-78', accountHolder: '알렉산더 킴 앤더슨', shares: dues.shares.map((x, i) => ({ ...x, amount: 9999999, name: i === 1 ? '알렉산더 킴 앤더슨 주니어' : x.name, teamMemberId: i === 1 ? 'gone' : x.teamMemberId })) });
if (settle === 'surplus') Object.assign(dues, { totalAmount: 123456, perPerson: 12350, surplus: 44, shares: dues.shares.map((x) => ({ ...x, amount: 12350 })) });
const finished = settle === 'pending' || settle === 'two';
useSettlementStore.setState({
  current: settle === 'none' || settle === 'pending' ? null : settle === 'allpaid' ? { ...dues, shares: dues.shares.map((x) => ({ ...x, paid: true })) } : dues,
  others: settle === 'two' ? [{ ...dues, id: 's2', matchId: 'h1', memo: '12월 12일 구장비' }] : [],
  past: settle === 'none' || settle === 'pending' ? [] : pastDues,
  pendingMatches: finished ? [{ matchId: 'g0', label: '12월 19일 (토) · 잠실 풋살파크 A구장', attendCount: 10, daysSince: 4 }] : [],
  account: params.has('noaccount') ? null : bank, loadAccount: noop,
  saveAccount: (_t: string, account: typeof bank) => saved(() => useSettlementStore.setState({ account }))(),
  markPaid: (id: string, on: boolean) => saved(() => shares([id], { markedPaid: on }))(),
  undoPaid: (_: string, id: string) => saved(() => shares([id], { paid: false }))(),
  confirmPaid: (ids: string[]) => saved(() => shares(ids, { paid: true }))(),
  complete: () => saved(() => useSettlementStore.setState((s) => ({ current: null, past: [{ ...s.current!, status: 'done' as const }, ...s.past] })))(),
  skip: () => saved(() => useSettlementStore.setState({ pendingMatches: [] }))(),
  create: (i: any) => saved(() => {
    const ids = i.targets.map((t: any) => t.teamMemberId).filter((id: string) => !i.exemptIds.includes(id));
    const { perPerson, surplus } = splitAmount(i.totalAmount, ids.length);
    useSettlementStore.setState({ pendingMatches: [], current: { ...dues, id: 's9', totalAmount: i.totalAmount, perPerson, surplus, memo: i.memo, ...i.account, shares: ids.map((id: string) => ({ ...dues.shares[0], id: `n${id}`, teamMemberId: id, name: NAMES[+id.slice(1) - 1], amount: perPerson, isMe: id === 'm1' })) } as never });
  })(),
} as never);

// 팀·공지·투표: 실제 store 를 그대로 쓰고 서버 표만 화면 안의 배열로 흉내낸다. &fail 이면 모든 저장이 실패
const postsAre = params.get('posts');
const settingsAre = params.get('set');
if (levelIs || params.has('skill')) {
  const LV = [3, 4, 5, 3, 2, 4, 3, 2, 1, 4];
  useTeamStore.setState((s) => ({ members: s.members.map((m, i) => ({ ...m, position: i === 1 || i === 5 ? '골레이로' : null, ...(role === 'member' ? {} : levelIs ? { level: { self: i === 9 ? null : LV[i % 10], captain: i === 2 || i === 5 ? LV[i] : null } } : { skillTag: i === 9 ? null : (['상', '중', '하'] as const)[i % 3] }) })),
    setKeeper: async (id: string, on: boolean) => { await new Promise((r) => setTimeout(r, 300)); if (params.has('fail')) throw new Error('network'); useTeamStore.setState((t) => ({ members: t.members.map((m) => (m.id === id ? { ...m, position: on ? '골레이로' : null } : m)) })); } }));
}
if (params.has('solo')) useTeamStore.setState({ members: members.slice(0, 1) });
if (params.has('longteam')) useTeamStore.setState((s) => ({ activeTeam: { ...s.activeTeam!, team: { ...team, name: '왕십리 유나이티드 풋살 클럽 토요일 야간반 A팀', home_address: '경기 성남시 분당구 판교로 1' } }, members: s.members.map((m, i) => (i === 1 ? { ...m, displayName: '알렉산더 킴 앤더슨 주니어', position: '골키퍼' } : m)) }));
if (postsAre) {
  useAnnouncementsStore.setState({ announcements: [], loaded: postsAre !== 'loading', error: postsAre === 'error' ? '끊김' : null });
  usePollsStore.setState({ polls: [], loaded: postsAre !== 'loading', error: postsAre === 'error' ? '끊김' : null });
}
const tables: Record<string, any[]> = {
  announcements: [...useAnnouncementsStore.getState().announcements],
  polls: usePollsStore.getState().polls.map(({ responses, ...p }) => p),
  poll_responses: usePollsStore.getState().polls.flatMap((p) => p.responses),
  team_settings: settingsAre === 'none' ? [] : [{ team_id: 't1', default_weekdays: [5], default_time: '20:00:00', default_capacity: 12 }],
  // &owes — 내보내려는 멤버(m3)에게 끝나지 않은 정산이 있다
  settlement_shares: params.has('owes') ? [{ team_member_id: 'm3', exempt: false, confirmed_at: null, settlements: { status: 'open' } }] : [],
  teams: [team], team_members: members.map((m) => ({ id: m.id })),
};
// &made=1|2 — 팀 만들기 답이 끊긴 사이 내가 만든 팀이 생겨 있다 (start.tsx 의 create_team 과 함께)
if (params.has('made')) {
  tables.teams = [{ ...team, id: 't1', home_place_name: null, created_at: iso('2026-12-24T09:59:00+09:00') }, { ...team, id: 't9', name: '왕십리 유나이티드 풋살 클럽 토요일 야간반', home_place_name: '서울 성동구', created_at: iso('2026-12-24T09:41:00+09:00') }].slice(0, Number(params.get('made')));
  tables.team_members = tables.teams.map((t) => ({ id: `mm-${t.id}`, team_id: t.id, user_id: 'u1', role: 'admin', joined_at: t.created_at }));
}
const realFrom = supabase.from.bind(supabase);
(supabase as never as { from: unknown }).from = (table: string) => {
  if (!tables[table]) return realFrom(table as never);
  const q = { op: 'select', row: {} as any, on: 'id', hits: [] as ((r: any) => boolean)[], single: false };
  const run = async () => {
    const stuck = table === 'team_settings' ? settingsAre : /announcements|polls/.test(table) ? postsAre : null;
    if (/announcements|polls/.test(table)) await arrived;
    if (params.has('late') && table === 'polls') await new Promise((r) => setTimeout(r, 400)); // 공지보다도 늦게
    if (stuck === 'loading') await new Promise(() => {});
    await new Promise((r) => setTimeout(r, q.op === 'select' ? 20 : 300));
    if (q.op === 'select' ? stuck === 'error' : params.has('fail')) return { data: null, error: { message: 'network' } };
    const mine = (r: any) => q.hits.every((h) => h(r));
    const found = tables[table].filter(mine);
    if (q.op === 'insert') tables[table].unshift({ id: `n${Date.now()}`, created_at: new Date().toISOString(), ...q.row });
    if (q.op === 'update') found.forEach((r) => Object.assign(r, q.row));
    if (q.op === 'delete') tables[table] = tables[table].filter((r) => !mine(r));
    if (q.op === 'upsert') {
      const keys = q.on.split(',');
      const old = tables[table].find((r) => keys.every((k) => r[k] === q.row[k]));
      old ? Object.assign(old, q.row) : tables[table].push({ id: `n${Date.now()}`, ...q.row });
    }
    const rows = [...found].sort((a, b) => Number(!!b.is_pinned) - Number(!!a.is_pinned) || String(b.created_at).localeCompare(String(a.created_at)));
    return { data: q.single ? (rows[0] ?? null) : rows.map((r) => ({ ...r })), error: null };
  };
  const b: any = {
    select: () => b, order: () => b, limit: () => b, gt: () => b, maybeSingle: () => ((q.single = true), b),
    eq: (k: string, v: unknown) => (q.hits.push((r) => r[k] === v), b), in: (k: string, v: unknown[]) => (q.hits.push((r) => v.includes(r[k])), b),
    insert: (row: any) => ((q.op = 'insert'), (q.row = row), b), update: (row: any) => ((q.op = 'update'), (q.row = row), b), delete: () => ((q.op = 'delete'), b),
    upsert: (row: any, o?: { onConflict: string }) => ((q.op = 'upsert'), (q.row = row), (q.on = o?.onConflict ?? 'team_id'), b),
    then: (ok: never, no: never) => run().then(ok, no),
  };
  return b;
};

const state = params.get('state');
const withMyVote = (status: 'attend' | 'absent', base = roomy) => ({ ...base, votes: [...base.votes, { id: 'mine', match_id: 'g1', team_member_id: 'm1', status, updated_at: iso('2026-12-24T11:00:00+09:00') }] });
const show = (first: unknown) => useAttendanceStore.setState({ matches: [first, later, filled] as never });
if (state === 'voted') show(withMyVote('attend'));
if (state === 'pending-venue') show({ ...withMyVote('attend'), location: null, location_pending: true });
if (state === 'waiting') show(withMyVote('attend', fullMatch as never));
if (state === 'absent') show(withMyVote('absent'));
if (state === 'locked') show({ ...withMyVote('attend'), vote_deadline: iso('2026-12-24T09:00:00+09:00') });
if (state === 'long') show({ ...withMyVote('attend'), match_date: iso('2026-12-26T22:30:00+09:00'), location: '서울특별시 송파구 잠실종합운동장 실내 풋살파크 A구장', capacity: 22, match_type: 'external', opponent_name: '왕십리 유나이티드' });
if (state === 'empty') useAttendanceStore.setState({ matches: [] });
if (state === 'loading') {
  useAttendanceStore.setState({ matches: [], loaded: false });
  // 로딩 → 본 화면 전환 점검: 창에서 부르면 다 불러온 상태가 된다
  (globalThis as never as { finishLoading: () => void }).finishLoading = () => useAttendanceStore.setState({ matches: [match, later] as never, loaded: true });
}
if (state === 'error') useAttendanceStore.setState({ matches: [], loaded: true, error: '연결 실패' } as never);

// ── 경기 당일(38~44) ── g1 을 오늘 경기로 놓고, 기록·편성은 화면 안의 자료만 바꾼다
if (typeof HTMLMediaElement !== 'undefined') HTMLMediaElement.prototype.play = async () => {};
Object.assign(whistleDevice, { loud: async () => {}, player: () => ({ play() {}, pause() {}, seekTo() {} }), vibrate() {}, stopVibrate() {}, schedule: async () => {}, unschedule: async () => {} }); // 휘슬 소리는 만들지도 않는다
Object.assign(voiceDevice, { korean: async () => params.get('voice') !== 'none', speak() {}, stop() {}, awake: async () => {} }); // 음성도 만들지 않는다
if (params.has('nowhistle')) useSound.setState({ whistle: false });
if (params.has('nosound')) useSound.setState({ all: false });
const day = params.get('day');
if (day) {
  const labels = params.get('teams') === '3' ? ['A', 'B', 'C'] : ['A', 'B'];
  const ext = params.has('external');
  const squad = params.get('squad');
  const ids = members.slice(0, squad === 'big' ? 16 : 10).map((m) => m.id);
  const today = { ...match, team_count: labels.length, capacity: 22, ...(ext ? { match_type: 'external' as const, opponent_name: 'FC 왕십리' } : {}), status: day === 'post' ? ('completed' as const) : ('closed' as const),
    votes: squad === 'none' && params.has('novote') ? [] : ids.map((id, i) => ({ ...match.votes[0], id: `d${i}`, team_member_id: id })) };
  useAttendanceStore.setState({ matches: [past, today, later, filled] as never });
  const patchMatch = (patch: object) => useAttendanceStore.setState((s) => ({ matches: s.matches.map((m) => (m.id === 'g1' ? { ...m, ...patch } : m)) }));
  useAttendanceStore.setState({ updateMatchStatus: async (_: string, status: string) => { await new Promise((ok) => setTimeout(ok, 300)); if (params.has('fail')) return useAttendanceStore.setState({ error: '네트워크를 확인하고 다시 시도해 주세요.' }), false; patchMatch({ status }); return true; } } as never);
  const put = (rows: { teamMemberId: string; groupLabel: string }[]) => useAssignmentStore.setState((s) => ({ assignments: [...s.assignments.filter((a) => !rows.some((x) => x.teamMemberId === a.team_member_id)), ...rows.map((x) => ({ id: `as${x.teamMemberId}`, match_id: 'g1', team_member_id: x.teamMemberId, group_label: x.groupLabel, created_at: iso('2026-12-26T10:00:00+09:00') }))] as never }));
  useAssignmentStore.setState({ loaded: true, loadAssignments: noop, assignments: [],
    randomize: async () => put(levelIs || params.has('skill') ? balanceTeams(ids.map((id) => playerOf(id, useTeamStore.getState().members)), labels) : ids.map((teamMemberId, i) => ({ teamMemberId, groupLabel: labels[(i * 7 + 1) % labels.length] }))), place: async (_: string, moves: never) => put(moves),
    addGroup: async () => patchMatch({ team_count: labels.length + 1 }), removeLastGroup: async () => patchMatch({ team_count: 2 }) } as never);
  if (squad !== 'none' && !ext) put(ids.map((teamMemberId, i) => ({ teamMemberId, groupLabel: labels[i % labels.length] })));
  if (params.has('longname')) useTeamStore.setState((s) => ({ members: s.members.map((m, i) => (i < 4 ? { ...m, displayName: '알렉산더 킴 앤더슨' } : m)) }));
  const [x, y] = ext ? ['US', 'OPP'] : ['A', 'B'];
  const goal = (n: number, side: string, scorer: string | null, assist: string | null, quarter: number) => ({ id: `go${n}`, match_id: 'g1', quarter, side, scorer_id: scorer, assist_id: assist, created_at: iso(`2026-12-26T20:0${n}:00+09:00`) });
  const reads = params.get('records');
  const none = day === 'pre' || reads === 'none';
  const goals = none || reads === 'error' ? [] : [goal(1, x, 'm1', 'm3', 1), goal(2, y, ext ? null : 'm2', null, 1), goal(3, x, 'm5', null, 1), goal(4, y, ext ? null : 'm4', ext ? null : 'm6', 2), goal(5, x, 'm1', 'm7', 2)];
  const change = (f: (s: any) => object) => async (...a: any[]) => useMatchdayStore.setState((s: any) => (f as any)(s, ...a));
  // &records=stuck 거절된 골 하나 · local 못 올린 골 둘 · notables 기록 표가 없는 서버
  const unsent = (reads === 'stuck' ? goals.slice(-1) : reads === 'local' || reads === 'notables' ? goals.slice(-2) : []).map((g) => ({ id: g.id, goal: g, remove: false, stuck: reads === 'stuck', reason: '팀장만 기록할 수 있어요' }));
  // &autoend — 두 번째로 누른 뒤(득점자를 고른 뒤) 경기 시각을 4시간 반 전으로 바꿔 자동 종료된 것으로 만든다. 시계도 타이머도 돌리지 않는다
  if (params.has('autoend')) { let n = 0; document.addEventListener('click', () => ++n === 2 && setTimeout(() => patchMatch({ match_date: new Date(Date.now() - 4.5 * 3600_000).toISOString() }), 50), true); }
  useMatchdayStore.setState({ load: async () => reads !== 'local' && reads !== 'error', retry: async () => { await new Promise((ok) => setTimeout(ok, 300)); }, teamId: 't1', unsent, noTables: reads === 'notables',
    discard: async (id?: string) => useMatchdayStore.setState((s) => ({ stuck: 0, error: null, unsent: s.unsent.filter((u) => id && u.id !== id), goals: s.goals.filter((g) => !s.unsent.some((u) => u.id === g.id && (!id || u.id === id))) })), matchId: 'g1', available: reads === 'error' ? null : reads !== 'local' && reads !== 'notables', error: reads === 'error' ? '연결이 끊겼어요' : reads === 'stuck' ? '기록 1건을 서버에 올리지 못했어요 · 이 기기에만 남아 있어요: 팀장만 기록할 수 있어요' : null,
    pending: reads === 'local' || reads === 'notables' ? 2 : 0, stuck: reads === 'stuck' ? 1 : 0, goals, quarters: none || reads === 'error' ? [] : [{ match_id: 'g1', quarter: 1, ended_at: iso('2026-12-26T20:12:00+09:00') }],
    checkins: ids.slice(0, day === 'pre' ? 4 : 9).map((id) => ({ match_id: 'g1', team_id: 't1', team_member_id: id, checked_in_at: iso('2026-12-26T19:50:00+09:00') })) as never,
    mvpVotes: (none ? [] : ['m3', 'm4', 'm5', ...(params.has('voted') ? ['m1'] : [])]).map((v, i) => ({ match_id: 'g1', team_id: 't1', voter_id: v, candidate_id: i === 1 ? 'm6' : 'm2', updated_at: iso('2026-12-26T22:00:00+09:00') })) as never,
    memberRecords: ids.slice(0, 5).map((id, i) => ({ team_member_id: id, team_id: 't1', goals: 9 - i, assists: 2 + i, wins: 0, draws: 0, losses: 0, attend_count: 12, checkins: 9, mvps: i === 0 ? 2 : 0 })) as never,
    addGoal: change((s, ...[g]: any) => ({ goals: [...s.goals, { id: `n${s.goals.length}`, match_id: 'g1', quarter: g.quarter, side: g.side, scorer_id: g.scorerId, assist_id: g.assistId, created_at: new Date().toISOString() }] })) as never,
    removeGoal: change((s, ...[id]: any) => ({ goals: s.goals.filter((g: any) => g.id !== id) })) as never,
    endQuarter: change((s, ...[q]: any) => ({ quarters: [...s.quarters, { match_id: 'g1', quarter: q, ended_at: new Date().toISOString() }] })) as never,
    toggleCheckin: change((s, ...[id]: any) => ({ checkins: s.checkins.some((c: any) => c.team_member_id === id) ? s.checkins.filter((c: any) => c.team_member_id !== id) : [...s.checkins, { team_member_id: id }] })) as never,
    voteMvp: change((s, ...[id]: any) => ({ mvpVotes: [...s.mvpVotes.filter((v: any) => v.voter_id !== 'm1'), { match_id: 'g1', team_id: 't1', voter_id: 'm1', candidate_id: id }] })) as never });
  const seeded = useMatchdayStore.getState();
  useMatchdayStore.subscribe((s) => { if (!s.matchId) useMatchdayStore.setState(seeded); }); // 시작 때 로그인 확인이 잠깐 비면 지워진다
  // 멈춘 타이머. 이 미리보기에서는 끝나는 시각(endAt)이 든 타이머를 아예 받지 않는다 → 시작 버튼이 눌려도 가지 않는다
  const paused = { quarter: 2, minutes: 10, left: 444, endAt: null };
  const key = clockKey('t1', 'g1');
  const set = (k: string, clock: object | null) => useTimerStore.setState((s) => ({ clocks: { ...s.clocks, [k]: clock && ({ ...clock, endAt: null } as never) }, interrupted: { ...s.interrupted, [k]: undefined } }));
  useTimerStore.setState({ load: noop, set, answer: (k: string) => set(k, paused), clocks: { [key]: none || day !== 'live' ? null : (paused as never) }, interrupted: params.has('saved') ? { [key]: paused as never } : {} });
}

// &recruit=many|none|error — 모집·가입 신청 서버가 생긴 뒤의 모습. 없으면 지금 앱 그대로(준비 중)
const recruit = params.get('recruit');
if (recruit) {
  let waiting = recruit === 'none' ? [] : [['김서진', 'FW'], ['박지호', 'GK'], ['유하린', 'DF']].map(([name, position], i) => ({ id: `r${i}`, name, position, note: '주말 저녁' }));
  const late = async () => { await new Promise((r) => setTimeout(r, 300)); if (params.has('fail')) throw new Error('network'); };
  Object.assign(recruiting, { ready: true, post: async () => null, publish: late,
    requests: async () => { if (recruit === 'error') throw new Error('network'); return waiting; },
    decide: async (id: string) => { await late(); waiting = waiting.filter((r) => r.id !== id); return 'done' as const; } });
}

// &open=… — 공개 경기 서버가 생긴 뒤의 모습. 없으면 지금 앱 그대로(우리 팀 경기와 내 참여만). 신청·하트·채팅은 화면 안의 배열만 바꾼다
const openIs = params.get('open');
if (openIs) {
  const wait = async () => { await new Promise((r) => setTimeout(r, 300)); if (params.has('fail')) throw new Error('network'); };
  const game = (id: string, day: string, title: string, place: string, region: string, count: number, size: number, fee: number, more: object = {}) => ({ id, start: iso(`2026-12-${day}:00+09:00`), title, place, region, count, capacity: size * 2, size, fee, meetBefore: 10, note: '풋살화 · 물 · 흰색 상의', approval: false, status: 'open', hostName: '왕십리 유나이티드', hostSeats: 5, mine: 'none', waitPosition: 0, liked: false, ...more }) as never as import('../../src/features/discover/openMatchService').OpenMatch;
  let games = openIs === 'none' ? [] : openIs === 'long' ? [game('o1', '26T20:00', '연말이라 더 신나는 토요일 저녁 다 같이 뛰는 친선 풋살 모임', '서울 송파구 올림픽로 잠실종합운동장 보조경기장 옆 풋살파크 A구장', '서울', 19, 11, 9999999, { mine: 'waiting', waitPosition: 12, approval: true, hostName: '왕십리 유나이티드 풋살 클럽 토요일 야간반 A팀', hostSeats: 11, liked: true, note: '풋살화, 물, 흰색 상의와 검은색 상의를 모두 챙겨 주세요. 주차장이 좁아서 대중교통을 권해요.' })] : [
    game('o1', '26T20:00', '토요일 저녁 풋살', '잠실 풋살파크 A구장', '서울', 9, 5, 10000), game('o2', '27T19:00', '일요일 저녁 풋살', '천호 풋살존 B구장', '서울', 7, 5, 12000, { mine: 'joined', liked: true }),
    game('o3', '28T21:00', '월요 야간 매치', '하남 스타풋살', '경기', 7, 6, 11000, { liked: true, approval: true }), game('o4', '31T20:00', '연말 친선전', '길동 풋살센터', '서울', 10, 5, 0),
    game('o5', '30T20:00', '수요 풋살', '성수 하이파이브', '서울', 8, 5, 10000, { mine: 'requested', approval: true }), game('o6', '29T20:00', '화요 풋살', '뚝섬 풋살장', '서울', 6, 5, 10000, { status: 'closed' }),
    game('o7', '27T10:00', '일요 아침 풋살', '판교 풋살장', '경기', 6, 5, 10000, { status: 'cancelled', liked: true }), game('o8', '20T20:00', '지난 일요 풋살', '천호 풋살존 B구장', '서울', 10, 5, 12000, { mine: 'joined' }),
    game('o9', '27T21:00', '킥데이 공개 경기', '잠실 풋살파크 B구장', '서울', 8, 5, 10000, { mine: 'host', hostTeamId: 't1', approval: true, hostName: '킥데이 FC', hostSeats: 6 })];
  const at = (id: string) => games.find((g) => g.id === id)!;
  const put = (id: string, change: object) => { games = games.map((g) => (g.id === id ? { ...g, ...change } : g)); };
  const guest = (id: string, i: number, state = 'joined') => ({ id: `${id}p${i}`, name: !['joined', 'host'].includes(at(id).mine) ? `${NAMES[i][0]}○○` : NAMES[i], position: (['FW', 'MF', 'DF', 'GK', null] as const)[i % 5], state, me: false });
  let asks = [1, 2];
  let talk = params.get('chat') === 'none' ? [] : [['김민준', '경기 10분 전까지 모여 주세요!'], ['최예준', '흰색 상의 챙겨 갈게요.']].map(([name, body], i) => ({ id: `t${i}`, from: `o2p${i}`, name, body, at: iso(`2026-12-24T09:4${i}:00+09:00`), mine: false }));
  Object.assign(openMatches, { ready: true, watch: () => () => {},
    list: async () => { if (openIs === 'loading') await new Promise(() => {}); await arrived; if (openIs === 'error') throw new Error('network'); return games; },
    people: async (id: string) => { if (params.get('people') === 'error') throw new Error('network'); const g = at(id); const me = g.mine === 'joined' ? 1 : 0; return [...Array.from({ length: Math.max(0, g.count - g.hostSeats - me) }, (_, i) => guest(id, i + 1)), ...(me ? [{ id: 'me', name: '김범준', position: 'FW', state: 'joined', me: true }] : []), ...(g.mine === 'host' ? asks.map((i) => guest(id, i + 5, 'requested')) : [])]; },
    join: async (id: string) => { await wait(); const g = at(id); const mine = g.count >= g.capacity ? 'waiting' : g.approval ? 'requested' : 'joined'; put(id, { mine, waitPosition: mine === 'waiting' ? 1 : 0, count: g.count + (mine === 'joined' ? 1 : 0) }); return mine; },
    leave: async (id: string) => { await wait(); const g = at(id); put(id, { mine: 'none', waitPosition: 0, count: g.count - (g.mine === 'joined' ? 1 : 0) }); },
    like: async (id: string, liked: boolean) => { await wait(); put(id, { liked }); }, setStatus: async (id: string, status: string) => { await wait(); put(id, { status }); },
    decide: async (id: string, person: string, ok: boolean) => { await wait(); asks = asks.filter((i) => `${id}p${i + 5}` !== person); if (ok) put(id, { count: at(id).count + 1 }); return 'done'; },
    publish: async (_: string, d: object) => { await wait(); games = [...games, { ...at('o1'), ...d, id: 'new', count: (d as { hostSeats: number }).hostSeats, mine: 'host', hostTeamId: 't1', hostName: '킥데이 FC', liked: false } as never]; return 'new'; },
    messages: async () => { if (params.get('chat') === 'error') throw new Error('network'); return talk; },
    send: async (_: string, body: string) => { await wait(); talk = [...talk, { id: `t${talk.length}`, from: 'me', name: '김범준', body, at: new Date().toISOString(), mine: true }]; }, report: wait, block: wait });
}

if (late) {
  const hold = (store: any, empty: object) => { const full = Object.fromEntries(Object.keys(empty).map((k) => [k, store.getState()[k]])); store.setState(empty); return () => store.setState(full); };
  const back = params.get('late') === 'booking' ? [hold(useBookingStore, { byMatch: {}, loaded: false })] : [
    hold(useAnnouncementsStore, { announcements: [], loaded: false }), hold(usePollsStore, { polls: [], loaded: false }), hold(useBookingStore, { byMatch: {}, loaded: false }),
    hold(useSettlementStore, { current: null, others: [], past: [], loaded: false }), hold(useAssignmentStore, { assignments: [], loaded: false }), hold(useRecordsStore, { data: null }),
    ...(params.get('late') === 'matches' ? [hold(useAttendanceStore, { matches: [], loaded: false })] : []),
  ];
  (globalThis as never as { finishLate: () => void }).finishLate = () => { arrive(); back.forEach((f) => f()); };
}

// &tour — 처음 들어온 사람의 홈 안내. 없으면 뜨지 않아 다른 캡처를 가리지 않는다
if (params.has('tour') && !params.has('start')) useTour.getState().replay();

const bottom = Number(params.get('inset') ?? 0);
const Stack = createNativeStackNavigator();
function Preview() {
  useAppFonts();
  return (
    <SafeAreaProvider>
      <SafeAreaInsetsContext.Provider value={{ top: 0, left: 0, right: 0, bottom }}>
      <View style={{ flex: 1, backgroundColor: colors.bgRoot }}>
        <NavigationContainer ref={(n) => { (globalThis as any).go = n?.navigate; (globalThis as any).nav = n; }} theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } }}>
          <Stack.Navigator initialRouteName={params.has('blocked') ? 'ConnectionError' : 'Main'} screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Main" component={MainScreen} initialParams={{ screen: params.get('tab') ?? 'Home' }} />
            <Stack.Screen name="ConnectionError" component={ConnectionErrorScreen} />
            <Stack.Screen name="SavedSchedule">{() => <SavedScheduleScreen />}</Stack.Screen>
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="MyPage" component={MyPageScreen} />
            <Stack.Screen name="Records" component={RecordsScreen} />
            <Stack.Screen name="AppSettings" component={AppSettingsScreen} />
            <Stack.Screen name="TeamSettings" component={TeamSettingsScreen} />
            <Stack.Screen name="Members" component={MembersScreen} />
            <Stack.Screen name="Region" component={RegionScreen} />
            <Stack.Screen name="Announcements" component={AnnouncementsScreen} />
            <Stack.Screen name="Announcement" component={AnnouncementScreen} />
            <Stack.Screen name="Roster" component={RosterScreen as never} />
            <Stack.Screen name="MatchDetail" component={MatchDetailScreen as never} />
            <Stack.Screen name="MatchForm" component={MatchFormScreen as never} />
            <Stack.Screen name="Booking" component={BookingScreen as never} />
            <Stack.Screen name="SettlementForm" component={SettlementFormScreen} />
            <Stack.Screen name="SettlementAccount" component={SettlementAccountScreen} />
            <Stack.Screen name="PastSettlements" component={PastSettlementsScreen} />
            <Stack.Screen name="JoinTeam" component={TeamStartScreen} />
            <Stack.Screen name="Hiring" component={HiringScreen} />
            <Stack.Screen name="Applications" component={ApplicationsScreen} />
            <Stack.Screen name="OpenMatch" component={OpenMatchScreen} />
            <Stack.Screen name="PublishMatch" component={PublishMatchScreen} />
          </Stack.Navigator>
        </NavigationContainer>
        <ToastHost />
      </View>
      </SafeAreaInsetsContext.Provider>
    </SafeAreaProvider>
  );
}
registerRootComponent(params.has('start') ? prepareStart(params, mine, members) : Preview);
