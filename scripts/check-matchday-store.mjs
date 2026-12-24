// 매치데이 기록 스토어 점검: node scripts/check-matchday-store.mjs   (Node 22.15+/24, 타입 스트리핑)
// 실제 matchdayStore·teamStore 를 불러오고 supabase 만 가짜로 바꾼다 (네트워크·DB 미접속).
// (a) 기록 테이블이 없는 서버(마이그레이션 전) → available=false, 득점·체크인·MVP·쿼터가 기기 안에서 그대로 동작
// (b) 테이블 있는 서버 → 득점 저장 시 서버 id 로 교체, 다른 오류는 되돌리고 error
// (c) 팀 전환 → 이전 팀 기록 비움, 늦게 온 이전 팀 응답 무시
// (d) 기기 기록 보관: 재시작·경기 변경·팀 변경 뒤 팀·경기 키로 복원, 테이블 생긴 뒤 올리기(실패 시 유지 → 다시 시도)
// (e) 지난 경기 보관 기록: 다른 경기를 보고 있어도 flushStoredRecords()(앱 시작·매치데이 진입)로 올리고 삭제, 겹쳐 불러도 한 번만
// (f) 계정 전환: 보관 기록은 만든 사용자에게만 — 다른 계정에서 업로드·삭제·표시 없음, 원래 계정으로 돌아오면 업로드, 업로드 도중 전환, 주인 없는 예전 키는 그대로
// (g) 경합: flush·load·retry·바로 저장이 겹쳐도 같은 경기 쓰기는 한 번에 하나, 최신 값이 남음, 멈춘 요청이 다음 업로드를 막지 않음
// (i) 조회 역순: 먼저 보낸 조회가 늦게 끝나도 더 새 조회 결과를 덮지 않음
// (k) 항목별 보관: 올라간 항목은 바로 빠지고, 거절된 항목만 자동 재전송 없이 남아 다른 업로드·조회를 막지 않음
// (l) 줄 서 있던 쓰기: 계정·경기가 바뀌어도 원래 계정 보관본에 남음
// (m) 기기 저장이 끝나야 보관된 것으로 알림, 실패하면 오류 (n) 기기 읽기·삭제 실패 뒤에도 새 값이 이김 (o) 거절된 쿼터 종료 (p) 연속 MVP
// (j) 통신 실패: 내 변경만 기기에 보관 → 다시 올리기. 서버가 거절한 것은 되돌리고 오류
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { create } from 'zustand';

// 시계는 부를 때마다 최소 1ms 씩 간다 — 연달아 저장한 쿼터 종료 시각(ended_at)으로 어느 쪽이 최신인지 가릴 수 있게
const RealDate = Date;
let tick = 0;
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [(tick = Math.max(tick + 1, RealDate.now()))])); }
};

let respond = () => ({ data: [], error: null });
const calls = [];
// 로그인 세션 가짜: 앱 스토어(authStore)와 supabase 클라이언트가 같은 세션을 본다
const sessionOf = (id) => (id ? { user: { id }, access_token: `tok-${id}` } : null);
const auth = create(() => ({ session: sessionOf('uA') }));
globalThis.__fakeAuthStore = auth;
// 서버 함수 호출을 표 쓰기로 옮겨 기록한다 — 골·쿼터도 아래 가짜 서버에서 다른 표와 똑같이 다룬다
// (함수가 실제 DB 에서 하는 일은 check-matchday-sql.mjs 가 확인)
const RPC = {
  record_match_goal: (a) => ({
    table: 'match_goals', op: 'upsert',
    row: { id: a.p_id, match_id: a.p_match_id, quarter: a.p_game_no, group_label: a.p_group_label, scorer_member_id: a.p_scorer_member_id, assist_member_id: a.p_assist_member_id, created_at: a.p_created_at },
  }),
  remove_match_goal: (a) => ({ table: 'match_goals', op: 'delete', eq: { id: a.p_id } }),
  end_match_game: (a) => ({ table: 'match_games', op: 'upsert', row: { match_id: a.p_match_id, quarter: a.p_game_no, ended_at: a.p_ended_at } }),
};
/** match_games 조회 결과(판 → 점수·골). 점수는 서버처럼 골 수로 만든다 */
const gamesOf = (goals, ended = []) =>
  [...new Set([...goals, ...ended].map((r) => r.quarter))].sort((a, b) => a - b).map((no) => {
    const mine = goals.filter((g) => g.quarter === no);
    return {
      game_no: no,
      ended_at: ended.find((e) => e.quarter === no)?.ended_at ?? null,
      match_goals: mine,
      match_game_scores: [...new Set(mine.map((g) => g.group_label))].map((group_label) => ({ group_label, score: mine.filter((g) => g.group_label === group_label).length })),
    };
  });
globalThis.__fakeSupabase = {
  rpc: (name, args) => globalThis.__fakeSupabase.from(null, RPC[name](args)),
  auth: { getSession: async () => ({ data: { session: auth.getState().session }, error: null }) },
  from: (table, call) => {
    const q = call ?? { table, op: 'select' };
    const b = {
      select: () => b, eq: (k, v) => (((q.eq ??= {})[k] = v), b), order: () => b, single: () => b,
      setHeader: (k, v) => ((q.token = k === 'Authorization' ? v.replace('Bearer ', '') : q.token), b),
      abortSignal: (sig) => ((q.signal = sig), b),
      upsert: (row) => ((q.op = 'upsert'), (q.row = row), b),
      delete: () => ((q.op = 'delete'), b),
      then: (ok, fail) => {
        calls.push(q);
        q.as = (q.token ?? auth.getState().session?.access_token)?.replace('tok-', ''); // 실제로 어느 계정 권한으로 나갔나
        const r = respond(q);
        return (r instanceof Promise ? r : Promise.resolve(r)).then(ok, fail);
      },
    };
    return b;
  },
};
const storage = new Map();
globalThis.__fakeStorage = {
  getItem: async (k) => storage.get(k) ?? null,
  setItem: async (k, v) => void storage.set(k, v),
  removeItem: async (k) => void storage.delete(k),
  getAllKeys: async () => [...storage.keys()],
};
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '@react-native-async-storage/async-storage') return { url: 'data:text/javascript,export default globalThis.__fakeStorage;', shortCircuit: true };
    if (/\/lib\/supabase$/.test(spec)) return { url: 'data:text/javascript,export const supabase = globalThis.__fakeSupabase;', shortCircuit: true };
    if (/\/notifications\/services\/pushService$/.test(spec)) return { url: 'data:text/javascript,export const notifyTeam = async () => ({ total: 1, pushed: 1 }); export const notifyTeamOrTell = () => {}; export const notifyPromotion = async () => {};', shortCircuit: true };
    if (/\/auth\/stores\/authStore$/.test(spec)) return { url: 'data:text/javascript,export const useAuthStore = globalThis.__fakeAuthStore;', shortCircuit: true };
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) {
      try { return next(spec + '.ts', ctx); } catch { return next(spec + '.tsx', ctx); }
    }
    return next(spec, ctx);
  },
});

