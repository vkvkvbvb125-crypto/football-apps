// 브라우저 안 가짜 서버 — supabase-js 가 보내는 요청(https://preview.invalid)을 네트워크에 내보내지 않고 localStorage 표로 답한다.
// 스토어·서비스·화면은 실제 앱 코드 그대로다. 정원·대기 계산도 앱(capacity.ts)이 한다. 여기서는 저장과, 서버가 막는 규칙(총무 권한·투표 마감)만 흉내 낸다.
// 주소: ?role=member (없으면 팀장) · &today=1 (다음 경기를 오늘로 → 매치데이 당일 화면) · &reset=1 (예시 데이터로 되돌리기) · &offline=1 (서버에 닿지 않는 상태) · ?start=1 (소개·로그인·가입·팀 만들기부터. 새로고침하면 다시 처음)
// &fail=goal (처음 넣은 골이 한 번 끊긴 뒤 서버에서 거절됨) · &fail=team (팀은 만들어졌는데 답을 못 받음) · &open=1 (공개 경기·가입 신청 서버가 생긴 뒤의 모습 → open.ts). 폰이 비행기 모드여도 끊긴 것으로 답한다
// ponytail: PostgREST 중 앱이 쓰는 것만(eq·neq·in·lt·gt·lte·gte·is·not, order, limit, 관계 포함 조회). 새 표·RPC 를 쓰는 화면이 생기면 FKS·seed·rpc 에 더한다.
type Row = Record<string, any>;
type Tables = Record<string, Row[]>;

export const ORIGIN = 'https://preview.invalid';
const SEED_VERSION = 8; // 예시 데이터 모양을 바꾸면 올린다 → 폰에 남은 예전 데이터를 버린다
const params = new URLSearchParams(location.search);
/** 처음 쓰는 사람 — 로그인도 팀도 없다 */
export const start = params.get('start') === '1';
const role = start || params.get('role') === 'member' ? 'member' : 'admin';
const today = !start && params.get('today') === '1';
/** 아직 없는 서버(공개 경기·가입 신청)가 있는 것처럼 — 자료도 따로 가진다 */
export const opened = !start && params.get('open') === '1';
const V = start ? 'start' : `${role}${today ? '-today' : ''}${opened ? '-open' : ''}`; // 팀장·팀원 화면은 데이터를 따로 가진다
const DB_KEY = `kickday-preview:${V}`;
const USER = start ? 'u0' : 'u1';
export const H = 3600_000;
export const iso = (t: number) => new Date(t).toISOString();
if (start) {
  // 넣은 이름·이메일·비밀번호가 이 폰에 남지 않게 저장소를 통째로 메모리로 바꾼다. 새로고침하면 사라져 처음부터 시작하고, 팀장·팀원 화면의 저장소와도 섞이지 않는다
  const m = new Map<string, string>();
  const memory = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  Object.defineProperty(window, 'localStorage', { value: memory, configurable: true });
  if (window.localStorage !== (memory as unknown)) throw new Error('저장소를 메모리로 바꾸지 못했어요'); // 바꾸지 못했으면 아무것도 받지 않는다
  (globalThis as any).BroadcastChannel = undefined; // 같은 폰에 열린 팀장·팀원 탭에 로그인 상태를 알리지 않는다
}
const DAY = iso(Date.now() + 9 * H).slice(0, 10); // 연 날(한국 시간)

