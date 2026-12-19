// 매치데이 기록 스토어 점검: node scripts/check-matchday-store.mjs   (Node 22.15+/24, 타입 스트리핑)
// 실제 matchdayStore·teamStore 를 불러오고 supabase 만 가짜로 바꾼다 (네트워크·DB 미접속).
// (a) 기록 테이블이 없는 서버(마이그레이션 전) → available=false, 득점·체크인·MVP·쿼터가 기기 안에서 그대로 동작
// (b) 테이블 있는 서버 → 득점 저장 시 서버 id 로 교체, 다른 오류는 되돌리고 error
// (c) 팀 전환 → 이전 팀 기록 비움, 늦게 온 이전 팀 응답 무시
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
registerHooks({
  resolve(spec, ctx, next) {
    if (/\/lib\/supabase$/.test(spec)) return { url: 'data:text/javascript,export const supabase = globalThis.__fakeSupabase;', shortCircuit: true };
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) {
      try { return next(spec + '.ts', ctx); } catch { return next(spec + '.tsx', ctx); }
    }
    return next(spec, ctx);
  },
});

const { useMatchdayStore } = await import('../src/features/matchday/stores/matchdayStore.ts');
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
assert.deepEqual(md().goals, [], '늦게 온 A팀 응답이 B팀 화면에 쓰이면 안 됨');

console.log('check-matchday-store OK');