const { useMatchdayStore, flushStoredRecords } = await import('../src/features/matchday/stores/matchdayStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const md = () => useMatchdayStore.getState();
const membership = (id) => ({ team: { id, name: id }, membershipId: `m-${id}`, role: 'admin' });
const flush = () => new Promise((r) => setImmediate(r));

// ── (a) 테이블 없음 ──
const missing = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.match_goals' in the schema cache" } };
respond = () => missing;
useTeamStore.setState({ activeTeam: membership('A') });
await md().load('g1');
assert.equal(md().available, false);
assert.equal(md().error, null, '테이블 없음은 오류로 띄우지 않는다');
await md().addGoal({ side: 'A', scorerId: 'kim', assistId: 'lee', quarter: 1 });
await md().addGoal({ side: 'B', scorerId: null, assistId: null, quarter: 1 });
assert.equal(md().goals.length, 2);
const writes = calls.filter((c) => c.op !== 'select').length;
assert.equal(writes, 0, '없는 걸 안 뒤로는 쓰기 요청을 보내지 않는다');
await md().removeGoal(md().goals[1].id);
assert.deepEqual(md().goals.map((g) => g.scorer_id), ['kim']);
await md().toggleCheckin('m-A');
assert.equal(md().checkins.length, 1);
await md().toggleCheckin('m-A');
assert.equal(md().checkins.length, 0);
await md().endQuarter(1);
assert.equal(md().quarters[0].quarter, 1);
await md().voteMvp('kim');
await md().voteMvp('lee'); // 바꾸기 — 한 표만
assert.deepEqual(md().mvpVotes.map((v) => v.candidate_id), ['lee']);
await md().voteMvp('m-A'); // 자기 자신은 무시
assert.deepEqual(md().mvpVotes.map((v) => v.candidate_id), ['lee']);

// ── (b) 테이블 있음 ──
respond = (q) => (q.table === 'match_goals' && q.op === 'upsert' ? { data: { ...q.row, id: 'srv-1', created_at: 'x' }, error: null } : { data: [], error: null });
await md().load('g2');
assert.equal(md().available, true);
assert.deepEqual(md().goals, [], '경기가 바뀌면 이전 경기 기록을 비운다');
await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 });
assert.equal(md().goals[0].id, 'srv-1', '저장 뒤 서버 id 로 교체');
respond = (q) => (q.op === 'delete' ? { data: null, error: { code: '42501', message: '권한 없음' } } : { data: [], error: null });
await md().removeGoal('srv-1');
assert.equal(md().goals.length, 1, '실패하면 되돌린다');
assert.equal(md().error, '권한 없음');

// ── (c) 팀 전환 ──
const releases = [];
respond = () => new Promise((r) => releases.push(() => r({ data: gamesOf([{ id: 'old', group_label: 'A', quarter: 1, created_at: 'x' }]), error: null })));
const late = md().load('g2');
await flush();
useTeamStore.setState({ activeTeam: membership('B') });
assert.equal(md().teamId, 'B');
assert.deepEqual(md().goals, []);
assert.equal(md().matchId, null);
releases.forEach((r) => r());
await late;
// 팀 전환 때 시작된 보관 기록 올리기(A:g1)도 풀어 준다
respond = () => missing;
for (let i = 0; i < 5; i++) { await flush(); releases.splice(0).forEach((r) => r()); }
assert.deepEqual(md().goals, [], '늦게 온 A팀 응답이 B팀 화면에 쓰이면 안 됨');

// ── (d) 기기 보관 → 복원 → 올리기 ──
const KEY = 'matchday:local:uA:A:g3';
const count = () => [md().goals.length, md().checkins.length, md().mvpVotes.length];
respond = () => missing;
useTeamStore.setState({ activeTeam: membership('A') });
await md().load('g3');
await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 1 });
await md().toggleCheckin('m-A');
await md().voteMvp('kim');
await flush();
assert.ok(storage.has(KEY), '팀·경기 키로 보관');
// 앱 재시작 흉내: 메모리 기록이 사라진 상태에서 다시 load
useMatchdayStore.setState({ matchId: null, goals: [], quarters: [], mvpVotes: [], checkins: [], available: null });
await md().load('g3');
assert.deepEqual(count(), [1, 1, 1], '재시작 뒤 복원');
await md().load('g4');
assert.deepEqual(count(), [0, 0, 0], '다른 경기에는 안 섞임');
await md().load('g3');
assert.deepEqual(count(), [1, 1, 1], '경기 변경 뒤 돌아오면 복원');
useTeamStore.setState({ activeTeam: membership('B') });
assert.deepEqual(count(), [0, 0, 0], '팀 변경 → 화면에서 비움');
useTeamStore.setState({ activeTeam: membership('A') });
await md().load('g3');
assert.deepEqual(count(), [1, 1, 1], '팀 변경 뒤 돌아오면 복원');
const goalId = md().goals[0].id;
assert.match(goalId, /^[0-9a-f-]{36}$/, '골 id 는 uuid — 다시 올려도 중복 안 됨');

// 테이블은 생겼지만 올리다 실패 → 지우지 않고 기기 기록 유지 + 안내
const uploaded = [];
respond = (q) => {
  const up = (table) => uploaded.filter((u) => u.table === table).map((u) => u.row);
  if (q.op === 'select') return { data: q.table === 'match_games' ? gamesOf(up('match_goals')) : up(q.table), error: null };
  if (q.table === 'match_checkins') return { data: null, error: { code: '503', message: '일시 오류' } };
  uploaded.push(q);
  return { data: null, error: null };
};
await md().retry();
assert.equal(md().available, true, '거절된 1건이 서버 조회를 막지 않는다');
assert.match(md().error, /올리지 못했어요.*일시 오류/);
assert.deepEqual(count(), [1, 1, 1], '실패해도 기록 유지');
assert.ok(storage.has(KEY), '실패해도 보관 기록 유지');

// 다시 시도 → 성공하면 서버에 올리고 보관 기록 삭제
const prevRespond = respond;
respond = (q) => (q.table === 'match_checkins' && q.op !== 'select' ? (uploaded.push(q), { data: null, error: null }) : prevRespond(q));
await md().retry();
assert.equal(md().available, true);
assert.equal(md().error, null);
assert.ok(!storage.has(KEY), '올린 뒤 보관 기록 삭제');
assert.deepEqual(md().goals.map((g) => g.id), [goalId], '서버에서 다시 읽은 기록');
const goalUploads = uploaded.filter((u) => u.table === 'match_goals');
assert.deepEqual(goalUploads.map((u) => [u.op, u.row.id]), [['upsert', goalId]], '이미 올라간 골은 재시도 때 다시 보내지 않는다');
assert.ok(uploaded.some((u) => u.table === 'match_mvp_votes' && u.row.candidate_id === 'kim'));
assert.ok(uploaded.some((u) => u.table === 'match_checkins' && u.row.team_member_id === 'm-A'));

// ── (e) 지난 경기 보관 기록 — 그 경기를 다시 열지 않아도 올라간다 ──
respond = () => missing;
await md().load('old');
await md().addGoal({ side: 'A', scorerId: 'park', assistId: null, quarter: 1 });
await flush();
await md().load('now'); // 다른 경기(오늘 경기)가 먼저 뜸 — 'old' 는 다시 안 연다
await md().addGoal({ side: 'B', scorerId: 'choi', assistId: null, quarter: 1 });
await flush();
assert.ok(storage.has('matchday:local:uA:A:old') && storage.has('matchday:local:uA:A:now'));
await flushStoredRecords(); // 테이블 아직 없음 → 그대로 유지
assert.ok(storage.has('matchday:local:uA:A:old'), '테이블 없으면 유지');
storage.set('matchday:local:uA:B:x', 'not json'); // 깨진 기록은 건너뛰고 남긴다
const up2 = [];
respond = (q) => (q.op === 'select' ? { data: [], error: null } : (up2.push(q), { data: null, error: null }));
await Promise.all([flushStoredRecords(), flushStoredRecords()]); // 진입·팀 확정이 겹쳐도 한 번만
assert.ok(!storage.has('matchday:local:uA:A:old'), '지난 경기 보관 기록 업로드 뒤 삭제');
assert.ok(storage.has('matchday:local:uA:A:now'), '화면에 뜬 경기는 load/retry 가 맡는다 (편집 중 삭제 금지)');
assert.ok(storage.has('matchday:local:uA:B:x'));
const oldGoals = up2.filter((u) => u.table === 'match_goals' && u.row?.match_id === 'old');
assert.deepEqual(oldGoals.map((u) => [u.op, u.row.scorer_member_id]), [['upsert', 'park']], '한 번만, upsert 로');
await md().retry();
assert.ok(!storage.has('matchday:local:uA:A:now'), '화면 경기는 다시 시도로 올림');