// ── 예시 데이터: scripts/kickday-preview(묶음 1·2 시안)와 같은 팀·경기·공지·투표·회비. 날짜만 오늘 기준으로 움직인다 ──
function seed(): Tables {
  const now = Date.now();
  const k = new Date(now + 9 * H);
  const day = (offset: number, hour: number) => Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + offset, hour - 9);
  const names = ['김범준', '김민준', '이서준', '최예준', '강하준', '조현우', '박도윤', '정지우', '윤서진', '한승우', '임준우', '한도현'];
  const m = names.map((_, i) => `m${i + 1}`);
  const leader = role === 'admin' ? 'm1' : 'm2'; // 팀원으로 볼 때는 김민준이 팀장
  const g = (n: number) => `${V}-g${n}`; // 기기에 남는 매치데이 기록이 팀장·팀원끼리 섞이지 않게
  const match = (n: number, date: number, over: Row = {}): Row => ({
    id: g(n), team_id: 't1', match_date: iso(date), location: '잠실 풋살파크 A구장', address: '서울 송파구 잠실동', latitude: 37.515, longitude: 127.073,
    place_category: '풋살장', vote_deadline: null, status: 'open', quarter_minutes: 10, team_count: 2, capacity: 10, venue_id: null,
    location_pending: false, match_type: 'intra', opponent_name: null, created_by: leader, created_at: iso(now - 96 * H), ...over,
  });
  const votes = (n: number, ids: string[], status = 'attend') =>
    ids.map((id, i) => ({ id: `${g(n)}-${id}`, match_id: g(n), team_member_id: id, status, updated_at: iso(now - (60 - i) * H) }));
  const PAST = [[7, 33, 140000], [8, 61, 150000], [9, 96, 150000]]; // 완료한 정산 [경기, 며칠 전, 총액]
  const bank = { bank_name: '킥데이은행', account_no: '000-0000-0000', account_holder: names[leader === 'm1' ? 0 : 1] }; // 예시 번호
  const matches = [
    match(1, day(today ? 0 : 2, 20), { vote_deadline: today ? null : iso(day(1, 24) - 60_000) }) /* 당일 화면은 밤 8시가 지나 열어도 눌러 볼 수 있게 마감 없음 */,
    match(2, day(3, 9), { location: '성수 하이파이브 2구장', address: '서울 성동구 성수동', latitude: 37.544, longitude: 127.056, match_type: 'external', opponent_name: 'FC 왕십리', capacity: 12 }), // 비 예보(fn) → 우천 안내
    match(3, day(7, 20)), // 정원이 다 참 → '대기 신청' 확인용
    match(4, day(-5, 20), { status: 'completed' }),
    match(5, day(-12, 20), { status: 'completed' }),
    match(6, day(-19, 20), { status: 'completed' }), // 4·6 은 아직 정산 전 → '정산할 경기' 두 개
    ...PAST.map(([n, ago]) => match(n, day(-ago, 20), { status: 'completed' })),
    ...(today ? [match(10, day(-1, 20))] : []), // 팀장이 끝내지 않은 어제 경기 → 자동 종료 화면(시안 42)
  ];
  const paid = (i: number) => ({ marked_paid_at: i > 0 && i < 7 ? iso(now - 30 * H) : null, confirmed_at: i > 0 && i < 5 ? iso(now - 20 * H) : null });
  // 경기 기록 [경기, 시작 시각, 종료한 쿼터 수, 골(쿼터·편·득점·도움)]. 점수는 골 수와 같다
  type G = [number, string, string | null, string | null];
  const RECORDS: [number, number, number, G[]][] = [
    [4, day(-5, 20), 2, [[1, 'A', 'm3', 'm1'], [1, 'B', 'm2', null], [1, 'A', 'm1', 'm3'], [2, 'B', 'm4', 'm6']]],
    ...(today ? [[10, day(-1, 20), 2, [[1, 'A', 'm5', 'm3'], [1, 'B', 'm4', null], [2, 'A', 'm7', null]]] as [number, number, number, G[]]] : []),
    ...(today && role === 'member' ? [[1, now - 25 * 60_000, 1, [[1, 'A', 'm3', 'm1'], [1, 'B', 'm2', 'm4'], [2, 'A', 'm5', null]]] as [number, number, number, G[]]] : []), // 팀장이 2쿼터를 적는 중 → 팀원 화면(41)에 점수가 보인다. 타이머 값은 넣지 않는다
  ];
  const teamed = RECORDS.map(([n]) => n);
  const noes = (r: (typeof RECORDS)[number]) => [...new Set([...Array.from({ length: r[2] }, (_, i) => i + 1), ...r[3].map((x) => x[0])])];
  return {
    profiles: [...names, ...(start ? ['이하늘'] : [])].map((n, i) => ({ id: i < 12 ? `u${i + 1}` : USER, kakao_id: null, display_name: n, avatar_url: null, push_token: null, created_at: iso(now) })),
    teams: [{ id: 't1', name: '킥데이 FC', invite_code: 'SAMPLE-01', home_place_name: '서울 송파구', home_address: '서울 송파구', home_latitude: 37.515, home_longitude: 127.073, sport: 'futsal', created_by: leader.replace('m', 'u'), created_at: iso(now - 2700 * H) }],
    team_members: m.map((id, i) => ({ id, team_id: 't1', user_id: `u${i + 1}`, role: id === leader ? 'admin' : 'member', skill_tag: ['상', '중', '하'][i % 3], position: null, skill_level: 3 - (i % 3), joined_at: iso(now - (2600 - i) * H) })),
    team_settings: [{ team_id: 't1', default_weekdays: [5], default_time: '20:00', default_venue_id: null, default_capacity: 10, fee_mode: 'per_match', default_fee: 15000, ...bank, guest_allowed: true, guest_fee: 12000, join_approval_required: false, updated_at: iso(now) }],
    matches,
    attendance_votes: [
      ...votes(1, today && role === 'member' ? m.slice(0, 10) : m.slice(1, 10)), // 시안: 참석 9/10, 나는 미응답 (경기 중인 팀원 화면에서는 나도 뛴다)
      ...votes(2, m.slice(0, 7)),
      ...votes(3, m.slice(1, 11)),
      ...votes(4, m.slice(0, 10)),
      ...[5, 6, ...PAST.map(([n]) => n), ...(today ? [10] : [])].flatMap((n) => votes(n, m.slice(0, 10))),
    ],
    team_assignments: teamed.flatMap((n) => m.slice(0, 10).map((id, i) => ({ id: `as${n}-${i}`, match_id: g(n), team_member_id: id, group_label: i % 2 ? 'B' : 'A', updated_at: iso(now) }))),
    settlements: [{ id: 's1', match_id: g(5), team_id: 't1', total_amount: 150000, per_person: 15000, surplus: 0, memo: `${k.getUTCMonth() + 1}월 구장비`, ...bank, status: 'open', created_by: leader, created_at: iso(now - 48 * H), completed_at: null, booking_fee: 130000 },
      ...PAST.map(([n, ago, total]) => ({ id: `s${n}`, match_id: g(n), team_id: 't1', total_amount: total, per_person: total / 10, surplus: 0, memo: `${new Date(day(-ago, 20) + 9 * H).getUTCMonth() + 1}월 구장비`, ...bank, status: 'done', created_by: leader, created_at: iso(day(1 - ago, 10)), completed_at: iso(day(4 - ago, 10)), booking_fee: null }))],
    settlement_shares: m.slice(0, 10).map((id, i) => ({ id: `sh${i}`, settlement_id: 's1', team_member_id: id, guest_name: null, amount: 15000, exempt: false, ...paid(i) }))
      .concat(PAST.flatMap(([n, ago, total]) => m.slice(0, 10).map((id, i) => ({ id: `sh${n}-${i}`, settlement_id: `s${n}`, team_member_id: id, guest_name: null, amount: total / 10, exempt: false, marked_paid_at: iso(day(2 - ago, 10)), confirmed_at: iso(day(3 - ago, 10)) })))),
    // 비용 화면(85·86): 다음 경기는 예상, 5는 정산과 이어진 구장비(나머지 20,000원은 그 밖의 비용), 4(이번 경기로 잡힌다)·6은 정산 전
    match_bookings: [[1, 150000], [4, 150000], [5, 130000], [6, 140000]].map(([n, fee]) => ({ match_id: g(n), team_id: 't1', venue_name: '잠실 풋살파크 A구장', fee, booking_ref: null, memo: null, booking_url: null, created_by: leader, created_at: iso(now - 90 * H), updated_at: iso(now - 90 * H) })),
    venues: [], venue_slots: [], waitlist: [], match_checkins: [],
    favorite_venues: [{ id: 'f1', team_id: 't1', name: '잠실 풋살파크 A구장', default_fee: 150000, booking_url: null, created_by: leader, created_at: iso(now) }],
    match_games: RECORDS.flatMap((r) => noes(r).map((no) => ({ id: `${g(r[0])}-q${no}`, match_id: g(r[0]), game_no: no, created_by: leader, created_at: iso(r[1]), ended_at: no <= r[2] ? iso(r[1] + no * 12 * 60_000) : null }))),
    match_game_scores: RECORDS.flatMap((r) => noes(r).flatMap((no) => ['A', 'B'].map((l) => ({ game_id: `${g(r[0])}-q${no}`, group_label: l, score: r[3].filter((x) => x[0] === no && x[1] === l).length })))),
    match_goals: RECORDS.flatMap(([n, at, , goals]) => goals.map(([no, side, scorer, assist], i) => ({
      id: `${g(n)}-goal${i + 1}`, game_id: `${g(n)}-q${no}`, group_label: side, scorer_member_id: scorer, scorer_guest_name: null, assist_member_id: assist, assist_guest_name: null, is_own_goal: false, minute: null, created_at: iso(at + (i + 1) * 5 * 60_000),
    }))),
    match_goal_removals: [],
    match_mvp_votes: ['m3', 'm3', 'm4'].map((c, i) => ({ match_id: g(4), team_id: 't1', voter_id: `m${i + 5}`, candidate_id: c, updated_at: iso(now) })),
    // 제목 끝말은 앱·서버가 실제로 붙이는 것 그대로 (features/notifications/utils/notice.ts)
    notifications: ([['공지사항', '토요일은 흰색 상의 챙겨 주세요', now - H, false], ['정산 요청', '경기 회비 15,000원을 보내 주세요', now - 2 * H, false], ['참석 투표 독촉', '경기 참석 투표를 아직 안 하셨어요 — 지금 투표해주세요', day(-1, 19), true],
      ['새 경기 3건', '20:00부터 매주 경기가 등록됐어요', day(-3, 20), true], ['경기 일정 변경', '20:00 · 잠실 풋살파크 A구장', day(-9, 12), true]] as const)
      .map(([title, body, at, is_read], i) => ({ id: `n${i + 1}`, user_id: 'u1', team_id: 't1', title: `킥데이 FC ${title}`, body, is_read, created_at: iso(at) })),
    announcements: [{ id: 'a1', team_id: 't1', author_id: leader, title: '토요일은 흰색 상의 챙겨 주세요', body: '이번 자체전은 흰색 상의를 입고 진행해요.', is_pinned: true, created_at: iso(now - 2 * H), updated_at: iso(now - 2 * H) },
      ...([['a2', '구장비 안내', '구장비는 정산 화면에서 확인해 주세요.', -4], ['a3', '연말 경기 일정', '이번 달까지 하고 다음 달 첫 주는 쉬어요.', -6], ['a4', '신규 팀원 소개', '한승우 님이 합류했어요. 반갑게 맞아 주세요.', -11]] as const)
        .map(([id, title, body, d]) => ({ id, team_id: 't1', author_id: leader, title, body, is_pinned: false, created_at: iso(day(d, 8)), updated_at: iso(day(d, 8)) }))],
    polls: [{ id: 'p1', team_id: 't1', author_id: leader, question: '연말 회식 언제가 좋을까요?', options: ['일요일 저녁', '수요일 경기 후'], deadline: iso(now + 120 * H), created_at: iso(now - 20 * H) },
      { id: 'p2', team_id: 't1', author_id: leader, question: '새 조끼는 무슨 색이 좋을까요?', options: ['주황', '형광 초록'], deadline: iso(day(-3, 21)), created_at: iso(day(-8, 9)) }], // 마감된 투표
    poll_responses: m.slice(1, 9).map((id, i) => ({ id: `pr${i}`, poll_id: 'p1', team_member_id: id, option_index: [1, 1, 0, 1, 0, 1, 0, 1][i], updated_at: iso(now) }))
      .concat(m.slice(0, 6).map((id, i) => ({ id: `pq${i}`, poll_id: 'p2', team_member_id: id, option_index: i < 4 ? 0 : 1, updated_at: iso(day(-4, 12)) }))),
  };
}

