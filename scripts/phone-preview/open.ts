// &open=1 에서만 쓰는 예시 서버 — 공개 경기(73~79·81·88)와 가입 신청(84)이 열린 뒤의 모습.
// 실제 서버에는 아직 이 표와 함수가 없다. 앱의 서비스 두 곳(openMatchService·recruitService)의 자리만 바꿔 끼우고 화면은 앱 코드 그대로다.
// 규칙은 서버 설계를 따른다: docs/server-approval/05-recruitment.sql · 08-public-matches.sql (횟수 제한·금지어·알림은 없다)
import { openMatches, type OpenMatch, type Person } from '../../src/features/discover/openMatchService';
import { recruiting } from '../../src/features/recruit/recruitService';
import { H, iso, isAdmin, load, save, uid } from './fakeServer';

type Row = Record<string, any>;
const ME = '김범준';
const refuse = (message: string): never => { throw new Error(message); };

function seedOpen(): Record<string, Row[]> {
  const k = new Date(Date.now() + 9 * H);
  const at = (day: number, hour: number) => iso(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + day, hour - 9));
  const people: Row[] = [];
  const NAMES = ['김도현', '박서진', '최유찬', '정민재', '오지훈', '서하람', '문태오', '배은우'];
  const POS = ['FW', 'MF', null, 'DF', 'GK', 'MF', 'FW', 'DF'];
  const put = (matchId: string, state: string, from: number, n: number) => { for (let i = from; i < from + n; i++) people.push({ id: `${matchId}-p${i}`, matchId, name: NAMES[i], position: POS[i], state, me: false }); };
  const mine = (matchId: string, state: string) => people.push({ id: `${matchId}-me`, matchId, name: ME, position: 'FW', state, me: true });
  const game = (id: string, start: string, title: string, place: string, region: string, size: number, fee: number, more: Row = {}): Row =>
    ({ id, start, title, place, region, size, fee, meetBefore: 10, note: '풋살화 · 물 · 흰색 상의', approval: false, status: 'open', hostName: '왕십리 유나이티드', hostSeats: 5, ours: false, liked: false, blocked: false, ...more });
  put('o1', 'joined', 0, 4);
  put('o2', 'joined', 1, 2); mine('o2', 'joined');
  put('o3', 'joined', 2, 2);
  put('o4', 'joined', 0, 5); put('o4', 'waiting', 5, 1);
  put('o5', 'joined', 3, 3); mine('o5', 'requested');
  put('o6', 'joined', 1, 1);
  put('o7', 'joined', 4, 1);
  put('o8', 'joined', 0, 4); mine('o8', 'joined');
  put('o9', 'joined', 0, 2); put('o9', 'requested', 4, 3); // 남은 자리 2, 신청 3 → 세 번째 승인은 대기가 된다
  return {
    open_matches: [
      game('o1', at(1, 20), '퇴근 뒤 저녁 풋살', '잠실 풋살파크 A구장', '서울', 5, 10000),
      game('o2', at(2, 19), '주말 저녁 풋살', '천호 풋살존 B구장', '서울', 5, 12000, { liked: true, hostName: '천호 FC' }),
      game('o3', at(3, 21), '야간 6대6 매치', '하남 스타풋살', '경기', 6, 11000, { liked: true, approval: true, hostName: '하남 위너스' }),
      game('o4', at(4, 20), '무료 친선전', '길동 풋살센터', '서울', 5, 0),
      game('o5', at(5, 20), '성수 풋살', '성수 하이파이브', '서울', 5, 10000, { approval: true }),
      game('o6', at(6, 20), '뚝섬 풋살', '뚝섬 풋살장', '서울', 5, 10000, { status: 'closed' }),
      game('o7', at(2, 10), '아침 풋살', '판교 풋살장', '경기', 5, 10000, { status: 'cancelled', liked: true }),
      game('o8', at(-4, 20), '지난 친선전', '천호 풋살존 B구장', '서울', 5, 12000, { hostName: '천호 FC' }),
      game('o9', at(3, 19), '킥데이 공개 경기', '잠실 풋살파크 B구장', '서울', 5, 10000, { ours: true, approval: true, hostName: '킥데이 FC', hostSeats: 6 }),
    ],
    open_people: people,
    open_messages: [['host', '천호 FC', '경기 10분 전까지 모여 주세요!', 40], ['o2-p1', '박서진', '흰색 상의 챙겨 갈게요.', 25], ['o2-p2', '최유찬', '주차 자리 있나요?', 10]]
      .map(([from, name, body, ago], i) => ({ id: `t${i}`, matchId: 'o2', from, name, body, at: iso(Date.now() - Number(ago) * 60_000), mine: false })),
    join_requests: [['윤도현', '토요일 저녁 가능해요', 'MF'], ['이준호', '풋살 3년 했어요', 'DF'], ['차은성', null, null]].map(([name, note, position], i) => ({ id: `j${i}`, team_id: 't1', name, note, position })),
    recruitments: [],
    reports: [],
  };
}

