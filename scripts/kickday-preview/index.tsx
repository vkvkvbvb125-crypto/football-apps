// Kickday 시안 대조 캡처용 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (scripts/ 아래, 앱 진입점은 index.ts).
// 실제 MainTabNavigator·HomeScreen 을 시안과 같은 예시 데이터로 띄운다. 스토어 불러오기 함수는 아무것도 안 하게 바꿔 네트워크·DB 를 쓰지 않는다.
// 주소: ?role=admin|member &weather[=rain] &booked &nofav &geo &state=voted|pending-venue|waiting|absent|locked|long|empty|loading|error &many &settle=none|pending|past|allpaid|two|long|surplus &noaccount &posts=none|error|loading &set=error|loading|none &solo &longteam &fail &notify=partial|none|fail &tab=화면 이름. 시계는 shots.mjs 가 2026-12-24 10:00 KST 로 고정한다.
import { registerRootComponent } from 'expo';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainTabNavigator } from '../../src/navigation/MainTabNavigator';
import { RosterScreen } from '../../src/features/attendance/screens/RosterScreen';
import { MatchDetailScreen } from '../../src/features/attendance/screens/MatchDetailScreen';
import { MatchFormScreen } from '../../src/features/attendance/screens/MatchFormScreen';
import { BookingScreen } from '../../src/features/booking/BookingScreen';
import { useBookingStore } from '../../src/features/booking/bookingStore';
import { HiringScreen } from '../../src/features/open/OpenScreens';
import { SettlementFormScreen } from '../../src/features/settlement/screens/SettlementFormScreen';
import { SettlementAccountScreen } from '../../src/features/settlement/screens/SettlementAccountScreen';
import { PastSettlementsScreen } from '../../src/features/settlement/screens/PastSettlementsScreen';
import { TeamSettingsScreen } from '../../src/features/team/screens/TeamSettingsScreen';
import { MembersScreen } from '../../src/features/team/screens/MembersScreen';
import { RegionScreen } from '../../src/features/team/screens/RegionScreen';
import { AnnouncementsScreen } from '../../src/features/announcements/screens/AnnouncementsScreen';
import { AnnouncementScreen } from '../../src/features/announcements/screens/AnnouncementScreen';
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
  id: 'g1', team_id: 't1', match_date: iso('2026-12-26T20:00:00+09:00'), location: '잠실 풋살파크 A구장', address: '서울 송파구 잠실동', latitude: params.has('weather') ? 37.51 : null, longitude: params.has('weather') ? 127.07 : null,
  place_category: null, vote_deadline: iso('2026-12-25T23:59:00+09:00'), status: 'open' as const, quarter_minutes: 10, team_count: 2, capacity: 10, venue_id: null, location_pending: false,
  match_type: 'intra' as const, opponent_name: null, created_by: 'm1', created_at: iso('2026-12-20T00:00:00+09:00'),
  votes: members.slice(1, 10).map((m, i) => ({ id: `v${i}`, match_id: 'g1', team_member_id: m.id, status: 'attend' as const, updated_at: iso(`2026-12-2${1 + Math.floor(i / 3)}T1${i % 3}:00:00+09:00`) })),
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
const fav = (id: string, name: string, default_fee: number | null) => ({ id, team_id: 't1', name, default_fee, booking_url: null, created_by: 'm1', created_at: iso('2026-12-01T00:00:00+09:00') });
useBookingStore.setState({ teamId: 't1', loaded: true, error: null, load: noop, favorites: params.has('nofav') ? [] : [fav('f1', '잠실 풋살파크 A구장', 150000)], addFavorite: noop,
  byMatch: params.has('booked') ? { g1: { match_id: 'g1', team_id: 't1', venue_name: '잠실 풋살파크 A구장', fee: 150000, booking_ref: null, booking_url: null, memo: '조끼 대여 포함', created_by: 'm1', created_at: iso('2026-12-21T00:00:00+09:00'), updated_at: iso('2026-12-21T00:00:00+09:00') }, g0: { match_id: 'g0', team_id: 't1', venue_name: '잠실 풋살파크 A구장', fee: 150000, booking_ref: null, booking_url: null, memo: '조끼 대여 포함', created_by: 'm1', created_at: iso('2026-12-21T00:00:00+09:00'), updated_at: iso('2026-12-21T00:00:00+09:00') } } : {} } as never);