// ── 저장소: 요청마다 새로 읽는다 (같은 폰에서 탭 두 개를 열어도 서로 덮어쓰지 않게) ──
const forget = () => Object.keys(localStorage).filter((k) => k === DB_KEY || k.includes(`${V}-g`)).forEach((k) => localStorage.removeItem(k)); // 표 + 기기에 남은 매치데이 기록
if (params.get('reset') === '1') {
  forget();
  params.delete('reset');
  history.replaceState(null, '', `${location.pathname}?${params}`);
}
// 당일 화면은 날이 바뀌면 새로 만든다 — 어제 연 '오늘 경기'가 남지 않게. 켜 둔 채 자정을 넘길 때는 그대로 둔다
if (today && (() => { try { return JSON.parse(localStorage.getItem(DB_KEY) ?? 'null')?.d !== DAY; } catch { return true; } })()) forget();
export function load(): Tables {
  try {
    const saved = JSON.parse(localStorage.getItem(DB_KEY) ?? 'null');
    if (saved?.v === SEED_VERSION) return saved.t;
  } catch {}
  forget(); // 예전 예시 데이터는 섞지 않고 통째로 버린다
  const t = seed();
  save(t);
  return t;
}
export const save = (t: Tables) => localStorage.setItem(DB_KEY, JSON.stringify({ v: SEED_VERSION, d: DAY, t }));