// ── (f)(g) 는 시나리오마다 따로 돌려 실패를 모두 보여 준다 ──
const settle = async (n = 30) => { for (let i = 0; i < n; i++) await flush(); };
const gate = () => { let open; const p = new Promise((r) => (open = r)); return { p, open }; };
const login = (user, team = 'A') => {
  useTeamStore.setState({ activeTeam: null });
  auth.setState({ session: sessionOf(user) });
  if (user) useTeamStore.setState({ activeTeam: { ...membership(team), membershipId: `m-${user}` } });
};
const ownKey = (user, match) => [...storage.keys()].find((k) => k.startsWith('matchday:local:') && k.includes(user) && k.endsWith(`:${match}`));
const anyKey = (match) => [...storage.keys()].find((k) => k.endsWith(`:${match}`));
/** 실제처럼 응답이 도착할 때 행이 반영되는 가짜 서버. hold(q) 가 Promise 를 주면 그동안 붙잡는다 */
const server = () => {
  const rows = { match_goals: new Map(), match_games: new Map(), match_checkins: new Map(), match_mvp_votes: new Map() };
  const idOf = { match_goals: (r) => r.id, match_games: (r) => `${r.match_id}:${r.quarter}`, match_checkins: (r) => `${r.match_id}:${r.team_member_id}`, match_mvp_votes: (r) => `${r.match_id}:${r.voter_id}` };
  const srv = { rows, writes: [], hold: () => null, busy: 0, maxBusy: 0 };
  respond = async (q) => {
    if (q.op === 'select') {
      await srv.hold(q);
      const of = (t) => [...(rows[t]?.values() ?? [])].filter((r) => r.match_id === q.eq?.match_id);
      return { data: q.table === 'match_games' ? gamesOf(of('match_goals'), of('match_games')) : of(q.table), error: null };
    }
    srv.writes.push(q);
    srv.maxBusy = Math.max(srv.maxBusy, ++srv.busy);
    await flush();
    await srv.hold(q);
    srv.busy--;
    if (q.op === 'delete') rows[q.table].delete(q.table === 'match_goals' ? q.eq.id : idOf[q.table](q.eq));
    else rows[q.table].set(idOf[q.table](q.row), { created_at: 'x', ...q.row });
    return { data: q.row ?? null, error: null };
  };
  return srv;
};
/** user 로 로그인해 match 기록(득점·쿼터·MVP)을 기기에 보관해 둔다 (테이블 없는 서버) */
const keepLocal = async (user, match) => {
  respond = () => missing;
  login(user);
  await settle();
  await md().load(match);
  await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 1 });
  await md().endQuarter(1);
  await md().voteMvp('kim');
  await settle();
  assert.ok(anyKey(match), '보관됨');
};
const failures = [];
const scenario = async (name, run) => {
  storage.clear();
  try { await run(); console.log(`  OK   ${name}`); } catch (err) { failures.push(name); console.log(`  FAIL ${name}\n       ${err.message.split('\n')[0]}`); }
  // 거절된 채 남은 기록이 다음 시나리오의 건수에 섞이지 않게 모두 받아 주는 서버로 비운다
  server();
  login('uA');
  await md().load('cleanup');
  await md().retry();
  await settle(60);
  respond = () => missing; // 남은 비동기 작업이 다음 시나리오에 섞이지 않게
  await settle(60);
};

await scenario('(f1) A 보관 → B 로그인: 업로드·삭제·표시 없음 → A 재로그인: 업로드', async () => {
  await keepLocal('uA', 'f1');
  const key = anyKey('f1');
  const raw = storage.get(key);
  login(null);
  const srv = server();
  login('uB');
  await flushStoredRecords();
  await settle();
  assert.equal(srv.writes.length, 0, 'B 계정에서 A 기록을 올리면 안 됨');
  await md().load('f1');
  assert.deepEqual([md().goals.length, md().quarters.length, md().mvpVotes.length], [0, 0, 0], 'B 화면에 A 기록이 섞이면 안 됨');
  assert.equal(srv.writes.length, 0, 'B 가 같은 경기를 열어도 올리지 않는다');
  assert.equal(storage.get(key), raw, 'A 보관 기록은 그대로');
  login(null);
  await settle();
  login('uA');
  await settle();
  assert.deepEqual([srv.rows.match_goals.size, srv.rows.match_games.size, srv.rows.match_mvp_votes.size], [1, 1, 1], 'A 재로그인 → 업로드');
  assert.ok(srv.writes.every((q) => q.as === 'uA'));
  assert.ok(!storage.has(key), '올린 뒤 삭제');
});

await scenario('(f2) 테이블 없는 서버에서 B 가 같은 경기를 열어도 A 기록·MVP 표가 안 보이고 서로 안 덮는다', async () => {
  await keepLocal('uA', 'f2');
  login('uB');
  await settle();
  await md().load('f2');
  assert.deepEqual([md().goals.length, md().mvpVotes.length], [0, 0]);
  await md().voteMvp('lee');
  await settle();
  login('uA');
  await md().load('f2');
  assert.deepEqual(md().mvpVotes.map((v) => [v.voter_id, v.candidate_id]), [['m-uA', 'kim']], 'A 표만');
  assert.equal(md().goals.length, 1);
});

for (const via of ['flush', 'load']) {
  await scenario(`(f3) ${via} 업로드 도중 계정 전환 → 새 계정 권한으로 이어 올리지 않고 보관 유지, A 재로그인 뒤 마저 업로드`, async () => {
    await keepLocal('uA', 'f3');
    if (via === 'flush') await md().load('other');
    const srv = server();
    const g = gate();
    srv.hold = (q) => (q.op !== 'select' && q.table === 'match_goals' ? g.p : null);
    const job = via === 'flush' ? flushStoredRecords() : md().load('f3');
    await settle();
    assert.equal(srv.writes.length, 1, '첫 골을 올리는 중');
    login(null);
    login('uB');
    g.open();
    await job;
    await settle();
    assert.deepEqual(srv.writes.filter((q) => q.as !== 'uA').map((q) => q.table), [], 'B 권한 쓰기 0건');
    assert.ok(anyKey('f3'), '보관 기록 유지');
    assert.equal(md().goals.length, 0);
    login(null);
    login('uA');
    await settle();
    assert.deepEqual([srv.rows.match_goals.size, srv.rows.match_games.size, srv.rows.match_mvp_votes.size], [1, 1, 1]);
    assert.ok(!anyKey('f3'));
  });
}

await scenario('(f4) 세션이 확인 직후 바뀌어도 요청은 만든 사용자의 토큰으로 나간다', async () => {
  await keepLocal('uA', 'f4');
  await md().load('other');
  const srv = server();
  await flushStoredRecords();
  assert.ok(srv.writes.length >= 3 && srv.writes.every((q) => q.token === 'tok-uA'), '모든 쓰기에 만든 사용자 토큰 고정');
});