/** 실제 서버처럼 조금 기다리고, 끊겼으면 못 닿고, 끝나면 저장한다 */
async function run<T>(job: (t: Record<string, Row[]>) => T): Promise<T> {
  await new Promise((r) => setTimeout(r, 250));
  if (!navigator.onLine || new URLSearchParams(location.search).get('offline') === '1') throw new TypeError('Failed to fetch');
  const t = load();
  if (!t.open_matches) Object.assign(t, seedOpen());
  const out = job(t);
  save(t);
  return out;
}
type T = Record<string, Row[]>;
const rows = (t: T, m: string, state?: string) => t.open_people.filter((p) => p.matchId === m && (!state || p.state === state));
const get = (t: T, id: string) => t.open_matches.find((m) => m.id === id) ?? refuse('경기를 찾을 수 없어요.');
const count = (t: T, m: Row) => m.hostSeats + rows(t, m.id, 'joined').length;
const mineOf = (t: T, m: Row) => rows(t, m.id).find((p) => p.me && ['joined', 'waiting', 'requested'].includes(p.state));
const host = (t: T, m: Row) => m.ours && isAdmin(t, m.team_id ?? 't1');
const inChat = (t: T, m: Row) => host(t, m) || mineOf(t, m)?.state === 'joined';
const own = (t: T, id: string) => { const m = get(t, id); if (!host(t, m)) refuse('팀장만 처리할 수 있어요.'); return m; };