// ── 표 사이 관계 [자식, 열, 부모] — 관계 포함 조회와 삭제 연쇄에 같이 쓴다 ──
const FKS: [string, string, string][] = [
  ['team_members', 'user_id', 'profiles'], ['team_members', 'team_id', 'teams'], ['matches', 'team_id', 'teams'],
  ['attendance_votes', 'match_id', 'matches'], ['attendance_votes', 'team_member_id', 'team_members'],
  ['team_assignments', 'match_id', 'matches'], ['team_assignments', 'team_member_id', 'team_members'],
  ['settlements', 'match_id', 'matches'], ['settlement_shares', 'settlement_id', 'settlements'], ['settlement_shares', 'team_member_id', 'team_members'],
  ['match_bookings', 'match_id', 'matches'], ['match_checkins', 'match_id', 'matches'], ['match_checkins', 'team_member_id', 'team_members'],
  ['match_games', 'match_id', 'matches'], ['match_game_scores', 'game_id', 'match_games'], ['match_goals', 'game_id', 'match_games'],
  ['match_mvp_votes', 'match_id', 'matches'], ['match_mvp_votes', 'voter_id', 'team_members'], ['match_mvp_votes', 'candidate_id', 'team_members'],
  ['poll_responses', 'poll_id', 'polls'], ['poll_responses', 'team_member_id', 'team_members'], ['venue_slots', 'venue_id', 'venues'],
];
const PK: Record<string, string[]> = {
  team_settings: ['team_id'], match_bookings: ['match_id'], match_checkins: ['match_id', 'team_member_id'], match_mvp_votes: ['match_id', 'voter_id'], match_game_scores: ['game_id', 'group_label'],
};
const DEFAULTS: Record<string, () => Row> = {
  matches: () => ({ status: 'open', quarter_minutes: 10, team_count: 2, capacity: 10, venue_id: null, location_pending: false, match_type: 'intra', opponent_name: null, vote_deadline: null }),
  settlements: () => ({ surplus: 0, memo: null, bank_name: null, account_no: null, account_holder: null, status: 'open', completed_at: null, booking_fee: null }),
  match_checkins: () => ({ checked_in_at: iso(Date.now()) }),
};

class Reject extends Error {
  constructor(public status: number, message: string, public code = 'P0001') { super(message); }
}
const denied = () => new Reject(403, 'new row violates row-level security policy', '42501');
export const uid = () => crypto.randomUUID();
/** 그 팀에서 나 */
const meIn = (t: Tables, team: string) => t.team_members.find((x) => x.user_id === USER && x.team_id === team);
const isMe = (t: Tables, member: string) => t.team_members.some((x) => x.id === member && x.user_id === USER);
export const isAdmin = (t: Tables, team: string) => meIn(t, team)?.role === 'admin';
const matchTeam = (t: Tables, match: string) => t.matches.find((x) => x.id === match)?.team_id;
const teamOf = (t: Tables, table: string, r: Row): string => (table === 'teams' ? r.id : r.team_id)
  ?? matchTeam(t, r.match_id ?? t.match_games.find((x) => x.id === r.game_id)?.match_id) ?? t.settlements.find((x) => x.id === r.settlement_id)?.team_id ?? t.venues.find((x) => x.id === r.venue_id)?.team_id;

/** 서버 RLS 가운데 화면에 영향을 주는 것만 (supabase/migrations) */
function mayWrite(t: Tables, table: string, r: Row): boolean {
  const open = (at?: string | null) => !at || Date.parse(at) > Date.now();
  switch (table) {
    case 'attendance_votes': return isMe(t, r.team_member_id) && open(t.matches.find((m) => m.id === r.match_id)?.vote_deadline);
    case 'poll_responses': return isMe(t, r.team_member_id) && open(t.polls.find((p) => p.id === r.poll_id)?.deadline);
    case 'match_mvp_votes': {
      const m = t.matches.find((x) => x.id === r.match_id);
      return isMe(t, r.voter_id) && !isMe(t, r.candidate_id) && !!m && (m.status === 'completed' || Date.now() >= Date.parse(m.match_date) + 4 * H);
    }
    case 'match_checkins':
    case 'settlement_shares': return isAdmin(t, teamOf(t, table, r)) || isMe(t, r.team_member_id);
    case 'notifications': return r.user_id === USER;
    case 'profiles': return r.id === USER;
    default: return isAdmin(t, teamOf(t, table, r));
  }
}

function removeRows(t: Tables, table: string, rows: Row[]) {
  if (!rows.length) return;
  t[table] = t[table].filter((r) => !rows.includes(r));
  if (table === 'team_members') for (const [child, col] of [['match_goals', 'scorer_member_id'], ['match_goals', 'assist_member_id'], ['announcements', 'author_id'], ['polls', 'author_id']]) // on delete set null
    t[child].forEach((c) => { if (rows.some((r) => r.id === c[col])) c[col] = null; });
  for (const [child, col, parent] of FKS) if (parent === table && t[child]) removeRows(t, child, t[child].filter((c) => rows.some((r) => r.id === c[col])));
}