await scenario('(f5) 사용자 정보가 없는 예전 키는 올리지도 지우지도 않는다', async () => {
  login('uA');
  const legacy = JSON.stringify({ goals: [{ id: 'g', match_id: 'f5', team_id: 'A', quarter: 1, side: 'A' }], quarters: [], mvpVotes: [], checkins: [] });
  storage.set('matchday:local:A:f5', legacy);
  const srv = server();
  await flushStoredRecords();
  await md().load('f5');
  assert.equal(srv.writes.length, 0);
  assert.equal(storage.get('matchday:local:A:f5'), legacy);
});

await scenario('(f6) A 업로드가 멈춰 있어도 B 기록은 바로 올라간다', async () => {
  await keepLocal('uB', 'f6b');
  await keepLocal('uA', 'f6a');
  await md().load('other');
  const srv = server();
  const g = gate();
  srv.hold = (q) => (q.op !== 'select' && q.row?.match_id === 'f6a' ? g.p : null);
  void flushStoredRecords();
  await settle();
  login('uB');
  await settle();
  const mine = srv.writes.filter((q) => q.row?.match_id === 'f6b');
  g.open();
  await settle();
  assert.ok(mine.length === 3 && mine.every((q) => q.as === 'uB'), 'B 기록 업로드');
  assert.ok(ownKey('uA', 'f6a'), 'A 기록은 남음');
});

await scenario('(g1) flush 가 올리는 중 그 경기를 열고 쿼터·MVP·체크인·골을 바꿔도 한 번에 하나, 최신 값이 남는다', async () => {
  await keepLocal('uA', 'g1');
  await md().toggleCheckin('m-uA');
  await settle();
  await md().load('other');
  const goalId = JSON.parse(storage.get(anyKey('g1'))).goals[0].id;
  const srv = server();
  const g = gate();
  let held = false;
  srv.hold = (q) => (!held && q.table === 'match_mvp_votes' && q.op !== 'select' ? ((held = true), g.p) : null); // 옛 표를 올리는 중에 붙잡음
  const f = flushStoredRecords();
  await settle();
  assert.ok(held);
  const l = md().load('g1');
  await settle();
  assert.equal(srv.maxBusy, 1, 'load 가 같은 기록을 동시에 올리면 안 됨');
  assert.equal(md().goals.length, 1, '올리는 동안에도 보관 기록이 보인다');
  const oldEnd = md().quarters[0].ended_at;
  const edits = [md().endQuarter(1), md().voteMvp('lee'), md().removeGoal(goalId), md().toggleCheckin('m-uA')];
  const newEnd = md().quarters[0].ended_at;
  assert.ok(newEnd > oldEnd);
  await settle();
  g.open();
  await Promise.all([f, l, ...edits]);
  await settle();
  assert.equal(srv.maxBusy, 1);
  assert.equal(srv.rows.match_games.get('g1:1').ended_at, newEnd, '서버 쿼터 = 최신');
  assert.equal(srv.rows.match_mvp_votes.get('g1:m-uA').candidate_id, 'lee', '서버 MVP = 최신');
  assert.equal(srv.rows.match_goals.size, 0, '올리는 중 되돌린 골은 서버에도 없다');
  assert.equal(srv.rows.match_checkins.size, 0, '취소한 체크인도 서버에 없다');
  assert.deepEqual([md().available, md().quarters[0].ended_at, md().mvpVotes[0].candidate_id, md().goals.length], [true, newEnd, 'lee', 0], '화면 = 최신');
  assert.ok(!anyKey('g1'));
});

await scenario('(g2) retry·load·바로 저장이 겹쳐도 한 번에 하나, 늦게 온 조회가 새 골을 지우지 않는다', async () => {
  await keepLocal('uA', 'g2');
  const srv = server();
  const g = gate();
  srv.hold = (q) => (q.op === 'select' ? null : q.table === 'match_games' ? g.p : null);
  const jobs = [md().retry(), md().load('g2')];
  await settle();
  jobs.push(md().addGoal({ side: 'B', scorerId: 'lee', assistId: null, quarter: 2 }), md().endQuarter(1));
  const end5 = md().quarters[0].ended_at;
  await settle();
  g.open();
  await Promise.all(jobs);
  await settle();
  assert.equal(srv.maxBusy, 1);
  assert.equal(srv.rows.match_games.get('g2:1').ended_at, end5);
  assert.equal(srv.rows.match_goals.size, 2);
  assert.deepEqual([md().goals.length, md().available], [2, true]);
  // 테이블이 있는 상태에서 연달아 바로 저장 — 먼저 보낸 요청이 늦어도 순서대로
  const g2 = gate();
  let n = 0;
  srv.hold = (q) => (q.op !== 'select' && n++ === 0 ? g2.p : null);
  const reload = md().load('g2');
  const saves = [md().endQuarter(1), md().endQuarter(1), md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 })];
  const end7 = md().quarters[0].ended_at;
  assert.ok(end7 > end5);
  await settle();
  g2.open();
  await Promise.all([reload, ...saves]);
  assert.equal(srv.maxBusy, 1);
  assert.equal(srv.rows.match_games.get('g2:1').ended_at, end7);
  assert.deepEqual([md().quarters[0].ended_at, md().goals.length, srv.rows.match_goals.size], [end7, 3, 3]);
});

await scenario('(g3) 응답 없는 업로드·실패한 업로드가 이후 업로드를 막지 않는다', async () => {
  await keepLocal('uA', 'g3');
  await md().load('other');
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms, ...a) => real(f, ms >= 1000 ? 30 : ms, ...a); // 제한 시간만 빨리 감기
  try {
    const srv = server();
    let hung = null;
    srv.hold = (q) => (q.op !== 'select' && !hung ? ((hung = q), new Promise(() => {})) : null);
    const done = await Promise.race([flushStoredRecords().then(() => true), new Promise((r) => real(() => r(false), 500))]);
    assert.ok(done, '멈춘 요청은 제한 시간 뒤 포기한다');
    assert.ok(hung.signal?.aborted, '포기한 요청은 취소한다 — 늦게 도착해 덮지 않게');
    assert.ok(anyKey('g3'), '실패 → 보관 유지');
    await flushStoredRecords();
    assert.deepEqual([srv.rows.match_goals.size, srv.rows.match_games.size, srv.rows.match_mvp_votes.size], [1, 1, 1], '다음 업로드는 정상');
    assert.ok(!anyKey('g3'));
  } finally {
    globalThis.setTimeout = real;
  }
});