export function openServer() {
  Object.assign(openMatches, {
    ready: true,
    watch: () => () => {}, // 혼자 쓰는 미리보기라 다른 사람의 변경이 없다
    list: () => run((t) => t.open_matches
      .filter((m) => (Date.parse(m.start) > Date.now() && m.status !== 'cancelled' && !m.blocked) || mineOf(t, m) || m.liked || host(t, m))
      .map(({ ours, blocked, team_id, ...m }) => {
        const me = mineOf(t, m);
        return { ...m, count: count(t, m), capacity: m.size * 2, mine: host(t, { ...m, ours, team_id }) ? 'host' : me?.state ?? 'none', waitPosition: me?.state === 'waiting' ? rows(t, m.id, 'waiting').indexOf(me) + 1 : 0 } as OpenMatch;
      })),
    people: (id) => run((t) => {
      const m = get(t, id);
      return rows(t, id).filter((p) => p.state === 'joined' || (host(t, m) && ['waiting', 'requested'].includes(p.state)))
        .map(({ matchId, blocked, ...p }) => ({ ...p, name: inChat(t, m) || p.me ? p.name : `${p.name[0]}○○` }) as Person);
    }),
    join: (id, position) => run((t) => {
      const m = get(t, id);
      if (m.blocked) return 'closed';
      if (m.status === 'cancelled') return 'cancelled';
      if (m.ours) refuse('우리 팀이 연 경기예요. 팀장에게 알려 주세요.');
      if (mineOf(t, m)) return 'already';
      if (m.status !== 'open' || Date.parse(m.start) <= Date.now()) return 'closed';
      const state = m.approval ? 'requested' : count(t, m) < m.size * 2 ? 'joined' : 'waiting';
      t.open_people = t.open_people.filter((p) => !(p.matchId === id && p.me)); // 취소했다 다시 오면 맨 뒤
      t.open_people.push({ id: `${id}-me`, matchId: id, name: ME, position, state, me: true });
      return state;
    }),
    leave: (id) => run((t) => {
      const m = get(t, id);
      t.open_people = t.open_people.filter((p) => !(p.matchId === id && p.me));
      for (const p of rows(t, id, 'waiting')) if (m.status !== 'cancelled' && count(t, m) < m.size * 2) p.state = 'joined';
    }),
    like: (id, on) => run((t) => { get(t, id).liked = on; }),
    publish: (teamId, d) => run((t) => {
      if (!isAdmin(t, teamId)) refuse('팀장만 등록할 수 있어요.');
      const id = uid();
      t.open_matches.push({ ...d, id, note: d.note || null, status: 'open', hostName: t.teams.find((x) => x.id === teamId)!.name, ours: true, team_id: teamId, liked: false, blocked: false });
      return id;
    }),
    setStatus: (id, status) => run((t) => { own(t, id).status = status; }),
    decide: (id, person, accept) => run((t) => {
      const m = own(t, id);
      const p = rows(t, id, 'requested').find((x) => x.id === person);
      if (!p || m.status === 'cancelled') return 'gone';
      p.state = !accept ? 'declined' : count(t, m) < m.size * 2 ? 'joined' : 'waiting';
      return p.state === 'waiting' ? 'waiting' : 'done';
    }),
    messages: (id) => run((t) => (inChat(t, get(t, id)) ? t.open_messages.filter((x) => x.matchId === id && !rows(t, id).some((p) => p.id === x.from && p.blocked) && !(x.from === 'host' && get(t, id).blocked)).map(({ matchId, ...x }) => x as any) : [])),
    send: (id, body) => run((t) => {
      const m = get(t, id);
      if (!inChat(t, m)) refuse('참석이 확정된 사람만 쓸 수 있어요.');
      t.open_messages.push({ id: uid(), matchId: id, from: host(t, m) ? 'host' : `${id}-me`, name: host(t, m) ? m.hostName : ME, body, at: iso(Date.now()), mine: true });
    }),
    report: (target, reason) => run((t) => { t.reports.push({ ...target, reason }); }), // 이 브라우저에만 남는다
    block: (id, person) => run((t) => { if (person === 'host') get(t, id).blocked = true; else (rows(t, id).find((p) => p.id === person) ?? refuse('차단할 사람을 찾을 수 없어요.')).blocked = true; }),
  } satisfies typeof openMatches);

  Object.assign(recruiting, {
    ready: true,
    post: (teamId) => run((t) => { const { team_id, ...post } = t.recruitments.find((r) => r.team_id === teamId) ?? {}; return team_id ? (post as any) : null; }),
    publish: (teamId, post) => run((t) => { t.recruitments = [...t.recruitments.filter((r) => r.team_id !== teamId), { ...post, team_id: teamId }]; }),
    requests: (teamId) => run((t) => t.join_requests.filter((r) => r.team_id === teamId).map(({ team_id, ...r }) => r as any)),
    decide: (id, accept) => run((t) => {
      const r = t.join_requests.find((x) => x.id === id);
      if (!r) return 'gone';
      if (!isAdmin(t, r.team_id)) refuse('팀장만 처리할 수 있어요.');
      t.join_requests = t.join_requests.filter((x) => x !== r);
      if (accept) {
        const user = `u-${id}`;
        t.profiles.push({ id: user, kakao_id: null, display_name: r.name, avatar_url: null, push_token: null, created_at: iso(Date.now()) });
        t.team_members.push({ id: `m-${id}`, team_id: r.team_id, user_id: user, role: 'member', skill_tag: null, position: r.position, skill_level: null, joined_at: iso(Date.now()) });
      }
      return 'done';
    }),
  } satisfies typeof recruiting);
}