function view(t: Tables, name: string): Row[] | null {
  const count = (rows: Row[], f: (r: Row) => boolean) => rows.filter(f).length;
  if (name === 'team_member_stats')
    return t.team_members.map((m) => {
      const mine = t.attendance_votes.filter((v) => v.team_member_id === m.id);
      const attend = count(mine, (v) => v.status === 'attend');
      return { team_member_id: m.id, team_id: m.team_id, attend_count: attend, vote_count: mine.length, attendance_rate: mine.length ? Math.round((attend / mine.length) * 100) : null };
    });
  if (name === 'team_member_records') {
    const results = t.match_games.filter((g) => g.ended_at).flatMap((g) => {
      const s = t.match_game_scores.filter((x) => x.game_id === g.id);
      const top = Math.max(...s.map((x) => x.score));
      return s.map((x) => ({ match: g.match_id, side: x.group_label, r: x.score < top ? 'l' : s.filter((y) => y.score === top).length > 1 ? 'd' : 'w' }));
    });
    const mvps = t.matches.flatMap((m) => {
      const c: Record<string, number> = {};
      t.match_mvp_votes.filter((v) => v.match_id === m.id).forEach((v) => (c[v.candidate_id] = (c[v.candidate_id] ?? 0) + 1));
      return Object.keys(c).filter((id) => c[id] === Math.max(...Object.values(c)));
    });
    return t.team_members.map((m) => {
      const played = results.filter((x) => t.team_assignments.some((a) => a.match_id === x.match && a.team_member_id === m.id && a.group_label === x.side)
        || (x.side === 'US' && t.attendance_votes.some((v) => v.match_id === x.match && v.team_member_id === m.id && v.status === 'attend')));
      return {
        team_member_id: m.id, team_id: m.team_id, goals: count(t.match_goals, (x) => x.scorer_member_id === m.id && !x.is_own_goal), assists: count(t.match_goals, (x) => x.assist_member_id === m.id),
        wins: count(played, (x) => x.r === 'w'), draws: count(played, (x) => x.r === 'd'), losses: count(played, (x) => x.r === 'l'),
        attend_count: count(t.attendance_votes, (v) => v.team_member_id === m.id && v.status === 'attend' && t.matches.find((x) => x.id === v.match_id)?.status === 'completed'),
        checkins: count(t.match_checkins, (c) => c.team_member_id === m.id), mvps: count(mvps as any, (id) => (id as any) === m.id),
      };
    });
  }
  return null;
}

/** 'id, profiles ( name ), a ( b ( c ) )' → 관계 이름과 그 안쪽 select */
function embeds(select: string): [string, string][] {
  const out: [string, string][] = [];
  let depth = 0, start = 0, name = '';
  for (let i = 0; i < select.length; i++) {
    if (select[i] === '(' && depth++ === 0) { name = select.slice(0, i).split(',').pop()!.trim().split(':').pop()!.split('!')[0]; start = i + 1; }
    if (select[i] === ')' && --depth === 0) out.push([name, select.slice(start, i)]);
  }
  return out;
}

const OPS: Record<string, (a: any, b: string) => boolean> = {
  eq: (a, b) => String(a) === b, neq: (a, b) => String(a) !== b, is: (a, b) => String(a ?? null) === b,
  lt: (a, b) => a < b, lte: (a, b) => a <= b, gt: (a, b) => a > b, gte: (a, b) => a >= b,
  in: (a, b) => b.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')).includes(String(a)),
};
const RESERVED = ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'];
function filters(q: URLSearchParams, prefix = ''): (r: Row) => boolean {
  const tests = [...q].filter(([k]) => !RESERVED.includes(k) && (prefix ? k.startsWith(prefix) : !k.includes('.'))).map(([k, v]) => {
    const [, not, op, value] = v.match(/^(not\.)?(\w+)\.([\s\S]*)$/) ?? [];
    if (!OPS[op]) throw new Reject(400, `미리보기 서버가 모르는 조건: ${k}=${v}`);
    return (r: Row) => OPS[op](r[k.slice(prefix.length)], value) !== !!not;
  });
  return (r) => tests.every((f) => f(r));
}
function shape(t: Tables, table: string, r: Row, select: string, q: URLSearchParams): Row {
  const out = { ...r };
  for (const [name, inner] of embeds(select)) {
    const rows = view(t, name) ?? t[name] ?? [];
    const up = FKS.find(([c, , p]) => c === table && p === name);
    const down = FKS.find(([c, , p]) => c === name && p === table);
    const keep = filters(q, `${name}.`);
    if (up) { const p = rows.find((x) => x.id === r[up[1]]); out[name] = p ? shape(t, name, p, inner, q) : null; }
    else if (name === 'team_member_stats') out[name] = rows.find((x) => x.team_member_id === r.id) ?? null;
    else out[name] = down ? rows.filter((x) => x[down[1]] === r.id && keep(x)).map((x) => shape(t, name, x, inner, q)) : [];
  }
  return out;
}