await scenario('(h) 득점자 없이 점수만 있는 판·게스트 득점도 읽고, 새 골은 그 위에 더한다', async () => {
  login('uA');
  const { scoreBySide } = await import('../src/features/matchday/utils/matchday.ts');
  const guest = { id: 'gg', group_label: 'US', scorer_member_id: null, scorer_guest_name: '용병', assist_member_id: null, assist_guest_name: null, is_own_goal: false, created_at: 'x' };
  respond = (q) => ({
    data: q.op !== 'select' ? q.row : q.table === 'match_games' ? [{ game_no: 1, ended_at: 'x', match_game_scores: [{ group_label: 'US', score: 3 }, { group_label: 'OPP', score: 2 }], match_goals: [guest] }] : [],
    error: null,
  });
  await md().load('h');
  const score = () => scoreBySide(md().goals, ['US', 'OPP'], md().unlisted);
  assert.deepEqual(score(), { US: 3, OPP: 2 });
  assert.equal(md().goals[0].scorer_guest, '용병');
  await md().addGoal({ side: 'OPP', scorerId: null, assistId: null, quarter: 2 });
  assert.deepEqual(score(), { US: 3, OPP: 3 });
  // 기록 표는 있어도 매치데이 함수가 아직 없는 서버(master 만 적용) → 기기 보관 모드
  respond = (q) => (q.op === 'select' ? { data: [], error: null } : { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.record_match_goal in the schema cache' } });
  await md().addGoal({ side: 'US', scorerId: 'kim', assistId: null, quarter: 2 });
  await settle();
  assert.equal(md().available, false);
  assert.ok(anyKey('h'), '기기에 보관');
});

// ── (i) 조회 역순 ──
await scenario('(i) 로컬 편집 없이 조회 두 개가 역순으로 끝나도 최신 원격 득점이 남는다', async () => {
  login('uA');
  const srv = server();
  await md().load('i');
  const goal = (id) => ({ id, match_id: 'i', quarter: 1, group_label: 'A', scorer_member_id: null, assist_member_id: null, created_at: id });
  const slow = gate();
  let n = 0;
  const answer = respond;
  // 첫 조회는 응답 내용(옛 상태)이 정해진 뒤 전송만 늦는다
  respond = async (q) => { const late = q.table === 'match_games' && q.op === 'select' && n++ === 0; const res = await answer(q); if (late) await slow.p; return res; };
  const first = md().load('i');
  await settle();
  srv.rows.match_goals.set('new', goal('new')); // 다른 총무의 득점
  await md().load('i');
  assert.equal(md().goals.length, 1);
  slow.open();
  await first;
  assert.deepEqual(md().goals.map((g) => g.id), ['new'], '늦게 온 옛 조회가 최신 득점을 지움');
});

// ── (j) 통신 실패 ──
const OFFLINE = { data: null, status: 0, error: { message: 'TypeError: Network request failed', code: '', details: '', hint: '' } };
/** 다른 사람 기록이 이미 있는 서버에서 기록을 불러온 뒤 쓰기만 끊긴 상태 */
const loadedThenOffline = async (match) => {
  login('uA');
  const srv = server();
  srv.rows.match_goals.set('theirs', { id: 'theirs', match_id: match, quarter: 2, group_label: 'B', scorer_member_id: 'lee', assist_member_id: null, created_at: '2026-01-01' });
  srv.rows.match_games.set(`${match}:1`, { match_id: match, quarter: 1, ended_at: '2026-01-01' });
  srv.rows.match_checkins.set(`${match}:m-x`, { match_id: match, team_id: 'A', team_member_id: 'm-x', checked_in_at: '2026-01-01' });
  srv.rows.match_mvp_votes.set(`${match}:m-x`, { match_id: match, team_id: 'A', voter_id: 'm-x', candidate_id: 'lee', updated_at: '2026-01-01' });
  await md().load(match);
  const online = respond;
  respond = () => OFFLINE;
  return { srv, online: () => (respond = online) };
};

await scenario('(j1) 통신 실패 → 화면·기기에 보관(재시작해도 유지) → 연결되면 내 변경만 올린다', async () => {
  const { srv, online } = await loadedThenOffline('j1');
  await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 });
  await settle();
  assert.equal(md().goals.length, 2, '통신 실패한 골이 화면에서 사라짐');
  assert.ok(anyKey('j1'), '기기에 보관');
  await md().toggleCheckin('m-uA');
  await md().voteMvp('kim');
  await md().endQuarter(2);
  await settle();
  // 앱 재시작 (아직 끊긴 상태): 내 기록과 마지막으로 본 서버 기록이 함께 보인다 — 진행 중 쿼터가 1쿼터로 돌아가지 않게
  useMatchdayStore.setState({ matchId: null, goals: [], quarters: [], mvpVotes: [], checkins: [], removedGoals: [], removedCheckins: [], available: null });
  await md().load('j1');
  assert.deepEqual([md().goals.length, md().quarters.length, md().checkins.length, md().mvpVotes.length], [2, 2, 2, 2]);
  assert.equal(srv.writes.length, 0);
  online();
  await md().retry();
  assert.deepEqual([md().available, md().error, md().goals.length], [true, null, 2]);
  assert.deepEqual(srv.writes.map((q) => q.table).sort(), ['match_checkins', 'match_games', 'match_goals', 'match_mvp_votes'], '남의 기록은 다시 올리지 않는다');
  assert.ok(srv.writes.every((q) => ['m-uA', undefined].includes(q.row.voter_id ?? q.row.team_member_id)));
  assert.ok(!anyKey('j1'));
});

await scenario('(j2) 저장 중 다른 경기로 옮긴 뒤 통신이 끊겨도 보관하고, 다음 업로드 때 올린다', async () => {
  const { srv, online } = await loadedThenOffline('j2');
  const g = gate();
  respond = async (q) => (q.op === 'select' ? { data: [], error: null } : (await g.p, OFFLINE));
  const add = md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 });
  await settle();
  await md().load('elsewhere');
  g.open();
  await add;
  await settle();
  assert.equal(md().goals.length, 0, '다른 경기 화면에는 안 섞인다');
  assert.ok(anyKey('j2'), '떠난 경기의 골도 보관');
  online();
  await flushStoredRecords();
  assert.deepEqual([...srv.rows.match_goals.values()].map((x) => x.scorer_member_id), ['lee', 'kim']);
  assert.ok(!anyKey('j2'));
});

await scenario('(j3) 통신이 끊긴 동안 되돌린 골·체크인은 다시 살아나지 않는다', async () => {
  const { srv, online } = await loadedThenOffline('j3');
  const jobs = [md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 }), md().toggleCheckin('m-uA')];
  const id = md().goals.find((x) => x.scorer_id === 'kim').id;
  jobs.push(md().removeGoal(id), md().toggleCheckin('m-uA'), md().removeGoal('theirs'));
  await Promise.all(jobs);
  await settle();
  assert.deepEqual([md().goals.length, md().checkins.map((c) => c.team_member_id)], [0, ['m-x']]);
  online();
  await md().retry();
  assert.deepEqual([srv.rows.match_goals.size, [...srv.rows.match_checkins.keys()]], [0, ['j3:m-x']]);
  assert.deepEqual([md().available, md().goals.length], [true, 0]);
});

await scenario('(j4) 서버가 거절하면 보관하지 않고 되돌린다. 5xx·응답 없음은 보관한다', async () => {
  await loadedThenOffline('j4');
  const goal = { side: 'A', scorerId: 'kim', assistId: null, quarter: 2 };
  respond = () => ({ data: null, status: 403, error: { code: '42501', message: '권한 없음' } });
  await md().addGoal(goal);
  await md().removeGoal('theirs');
  await md().toggleCheckin('m-x');
  await settle();
  assert.deepEqual([md().goals.map((x) => x.id), md().checkins.length, md().available, md().error], [['theirs'], 1, true, '권한 없음']);
  assert.deepEqual([md().removedGoals, md().removedCheckins], [[], []], '거절된 취소가 나중에 다시 올라가면 안 된다');
  assert.ok(!anyKey('j4'));
  respond = () => ({ data: null, status: 503, error: { message: 'upstream error' } });
  await md().addGoal(goal);
  await settle();
  assert.deepEqual([md().goals.length, md().available], [2, false]);
  assert.ok(anyKey('j4'));
});

await scenario('(j6) 보관본에 서버가 거절하는 기록이 있어도 나머지는 올리고, 거절된 것은 남긴다', async () => {
  const { srv, online } = await loadedThenOffline('j6');
  await md().addGoal({ side: 'A', scorerId: 'left', assistId: null, quarter: 2 });
  await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 });
  await settle();
  online();
  const ok = respond;
  respond = (q) => (q.row?.scorer_member_id === 'left' ? { data: null, status: 400, error: { code: 'P0001', message: '팀 멤버가 아닙니다' } } : ok(q));
  await md().retry();
  assert.ok([...srv.rows.match_goals.values()].some((x) => x.scorer_member_id === 'kim'));
  assert.deepEqual([md().available, md().goals.length], [true, 3]);
  assert.match(md().error, /올리지 못했어요.*팀 멤버가 아닙니다/);
  assert.ok(anyKey('j6'));
});