// 서버 함수: 예보·장소 검색은 예시 응답, 알림은 보내지 않고 결과만 흉내낸다 (&notify=partial|none|fail, 없으면 모두 성공)
const sendNotice = ({ userIds }: { userIds?: string[] }) => {
  const n = userIds?.length ?? members.length - 1;
  const how = params.get('notify');
  if (how === 'fail') return { error: new Error('끊김'), data: null };
  if (how === 'none') return { error: null, data: { sent: 0, recipients: n } };
  return { error: null, data: { sent: n, recipients: n, result: { data: Array.from({ length: n }, (_, i) => ({ status: how === 'partial' && i % 2 ? 'error' : 'ok' })) } } };
};
const place = (id: string, place_name: string, address: string, lat: number, lng: number) => ({ id, name: place_name, category: '스포츠,레저 > 풋살장', address, phone: '', latitude: lat, longitude: lng });
const wx = params.get('weather');
Object.defineProperty(supabase, 'functions', { value: { invoke: async (name: string, options?: { body: never }) => name === 'notify-team' ? sendNotice(options!.body) : ({ error: null, data: name === 'fetch-weather'
  ? wx === 'rain' ? { available: true, range: 'short', temperature: '4', precipitationChance: '80', precipitationType: '1', sky: '4' } : { available: true, range: 'short', temperature: '3', precipitationChance: '10', precipitationType: '0', sky: '1' }
  : name === 'search-places' ? { results: [place('k1', '하이파이브 스타디움 1구장', '서울 성동구 성수동', 37.52, 127.08), place('k2', '뚝섬 풋살장', '서울 광진구 자양동', 37.53, 127.07)] } : {} }) } });
supabase.rpc = (async () => ({ data: { sync: 'no_settlement' }, error: null })) as never;
if (params.has('geo')) {
  const pos = { coords: { latitude: 37.515, longitude: 127.08, accuracy: 10 }, timestamp: Date.now() };
  Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'granted' }) } });
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (ok: (p: unknown) => void) => ok(pos), watchPosition: () => 0, clearWatch() {} } });
}

useTeamStore.setState({ activeTeam: { membershipId: 'm1', role, team }, members, loaded: true, loadMembers: noop, loadMemberships: noop });
useAttendanceStore.setState({ teamId: 't1', matches: [past, roomy, later, filled], loaded: true, loadMatches: noop,
  createMatch: async (input: unknown) => addMatches([input]), createMatches: async (inputs: unknown[]) => addMatches(inputs),
  updateMatch: async (id: string, input: unknown) => (useAttendanceStore.setState((s) => ({ matches: s.matches.map((m) => (m.id === id ? { ...m, ...toRow(input) } : m)) })), true),
  deleteMatch: async (id: string) => (useAttendanceStore.setState((s) => ({ matches: s.matches.filter((m) => m.id !== id) })), true),
  // 서버 대신 화면 안의 표만 바꾼다 — 실제 voteWithToast·토스트를 눌러 볼 수 있게
  vote: async (id: string, status: 'attend' | 'absent' | 'undecided') => useAttendanceStore.setState((s) => ({ matches: s.matches.map((m) => m.id !== id ? m : { ...m, votes: [...m.votes.filter((v) => v.team_member_id !== 'm1'), { id: 'mine', match_id: id, team_member_id: 'm1', status, updated_at: new Date().toISOString() }] }) })) } as never);
useSettlementStore.setState({ load: noop, loaded: true, current: null, past: [] });
useNotificationsStore.setState({ load: noop, loaded: true, notifications: [
  { id: 'n1', user_id: 'u1', team_id: 't1', title: '새 공지가 올라왔어요', body: '토요일은 흰색 상의 챙겨 주세요', is_read: false, created_at: iso('2026-12-24T09:00:00+09:00') } as never,
] });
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
  others: settle === 'two' ? [{ ...dues, id: 's2', memo: '12월 12일 구장비' }] : [],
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
const realFrom = supabase.from.bind(supabase);
(supabase as never as { from: unknown }).from = (table: string) => {
  if (!tables[table]) return realFrom(table as never);
  const q = { op: 'select', row: {} as any, on: 'id', hits: [] as ((r: any) => boolean)[], single: false };
  const run = async () => {
    const stuck = table === 'team_settings' ? settingsAre : /announcements|polls/.test(table) ? postsAre : null;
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
    select: () => b, order: () => b, maybeSingle: () => ((q.single = true), b),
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

const Stack = createNativeStackNavigator();
function Preview() {
  useAppFonts();
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bgRoot }}>
        <NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } }}>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Main" component={MainTabNavigator} initialParams={{ screen: params.get('tab') ?? 'Home' }} />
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
            <Stack.Screen name="Hiring" component={HiringScreen} />
          </Stack.Navigator>
        </NavigationContainer>
        <ToastHost />
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
