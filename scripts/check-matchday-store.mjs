// 매치데이 기록 스토어 점검: node scripts/check-matchday-store.mjs   (Node 22.15+/24, 타입 스트리핑)
// 실제 matchdayStore·teamStore 를 불러오고 supabase 만 가짜로 바꾼다 (네트워크·DB 미접속).
// (a) 기록 테이블이 없는 서버(마이그레이션 전) → available=false, 득점·체크인·MVP·쿼터가 기기 안에서 그대로 동작
// (b) 테이블 있는 서버 → 득점 저장 시 서버 id 로 교체, 다른 오류는 되돌리고 error
// (c) 팀 전환 → 이전 팀 기록 비움, 늦게 온 이전 팀 응답 무시
// (d) 기기 기록 보관: 재시작·경기 변경·팀 변경 뒤 팀·경기 키로 복원, 테이블 생긴 뒤 올리기(실패 시 유지 → 다시 시도)
// (e) 지난 경기 보관 기록: 다른 경기를 보고 있어도 flushStoredRecords()(앱 시작·매치데이 진입)로 올리고 삭제, 겹쳐 불러도 한 번만
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let respond = () => ({ data: [], error: null });
const calls = [];
const gates = [];
globalThis.__fakeSupabase = {
  from: (table) => {
    const q = { table, op: 'select' };
    const b = {
      select: () => b, eq: () => b, order: () => b, single: () => b,
      insert: (row) => ((q.op = 'insert'), (q.row = row), b),
      upsert: (row) => ((q.op = 'upsert'), (q.row = row), b),
      delete: () => ((q.op = 'delete'), b),
      then: (ok, fail) => {
        calls.push(q);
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
const flush = () => new Promise((r) => setTimeout(r, 0));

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
await md().endQuarter(1, { A: 1, B: 0 });
assert.equal(md().quarters[0].quarter, 1);
await md().voteMvp('kim');
await md().voteMvp('lee'); // 바꾸기 — 한 표만
assert.deepEqual(md().mvpVotes.map((v) => v.candidate_id), ['lee']);
await md().voteMvp('m-A'); // 자기 자신은 무시
assert.deepEqual(md().mvpVotes.map((v) => v.candidate_id), ['lee']);

// ── (b) 테이블 있음 ──
respond = (q) => (q.op === 'insert' ? { data: { ...q.row, id: 'srv-1', created_at: 'x' }, error: null } : { data: [], error: null });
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
respond = () => new Promise((r) => releases.push(() => r({ data: [{ id: 'old', side: 'A', quarter: 1 }], error: null })));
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
const KEY = 'matchday:local:A:g3';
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
  if (q.op === 'select') return { data: q.table === 'match_goals' ? [...new Map(uploaded.filter((u) => u.table === 'match_goals').map((u) => [u.row.id, u.row])).values()] : [], error: null };
  if (q.table === 'match_checkins') return { data: null, error: { code: '503', message: '일시 오류' } };
  uploaded.push(q);
  return { data: null, error: null };
};
await md().retry();
assert.equal(md().available, false);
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
assert.ok(goalUploads.length === 2 && goalUploads.every((u) => u.op === 'upsert' && u.row.id === goalId), '재시도는 같은 id upsert');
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
assert.ok(storage.has('matchday:local:A:old') && storage.has('matchday:local:A:now'));
await flushStoredRecords(); // 테이블 아직 없음 → 그대로 유지
assert.ok(storage.has('matchday:local:A:old'), '테이블 없으면 유지');
storage.set('matchday:local:B:x', 'not json'); // 깨진 기록은 건너뛰고 남긴다
const up2 = [];
respond = (q) => (q.op === 'select' ? { data: [], error: null } : (up2.push(q), { data: null, error: null }));
await Promise.all([flushStoredRecords(), flushStoredRecords()]); // 진입·팀 확정이 겹쳐도 한 번만
assert.ok(!storage.has('matchday:local:A:old'), '지난 경기 보관 기록 업로드 뒤 삭제');
assert.ok(storage.has('matchday:local:A:now'), '화면에 뜬 경기는 load/retry 가 맡는다 (편집 중 삭제 금지)');
assert.ok(storage.has('matchday:local:B:x'));
const oldGoals = up2.filter((u) => u.table === 'match_goals' && u.row.match_id === 'old');
assert.deepEqual(oldGoals.map((u) => [u.op, u.row.scorer_id]), [['upsert', 'park']], '한 번만, upsert 로');
await md().retry();
assert.ok(!storage.has('matchday:local:A:now'), '화면 경기는 다시 시도로 올림');

console.log('check-matchday-store OK');