await scenario('(j5) 세션 갱신이 통신 문제로 실패해도 계정이 바뀐 것으로 보지 않고 보관한다', async () => {
  await loadedThenOffline('j5');
  const real = globalThis.__fakeSupabase.auth.getSession;
  globalThis.__fakeSupabase.auth.getSession = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError', message: 'Network request failed', status: 0 } });
  try {
    await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 });
    await settle();
    assert.equal(md().goals.length, 2);
    assert.ok(anyKey('j5'));
  } finally {
    globalThis.__fakeSupabase.auth.getSession = real;
  }
});

// ── (k) 보관은 항목별로 ──
const STORE_URL = new URL('../src/features/matchday/stores/matchdayStore.ts', import.meta.url).href;
/** 앱 재시작: 메모리 없이 기기 저장소만 남은 새 스토어 */
const restart = async (tag) => {
  await settle();
  useMatchdayStore.setState({ matchId: null });
  const mod = await import(`${STORE_URL}?${tag}`);
  mod.useMatchdayStore.setState({ teamId: 'A' });
  return mod;
};
const REJECT = { data: null, status: 400, error: { code: 'P0001', message: '팀 멤버가 아닙니다' } };
const isLeft = (q) => q.row?.scorer_member_id === 'left';
/** 끊긴 동안 탈퇴한 선수의 골 1건과 정상 기록 4건을 보관한 뒤 연결 — 탈퇴한 선수 골만 서버가 거절한다 */
const mixed = async (match) => {
  const { srv, online } = await loadedThenOffline(match);
  await md().addGoal({ side: 'A', scorerId: 'left', assistId: null, quarter: 2 });
  await md().addGoal({ side: 'A', scorerId: 'kim', assistId: null, quarter: 2 });
  await md().toggleCheckin('m-uA');
  await md().voteMvp('kim');
  await md().endQuarter(2);
  await settle();
  online();
  const ok = respond;
  const seen = { selects: 0, rejected: 0 };
  respond = (q) => {
    if (q.op === 'select' && q.table === 'match_games') seen.selects++;
    if (isLeft(q)) { seen.rejected++; return REJECT; }
    return ok(q);
  };
  return { srv, seen, accept: () => (respond = ok) };
};
const LEFT = /올리지 못했어요.*팀 멤버가 아닙니다/;

await scenario('(k1) 거절 1건 + 정상 4건: 올라간 것은 다시 보내지 않고, 재시도해도 원격 취소·변경을 덮지 않으며, 조회가 계속된다', async () => {
  const { srv, seen } = await mixed('k1');
  await md().load('k1');
  assert.equal(srv.writes.length, 4);
  assert.equal(seen.rejected, 1);
  // 그 사이 다른 총무가 체크인을 취소하고, 다른 기기에서 내 MVP 표를 바꾸고, 골을 넣었다
  srv.rows.match_checkins.delete('k1:m-uA');
  srv.rows.match_mvp_votes.get('k1:m-uA').candidate_id = 'park';
  srv.rows.match_goals.set('remote', { id: 'remote', match_id: 'k1', quarter: 2, group_label: 'B', scorer_member_id: 'lee', assist_member_id: null, created_at: 'y' });
  const before = seen.selects;
  for (let i = 0; i < 2; i++) { await md().load('k1'); await flushStoredRecords(); }
  assert.deepEqual([srv.writes.length, seen.rejected], [4, 1], '다시 보낸 쓰기');
  assert.equal(seen.selects, before + 2, '서버 조회가 생략됨');
  assert.ok(!srv.rows.match_checkins.has('k1:m-uA'), '원격에서 취소한 체크인이 되살아남');
  assert.equal(srv.rows.match_mvp_votes.get('k1:m-uA').candidate_id, 'park', '원격 MVP 변경을 덮음');
  assert.ok(md().goals.some((g) => g.id === 'remote'), '다른 사람 골이 보인다');
  assert.ok(!md().checkins.some((c) => c.team_member_id === 'm-uA'));
  assert.ok(md().goals.some((g) => g.scorer_id === 'left'), '거절된 골은 이 기기에 남는다');
  assert.equal(md().available, true);
  assert.match(md().error, LEFT);
  assert.ok(anyKey('k1'));
  // 이어서 하는 기록은 바로 저장되고, 안내는 계속 보인다
  await md().addGoal({ side: 'B', scorerId: 'lee', assistId: null, quarter: 3 });
  assert.equal(srv.writes.length, 5);
  assert.match(md().error, LEFT);
});

await scenario('(k2) 내 쓰기가 만든 실시간 알림이 재전송을 다시 부르지 않는다', async () => {
  const { srv, seen } = await mixed('k2');
  const answer = respond;
  let events = 0;
  // useTeamRealtime 처럼 쓰기가 성공할 때마다 다시 불러온다
  respond = async (q) => {
    const res = await answer(q);
    if (q.op !== 'select' && !res.error && ++events < 40) setTimeout(() => void md().load('k2'), 0);
    return res;
  };
  await md().load('k2');
  await settle(400);
  assert.deepEqual([events, srv.writes.length, seen.rejected], [4, 4, 1], '알림 → 재전송 반복');
});

await scenario('(k3) 거절 뒤 앱을 다시 켜도 자동으로 보내지 않고 남아 있으며, 다시 시도를 누르면 보낸다', async () => {
  const { srv, seen, accept } = await mixed('k3');
  await md().load('k3');
  const app = await restart('k3');
  const st = () => app.useMatchdayStore.getState();
  await app.flushStoredRecords();
  await st().load('k3');
  await st().load('k3');
  assert.deepEqual([srv.writes.length, seen.rejected], [4, 1], '재시작이 거절된 기록·올라간 기록을 다시 보냄');
  assert.deepEqual([st().available, st().goals.filter((g) => g.scorer_id === 'left').length], [true, 1]);
  assert.match(st().error, LEFT);
  accept(); // 선수가 다시 가입했다
  await st().retry();
  assert.ok([...srv.rows.match_goals.values()].some((g) => g.scorer_member_id === 'left'));
  assert.equal(srv.writes.length, 5, '남은 1건만 보낸다');
  assert.deepEqual([st().error, st().available], [null, true]);
  assert.ok(!anyKey('k3'));
});

await scenario('(k4) 거절된 골을 되돌리면 기기에서만 지우고 안내도 사라진다', async () => {
  const { srv } = await mixed('k4');
  await md().load('k4');
  await md().removeGoal(md().goals.find((g) => g.scorer_id === 'left').id);
  await settle();
  assert.equal(srv.writes.length, 4, '서버에 없는 골이라 보낼 것이 없다');
  assert.deepEqual([md().error, md().goals.some((g) => g.scorer_id === 'left')], [null, false]);
  assert.ok(!anyKey('k4'));
});