function rest(t: Tables, method: string, table: string, q: URLSearchParams, body: any, headers: Headers): Response {
  const rows = view(t, table) ?? t[table];
  if (!rows) throw new Reject(404, `Could not find the table 'public.${table}' in the schema cache`, 'PGRST205');
  const prefer = headers.get('prefer') ?? '';
  const now = iso(Date.now());
  let hit: Row[] = [];
  if (method === 'GET' || method === 'HEAD') {
    hit = rows.filter(filters(q));
    const order = (q.get('order') ?? '').split(',').filter(Boolean).map((o) => o.split('.'));
    hit = [...hit].sort((a, b) => {
      for (const [col, dir] of order) if (a[col] !== b[col]) return (a[col] > b[col] ? 1 : -1) * (dir === 'desc' ? -1 : 1);
      return 0;
    });
    if (q.get('limit')) hit = hit.slice(0, Number(q.get('limit')));
  } else if (method === 'POST') {
    const keys = q.get('on_conflict')?.split(',') ?? PK[table] ?? ['id'];
    for (const input of [body].flat() as Row[]) {
      const old = prefer.includes('resolution=') ? t[table].find((r) => keys.every((k) => r[k] === input[k])) : undefined;
      if (!mayWrite(t, table, { ...old, ...input })) throw denied();
      if (old) {
        // 20261219000100_vote_order_realtime.sql: updated_at 은 상태가 바뀔 때만 → 대기 순번
        if (prefer.includes('merge-duplicates')) Object.assign(old, input, table === 'attendance_votes' && old.status === input.status ? {} : { updated_at: now });
        hit.push(old);
      } else {
        const row = { ...(PK[table] ? {} : { id: uid() }), created_at: now, updated_at: now, ...DEFAULTS[table]?.(), ...input };
        t[table].push(row);
        hit.push(row);
      }
    }
  } else {
    hit = rows.filter(filters(q)).filter((r) => mayWrite(t, table, r)); // 권한이 없으면 실제 서버처럼 오류 없이 0행
    const lastAdmin = (r: Row) => table === 'team_members' && r.role === 'admin' && t.team_members.filter((x) => x.team_id === r.team_id && x.role === 'admin').length === 1;
    if (hit.some(lastAdmin) && (method === 'DELETE' || body?.role === 'member')) throw new Reject(400, `LAST_ADMIN:${t.teams.find((x) => x.id === hit[0].team_id)?.name}`);
    if (method === 'PATCH') hit.forEach((r) => Object.assign(r, body));
    else removeRows(t, table, hit);
  }
  if (method !== 'GET' && method !== 'HEAD') {
    save(t);
    if (!prefer.includes('return=representation')) return new Response(null, { status: method === 'POST' ? 201 : 204 });
  }
  const data = hit.map((r) => shape(t, table, r, q.get('select') ?? '*', q));
  if (!headers.get('accept')?.includes('vnd.pgrst.object')) return json(data);
  if (data.length !== 1) throw new Reject(406, 'JSON object requested, multiple (or no) rows returned', 'PGRST116');
  return json(data[0]);
}

function rpc(t: Tables, name: string, a: Row): any {
  const now = iso(Date.now());
  const team = matchTeam(t, a.p_match_id);
  const me = team && meIn(t, team)?.id;
  const admin = () => { if (!team || !isAdmin(t, team)) throw denied(); };
  const perPerson = (total: number, n: number) => (n ? Math.ceil(total / n / 10) * 10 : 0); // create_settlement 과 같은 10원 올림
  const game = () => {
    admin();
    let g = t.match_games.find((x) => x.match_id === a.p_match_id && x.game_no === a.p_game_no);
    if (!g) t.match_games.push((g = { id: uid(), match_id: a.p_match_id, game_no: a.p_game_no, created_by: me, created_at: now, ended_at: null }));
    return g;
  };
  switch (name) {
    case 'create_settlement': {
      admin();
      if (t.settlements.some((s) => s.match_id === a.p_match_id)) throw new Reject(409, '이미 정산이 있는 경기예요', '23505');
      const per = perPerson(a.p_total_amount, a.p_targets.length);
      const id = uid();
      t.settlements.push({
        id, match_id: a.p_match_id, team_id: team, total_amount: a.p_total_amount, per_person: per, surplus: per * a.p_targets.length - a.p_total_amount, memo: a.p_memo, bank_name: a.p_bank_name,
        account_no: a.p_account_no, account_holder: a.p_account_holder, status: 'open', created_by: me, created_at: now, completed_at: null, booking_fee: t.match_bookings.find((b) => b.match_id === a.p_match_id)?.fee ?? null,
      });
      a.p_targets.forEach((x: Row) => t.settlement_shares.push({ id: uid(), settlement_id: id, team_member_id: x.team_member_id ?? null, guest_name: x.guest_name ?? null, amount: per, exempt: false, marked_paid_at: null, confirmed_at: null }));
      return id;
    }
    case 'save_match_booking': {
      admin();
      const old = t.match_bookings.find((b) => b.match_id === a.p_match_id);
      const next = { venue_name: a.p_venue_name.trim(), fee: a.p_fee, booking_ref: a.p_booking_ref?.trim() || null, memo: a.p_memo ?? null, booking_url: a.p_booking_url ?? null, updated_at: now };
      if (old) Object.assign(old, next);
      else t.match_bookings.push({ match_id: a.p_match_id, team_id: team, created_by: me, created_at: now, ...next });
      const s = t.settlements.find((x) => x.match_id === a.p_match_id);
      const sync = (v: string) => ({ sync: v, settlement_id: s?.id ?? null });
      if (!s) return sync('no_settlement');
      if (s.booking_fee == null) return sync('unlinked');
      if (s.booking_fee === a.p_fee) return sync('unchanged');
      const shares = t.settlement_shares.filter((x) => x.settlement_id === s.id);
      if (s.status !== 'open' || shares.some((x) => x.marked_paid_at || x.confirmed_at)) return sync('locked');
      const total = Math.max(0, s.total_amount - s.booking_fee + a.p_fee);
      const per = perPerson(total, shares.length);
      Object.assign(s, { total_amount: total, per_person: per, surplus: per * shares.length - total, booking_fee: a.p_fee });
      shares.forEach((x) => (x.amount = per));
      return sync('updated');
    }
    case 'record_match_goal': {
      const g = game();
      const old = t.match_goals.find((x) => x.id === a.p_id);
      if (old || t.match_goal_removals.some((x) => x.goal_id === a.p_id)) return old ?? null;
      const row = { id: a.p_id, game_id: g.id, group_label: a.p_group_label, scorer_member_id: a.p_scorer_member_id ?? null, scorer_guest_name: null, assist_member_id: a.p_assist_member_id ?? null, assist_guest_name: null, is_own_goal: false, minute: null, created_at: a.p_created_at ?? now };
      t.match_goals.push(row);
      const s = t.match_game_scores.find((x) => x.game_id === g.id && x.group_label === a.p_group_label);
      if (s) s.score++;
      else t.match_game_scores.push({ game_id: g.id, group_label: a.p_group_label, score: 1 });
      return row;
    }
    case 'remove_match_goal': {
      admin();
      t.match_goal_removals.push({ match_id: a.p_match_id, goal_id: a.p_id });
      const old = t.match_goals.find((x) => x.id === a.p_id);
      if (!old) return null;
      removeRows(t, 'match_goals', [old]);
      const s = t.match_game_scores.find((x) => x.game_id === old.game_id && x.group_label === old.group_label);
      if (s) s.score = Math.max(0, s.score - 1);
      return null;
    }
    case 'end_match_game': game().ended_at = a.p_ended_at ?? now; return null;
    case 'create_team': {
      const row = { id: uid(), name: a.p_name, sport: a.p_sport ?? 'futsal', invite_code: uid().replace(/-/g, '').slice(0, 12), home_place_name: null, home_address: null, home_latitude: null, home_longitude: null, created_by: USER, created_at: now };
      t.teams.push(row);
      t.team_members.push({ id: uid(), team_id: row.id, user_id: USER, role: 'admin', skill_tag: null, position: null, skill_level: null, joined_at: now });
      return row;
    }
    case 'join_team_by_invite': {
      const plain = (x: string) => x.replace(/[^a-zA-Z0-9]/g, '').toLowerCase(); // 예시 코드 SAMPLE-01 은 앱이 sample01 로 보낸다
      const to = t.teams.find((x) => plain(x.invite_code) === plain(a.p_invite_code));
      if (!to) return null;
      const old = meIn(t, to.id);
      if (old) return old;
      const row = { id: uid(), team_id: to.id, user_id: USER, role: 'member', skill_tag: null, position: null, skill_level: null, joined_at: now };
      t.team_members.push(row);
      return row;
    }
    case 'account_deletion_plan':
      return t.team_members.filter((x) => x.user_id === USER && x.role === 'admin').map((x) => {
        const rest = t.team_members.filter((y) => y.team_id === x.team_id && y.id !== x.id);
        const heirs = rest.filter((y) => y.role === 'admin').sort((p, q) => (p.joined_at > q.joined_at ? 1 : -1));
        const plan = { team_id: x.team_id, team_name: t.teams.find((y) => y.id === x.team_id)!.name };
        return heirs.length ? { ...plan, action: 'handover', heir_id: heirs[0].user_id, heir_name: t.profiles.find((y) => y.id === heirs[0].user_id)!.display_name, other_admins: heirs.length } : { ...plan, action: 'delete', other_members: rest.length };
      });
    case 'delete_my_account': return null; // 앱이 로그아웃한다. 다시 접속하면 예시 계정으로 들어온다
  }
  throw new Reject(404, `Could not find the function public.${name} in the schema cache`, 'PGRST202');
}