await scenario('(k5) 이전 형식(99b0a2e·그 이전) 보관본도 빠짐없이 읽어 올린다', async () => {
  login('uA');
  const row = (id, scorer_id) => ({ id, match_id: 'k5', quarter: 1, side: 'A', scorer_id, assist_id: null, created_at: id });
  const local = {
    goals: [row('g-ok', 'kim'), row('g-left', 'left')],
    quarters: [{ match_id: 'k5', quarter: 1, ended_at: 'e' }],
    mvpVotes: [{ match_id: 'k5', team_id: 'A', voter_id: 'm-uA', candidate_id: 'kim', updated_at: 'u' }],
    checkins: [{ match_id: 'k5', team_id: 'A', team_member_id: 'm-uA', checked_in_at: 'c' }],
  };
  storage.set('matchday:local:uA:A:k5', JSON.stringify({ ...local, removedGoals: ['g-gone'], removedCheckins: ['m-z'], seen: { goals: [row('theirs', 'lee')], quarters: [], mvpVotes: [], checkins: [], unlisted: { A: 1 } } }));
  storage.set('matchday:local:uA:A:k5old', JSON.stringify({ ...local, goals: [{ ...row('g-old', 'kim'), match_id: 'k5old' }], quarters: [], mvpVotes: [], checkins: [] })); // 지운 목록·seen 이 없던 형식
  respond = () => OFFLINE;
  await md().load('k5');
  assert.deepEqual([md().goals.length, md().quarters.length, md().mvpVotes.length, md().checkins.length, md().unlisted.A], [3, 1, 1, 1, 1], '끊긴 채 열어도 그대로 보인다');
  const srv = server();
  const ok = respond;
  respond = (q) => (isLeft(q) ? REJECT : ok(q));
  await md().load('k5');
  await flushStoredRecords();
  assert.deepEqual([...srv.rows.match_goals.keys()].sort(), ['g-ok', 'g-old']);
  assert.deepEqual([srv.rows.match_games.size, srv.rows.match_mvp_votes.size, srv.rows.match_checkins.size], [1, 1, 1]);
  assert.equal(srv.writes.filter((q) => q.op === 'delete').length, 2);
  assert.ok(md().goals.some((g) => g.id === 'g-left'));
  assert.ok(anyKey('k5') && !anyKey('k5old'));
});

await scenario('(k6) 화면에 없는 경기의 기록이 거절돼도 한 번만 보내고 남겨 두며, 그 사실을 알린다', async () => {
  const { srv, seen, accept } = await mixed('k6');
  await md().load('k6other');
  for (let i = 0; i < 3; i++) await flushStoredRecords();
  assert.deepEqual([srv.writes.length, seen.rejected], [4, 1]);
  assert.ok(anyKey('k6'));
  assert.equal(md().stuckElsewhere, 1);
  accept();
  await md().retry();
  await settle();
  assert.deepEqual([srv.writes.length, md().stuckElsewhere], [5, 0]);
  assert.ok(!anyKey('k6'));
});

await scenario('(k7) 서버 장애(5xx) 1건은 남겨 자동 재전송하되 다른 항목과 조회를 막지 않는다. 만료된 토큰(401)도 거절이 아니다', async () => {
  for (const status of [500, 401]) {
    const match = `k7-${status}`;
    const { srv } = await mixed(match);
    const answer = respond;
    respond = (q) => (isLeft(q) ? { data: null, status, error: { code: 'XX', message: 'x' } } : answer(q));
    await md().load(match);
    srv.rows.match_checkins.delete(`${match}:m-uA`);
    await md().load(match);
    assert.deepEqual([srv.writes.length, md().available, md().checkins.length], [4, false, 1], '정상 항목은 한 번만 올라가고 서버 상태가 보인다');
    respond = (q) => (isLeft(q) ? srv.rows.match_goals.set('left', { id: 'left', match_id: match, quarter: 2, group_label: 'A', created_at: 'z' }) && { data: null, error: null } : answer(q));
    await md().load(match);
    assert.deepEqual([md().available, md().error, !!anyKey(match)], [true, null, false]);
  }
});

await scenario('(k8) 기기 저장소를 읽거나 쓰지 못해도 서버 저장은 되고, 못 읽은 보관본을 덮어쓰지 않는다', async () => {
  login('uA');
  const srv = server();
  const { getItem } = globalThis.__fakeStorage;
  const kept = JSON.stringify({ goals: [{ id: 'g-kept', match_id: 'k8', quarter: 1, side: 'A', scorer_id: 'kim', assist_id: null, created_at: 'a' }] });
  storage.set('matchday:local:uA:A:k8', kept);
  globalThis.__fakeStorage.getItem = async () => { throw new Error('disk'); };
  try {
    await md().load('k8');
    await md().addGoal({ side: 'A', scorerId: 'park', assistId: null, quarter: 1 });
    await settle();
    assert.deepEqual([...srv.rows.match_goals.values()].map((g) => g.scorer_member_id), ['park']);
    assert.equal(storage.get('matchday:local:uA:A:k8'), kept);
  } finally {
    globalThis.__fakeStorage.getItem = getItem;
  }
  await md().load('k8');
  assert.equal(srv.rows.match_goals.size, 2);
  assert.ok(!anyKey('k8'));
});

// ── (l) 줄 서 있는 쓰기와 계정 전환 ──
for (const fails of [false, true]) {
  await scenario(`(l) 첫 골 요청이 대기 중일 때 계정이 바뀌면 줄 서 있던 골·체크인·쿼터·MVP·되돌리기를 원래 계정에 보관한다 (첫 요청 ${fails ? '통신 실패' : '성공'})`, async () => {
    const match = `l${fails}`;
    const { srv, online } = await loadedThenOffline(match);
    online();
    const ok = respond;
    const g = gate();
    let first = true;
    respond = async (q) => {
      if (q.op === 'select' || !first) return ok(q);
      first = false;
      await g.p;
      return fails ? OFFLINE : ok(q);
    };
    const goal = (scorerId) => md().addGoal({ side: 'A', scorerId, assistId: null, quarter: 2 });
    const jobs = [goal('kim'), goal('park'), md().toggleCheckin('m-uA'), md().endQuarter(2), md().voteMvp('kim'), md().removeGoal('theirs')];
    await settle();
    login('uB');
    g.open();
    await Promise.all(jobs);
    await settle();
    await flushStoredRecords();
    await md().load(match);
    assert.ok(ownKey('uA', match), '원래 계정 보관본');
    assert.ok(srv.writes.every((q) => q.as === 'uA'), 'B 권한으로 나간 쓰기');
    assert.ok(!md().goals.some((x) => x.scorer_id === 'park'), 'B 화면에 A 의 못 올린 골');
    login(null);
    login('uA');
    await settle(60);
    assert.deepEqual([...srv.rows.match_goals.values()].map((x) => x.scorer_member_id).sort(), ['kim', 'park']);
    assert.ok(srv.rows.match_checkins.has(`${match}:m-uA`) && srv.rows.match_games.has(`${match}:2`));
    assert.equal(srv.rows.match_mvp_votes.get(`${match}:m-uA`)?.candidate_id, 'kim');
    assert.ok(srv.writes.every((q) => q.as === 'uA'));
    assert.ok(!ownKey('uA', match));
  });
}

await scenario('(l2) 다른 경기로 옮긴 뒤 도착한 거절은 조용히 사라지지 않고 남겨 알린다', async () => {
  const { online } = await loadedThenOffline('l2');
  online();
  const ok = respond;
  const g = gate();
  respond = async (q) => (isLeft(q) ? (await g.p, REJECT) : ok(q));
  const add = md().addGoal({ side: 'A', scorerId: 'left', assistId: null, quarter: 2 });
  await settle();
  await md().load('l2other');
  g.open();
  await add;
  await flushStoredRecords();
  assert.ok(anyKey('l2'));
  assert.equal(md().stuckElsewhere, 1);
});

// ── (m) 기기 저장이 끝나야 보관된 것이다 ──
const { localNotice } = await import('../src/features/matchday/utils/matchday.ts');
const disk = globalThis.__fakeStorage;
const real = { ...disk };
const breaking = async (broken, run) => { Object.assign(disk, broken); try { await run(); } finally { Object.assign(disk, real); } };
const diskError = async () => { throw new Error('disk full'); };
const goalOf = (scorerId) => ({ side: 'A', scorerId, assistId: null, quarter: 2 });