const PLACES = [
  ['잠실 풋살파크', '서울 송파구 올림픽로 25', 37.515, 127.073], ['성수 하이퍼풋살', '서울 성동구 성수이로 77', 37.544, 127.056], ['왕십리 풋살장', '서울 성동구 왕십리로 410', 37.565, 127.03],
  ['한강 풋살센터', '서울 영등포구 여의동로 330', 37.528, 126.933], ['강남 실내풋살장', '서울 강남구 테헤란로 100', 37.498, 127.03], ['분당 풋살파크', '경기 성남시 분당구 성남대로 55', 37.36, 127.106],
].map(([name, address, latitude, longitude], i) => ({ id: `place${i}`, name, category: '풋살장', address, latitude, longitude }));

function fn(name: string, body: Row, t: Tables): any {
  if (name === 'search-places') {
    const words = String(body.query ?? '').split(/\s+/).filter(Boolean);
    const hit = PLACES.filter((p) => words.some((w) => `${p.name} ${p.category} ${p.address}`.includes(w)));
    return { results: hit };
  }
  if (name === 'fetch-weather') {
    const h = (Date.parse(body.matchDateIso) - Date.now()) / H;
    const wet = body.latitude > 37.53; // 성수 쪽만 비
    if (h > 240 || h < -3) return { available: false };
    if (h > 84) return { available: true, range: 'mid', amWeather: '맑음', pmWeather: '구름많음', amPop: '10', pmPop: '20', minTemp: '-2', maxTemp: '5' };
    return { available: true, range: 'short', temperature: wet ? '6' : '4', precipitationChance: wet ? '80' : '10', precipitationType: wet ? '1' : '0', sky: wet ? '4' : '1', humidity: '45' };
  }
  if (name === 'notify-team') { // 실제로는 아무에게도 보내지 않는다 — 모두 받은 것처럼 답해 화면만 보여 준다
    const n = (body.userIds ?? t.team_members.filter((m) => m.team_id === body.teamId).map((m) => m.user_id)).filter((id: string) => id !== body.excludeUserId).length;
    return { sent: n, recipients: n, result: { data: Array.from({ length: n }, () => ({ status: 'ok' })) } };
  }
  if (name === 'notify-promotion') return { sent: 0 };
  if (name === 'kakao-login' || name === 'naver-login') return { token_hash: 'preview' };
  throw new Reject(404, `미리보기에 없는 기능: ${name}`);
}