await scenario('(m1) 기기 쓰기가 늦으면 끝날 때까지 저장이 끝났다고도, 다시 켜도 유지된다고도 하지 않는다', async () => {
  await loadedThenOffline('m1');
  const g = gate();
  let done = false;
  let add;
  await breaking({ setItem: async (k, v) => { await g.p; storage.set(k, v); } }, async () => {
    add = md().addGoal(goalOf('kim')).then(() => (done = true));
    await settle();
    try {
      assert.equal(done, false, '기기에 쓰기 전에 저장 완료로 처리');
      assert.deepEqual([md().goals.length, md().available, md().device], [2, false, 'saving']);
      assert.doesNotMatch(localNotice(md()), /보관했/);
    } finally {
      g.open();
    }
    await add;
  });
  await settle();
  assert.equal(md().device, 'saved');
  assert.match(localNotice(md()), /보관했/);
  const app = await restart('m1');
  await app.useMatchdayStore.getState().load('m1');
  assert.ok(app.useMatchdayStore.getState().goals.some((x) => x.scorer_id === 'kim'), '재시작 뒤 유지');
});

await scenario('(m2) 기기 쓰기가 실패하면 화면 값은 두고 저장되지 않았다고 알리며, 저장소가 돌아오면 다시 저장한다', async () => {
  await loadedThenOffline('m2');
  await breaking({ setItem: diskError }, async () => {
    await md().addGoal(goalOf('kim'));
    await settle();
    assert.equal(md().goals.length, 2, '화면 값 유지');
    assert.equal(md().device, 'failed', '실패를 알리지 않음');
    assert.match(localNotice(md()), /아직 기기에 저장되지 않/);
    assert.doesNotMatch(localNotice(md()), /보관했/);
    await md().load('m2other'); // 다른 경기로 옮겨도 알림은 남는다
    assert.equal(md().device, 'failed');
    const lost = await import(`${STORE_URL}?m2lost`);
    lost.useMatchdayStore.setState({ teamId: 'A' });
    await lost.useMatchdayStore.getState().load('m2');
    assert.equal(lost.useMatchdayStore.getState().goals.length, 0, '이때 닫으면 정말 없다');
  });
  await flushStoredRecords(); // 1분마다·앱 복귀 때
  await settle();
  assert.equal(md().device, 'saved');
  const app = await restart('m2');
  await app.useMatchdayStore.getState().load('m2');
  assert.ok(app.useMatchdayStore.getState().goals.some((x) => x.scorer_id === 'kim'));
});

await scenario('(m3) 기기에 못 쓴 기록도 앱이 켜져 있으면 다른 경기를 보는 동안 올라간다', async () => {
  const { srv, online } = await loadedThenOffline('m3');
  await breaking({ setItem: diskError }, async () => {
    await md().addGoal(goalOf('kim'));
    await md().load('m3other');
    online();
    await flushStoredRecords();
    assert.ok([...srv.rows.match_goals.values()].some((x) => x.scorer_member_id === 'kim'));
    assert.equal(md().device, 'saved', '서버에 올라갔으니 잃을 기록이 없다');
  });
});

// ── (n) 기기 읽기·삭제 실패와 새 값 ──
const vote = (match, candidate_id) => ({ match_id: match, team_id: 'A', voter_id: 'm-uA', candidate_id, updated_at: candidate_id });
await scenario('(n1) 기기 읽기가 실패한 사이 새로 저장한 MVP 를 읽기가 돌아온 뒤 옛 표가 덮지 않는다', async () => {
  login('uA');
  const srv = server();
  storage.set('matchday:local:uA:A:n1', JSON.stringify({ mvpVotes: [vote('n1', 'old')], goals: [{ id: 'g-old', match_id: 'n1', quarter: 1, side: 'A', scorer_id: 'kim', assist_id: null, created_at: 'a' }] }));
  await breaking({ getItem: diskError }, async () => {
    await md().load('n1');
    await md().voteMvp('new');
  });
  await md().load('n1');
  await settle();
  assert.equal(srv.rows.match_mvp_votes.get('n1:m-uA').candidate_id, 'new', '옛 표가 새 표를 덮음');
  assert.ok(srv.rows.match_goals.has('g-old'), '보관된 다른 기록은 올라간다');
  assert.ok(!anyKey('n1'));
});

await scenario('(n2) 보관본 삭제가 실패해도 재시작 뒤 이미 올린 표를 다시 보내지 않는다', async () => {
  const { srv, online } = await loadedThenOffline('n2');
  await md().voteMvp('kim');
  await settle();
  online();
  await breaking({ removeItem: diskError }, async () => {
    await md().load('n2');
    srv.rows.match_mvp_votes.get('n2:m-uA').candidate_id = 'newer'; // 다른 기기에서 바꿈
    const app = await restart('n2');
    await app.useMatchdayStore.getState().load('n2');
    await app.flushStoredRecords();
    assert.equal(srv.rows.match_mvp_votes.get('n2:m-uA').candidate_id, 'newer', '이미 올린 표를 다시 보냄');
  });
  await flushStoredRecords();
});

await scenario('(n3) 쓰기·삭제가 모두 실패한 보관본은 저장소가 돌아오면 다음 기회에 지운다', async () => {
  const { online } = await loadedThenOffline('n3');
  await md().voteMvp('kim');
  await settle();
  online();
  await breaking({ removeItem: diskError, setItem: diskError }, async () => { await md().load('n3'); await settle(); });
  assert.ok(anyKey('n3'));
  await flushStoredRecords();
  assert.ok(!anyKey('n3'));
});

// ── (o) 거절된 쿼터 종료 ──
await scenario('(o) 거절된 쿼터 종료는 현재 쿼터 계산에서 빠지고 안내는 남는다', async () => {
  const { currentQuarter } = await import('../src/features/matchday/utils/matchday.ts');
  login('uA');
  const srv = server();
  const ok = respond;
  await md().load('o');
  respond = () => OFFLINE;
  await md().endQuarter(1);
  assert.equal(currentQuarter(md().quarters), 2, '아직 못 올린 종료는 센다');
  respond = (q) => (q.table === 'match_games' && q.op !== 'select' ? REJECT : ok(q));
  await md().load('o');
  assert.equal(currentQuarter(md().quarters), 1, '거절된 종료로 쿼터가 넘어감');
  assert.equal(md().stuck, 1);
  assert.match(md().error, LEFT);
  await md().addGoal({ ...goalOf('kim'), quarter: currentQuarter(md().quarters) });
  assert.equal([...srv.rows.match_goals.values()][0].quarter, 1);
});

// ── (p) 연속 MVP ──
await scenario('(p) MVP 를 연달아 바꿀 때 앞 표만 거절되고 마지막 표가 성공하면 오류가 남지 않는다', async () => {
  login('uA');
  const srv = server();
  await md().load('p');
  const ok = respond;
  const g = gate();
  respond = async (q) => (q.row?.candidate_id === 'gone' ? (await g.p, REJECT) : ok(q));
  const first = md().voteMvp('gone');
  await settle();
  const second = md().voteMvp('kim');
  g.open();
  await Promise.all([first, second]);
  assert.equal(srv.rows.match_mvp_votes.get('p:m-uA').candidate_id, 'kim');
  assert.deepEqual([md().error, md().mvpVotes.map((v) => v.candidate_id), md().stuck], [null, ['kim'], 0]);
  await md().voteMvp('gone'); // 마지막 표가 거절되면 오류를 보이고 앞 표로 되돌린다
  assert.match(md().error, /팀 멤버가/);
  assert.deepEqual(md().mvpVotes.map((v) => v.candidate_id), ['kim']);
});

assert.deepEqual(failures, [], '실패한 시나리오');
console.log('check-matchday-store OK');