// ── 로그인: 열면 예시 계정으로 들어간다(?start=1 은 로그인 전). 로그인·가입에는 아무 이메일·비밀번호나 통과하고, 받은 이메일·비밀번호는 읽고 버린다 ──
// 안내 문구를 볼 수 있는 이메일: wrong@… 는 맞지 않는 비밀번호, exists@… 는 이미 가입, unconfirmed@… 는 가입 확인 전
const user = { id: USER, aud: 'authenticated', role: 'authenticated', email: 'preview@example.invalid', app_metadata: {}, user_metadata: {}, created_at: iso(0) };
/** 재설정 링크·간편 로그인으로 돌아올 때 주소에 담는 가짜 토큰 (앱 라이브러리가 만료 시각을 읽는다) */
const part = (x: object) => btoa(JSON.stringify(x)).replace(/=+$/, '');
export const TOKENS = `access_token=${part({ alg: 'none' })}.${part({ sub: USER, exp: 4102444800 })}.preview&refresh_token=preview`;
const session = () => ({ access_token: 'preview', refresh_token: 'preview', token_type: 'bearer', expires_in: 31_536_000, expires_at: Math.floor(Date.now() / 1000) + 31_536_000, user });
if (!start) {
  localStorage.setItem('sb-preview-auth-token', JSON.stringify(session()));
  localStorage.setItem('futsalclub:onboarding_seen', 'true');
}
function auth(name: string, body: Row): Response {
  const kind = String(body.email ?? '').split('@')[0];
  const no = (error_code: string, msg: string) => json({ code: 400, error_code, msg }, 400);
  if (name === 'settings') return json({ external: { google: true } });
  if (name === 'token' && kind === 'wrong') return no('invalid_credentials', 'Invalid login credentials');
  if (name === 'token' && kind === 'unconfirmed') return no('email_not_confirmed', 'Email not confirmed');
  if (name === 'signup' && kind === 'exists') return no('user_already_exists', 'User already registered');
  if (name === 'signup' && start && body.data?.full_name) { // 이름만 화면에 쓰려고 메모리에 둔다
    const t = load();
    t.profiles.find((x) => x.id === USER)!.display_name = body.data.full_name;
    save(t);
  }
  if (name === 'token' || name === 'verify') return json(session());
  if (name === 'logout') return new Response(null, { status: 204 });
  return json(name === 'signup' || name === 'user' ? user : {});
}

// 간편 로그인은 실제 서비스로 가지 않는다: 창을 여는 대신 묻고, 로그인한 것처럼(또는 창을 닫은 것처럼) 앱에 돌려준다
const realOpen = window.open.bind(window);
window.open = ((url?: string | URL, ...rest: string[]) => {
  const to = new URL(String(url ?? ''), location.href);
  const who = { 'kauth.kakao.com': '카카오', 'nid.naver.com': '네이버', 'preview.invalid': 'Google' }[to.host];
  if (!who) return realOpen(url, ...rest);
  if (!window.confirm(`미리보기라서 실제 ${who}(으)로 연결하지 않아요.\n\n${who} 계정으로 로그인한 것으로 할까요?`)) return { closed: true, focus() {}, close() {} };
  const popup = { closed: false, focus() {}, close() { this.closed = true; } };
  const state = to.searchParams.get('state');
  setTimeout(() => window.postMessage({ url: `${location.origin}/auth-callback${state ? `?code=preview&state=${state}` : `#${TOKENS}`}`, expoSender: localStorage.getItem('ExpoWebBrowserRedirectHandle') }, location.origin), 700);
  return popup;
}) as typeof window.open;

const json = (data: any, status = 200) => new Response(JSON.stringify(data ?? null), { status, headers: { 'content-type': 'application/json' } });
const fail = params.get('fail');
const lost = () => new TypeError('Failed to fetch');
// 처음 넣은 골 하나만: 첫 전송은 끊기고(기기에 보관), 다시 올리면 계속 거절한다 → 지워야 결과를 확정할 수 있다. 방금 넣은 골을 바로 거절하면 앱이 되돌려 버려 '거절된 골'이 남지 않는다
const BAD = `kickday-preview-badgoal:${V}-g`;
let teamLost = false;
async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const text = await req.text();
  const body = text ? JSON.parse(text) : {};
  const [, area, , name, sub] = url.pathname.split('/');
  await new Promise((r) => setTimeout(r, 60));
  if (!navigator.onLine || new URLSearchParams(location.search).get('offline') === '1') throw lost();
  try {
    if (area === 'auth') return auth(name, body);
    if (area === 'functions') return json(fn(name, body, load()));
    const t = load();
    if (name === 'rpc') {
      if (fail === 'goal' && sub === 'record_match_goal') {
        const bad = localStorage.getItem(BAD);
        if (!bad) { localStorage.setItem(BAD, body.p_id); throw lost(); }
        if (bad === body.p_id) throw new Reject(400, '미리보기에서 일부러 거절한 골이에요', 'P0001');
      }
      const data = rpc(t, sub, body);
      save(t);
      if (fail === 'team' && sub === 'create_team' && !teamLost) { teamLost = true; throw lost(); }
      return json(data);
    }
    return rest(t, req.method, name, url.searchParams, body, req.headers);
  } catch (e) {
    if (e instanceof TypeError && e.message === 'Failed to fetch') throw e;
    if (e instanceof Reject) return json({ message: e.message, code: e.code, details: null, hint: null }, e.status);
    console.error('[preview]', e);
    return json({ message: String(e), code: 'PREVIEW' }, 400);
  }
}

const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  new URL(input instanceof Request ? input.url : String(input), location.href).origin === ORIGIN ? handle(new Request(input as any, init)) : realFetch(input as any, init)) as typeof fetch;

// 소리 파일은 브라우저가 쿠키 없이 요청할 수 있다 → 지금 주소(/<키>/) 아래로 받게 한다
const RealAudio = globalThis.Audio;
globalThis.Audio = function (src?: string) {
  const u = src && new URL(src, location.href);
  return new RealAudio(u && u.origin === location.origin ? location.pathname.replace(/\/$/, '') + u.pathname : src);
} as unknown as typeof Audio;

// 실시간 연결은 열지 않는다 (혼자 쓰는 미리보기라 다른 사람의 변경이 없다)
class NoSocket extends EventTarget {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  readyState = 0; bufferedAmount = 0; binaryType = 'blob';
  constructor(public url: string) { super(); }
  send() {}
  close() { this.readyState = 3; }
}
globalThis.WebSocket = NoSocket as unknown as typeof WebSocket;
