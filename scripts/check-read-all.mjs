// 조회 상한 점검: node scripts/check-read-all.mjs   (서버는 상한에서 오류 없이 자르는 가짜. 네트워크·DB 미접속)
// 상한(기본 1000행)을 넘는 자료로 내 기록 합계·경기 투표·정산·팀 편성이 빠짐없이 읽히는지, 일부만 읽혔을 때 숫자를 내지 않는지.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { create } from 'zustand';

const server = { cap: 1000, tables: {}, asks: [], broken: null, onPage: null };
const from = (table) => {
  const q = { hits: [], after: null, size: Infinity, key: 'id' };
  const run = async () => {
    server.asks.push(table);
    assert.equal(q.gt ?? q.key, q.key, '이어 읽는 칸과 정렬 칸이 다름');
    const mine = (server.tables[table] ?? []).filter((r) => q.hits.every((h) => h(r)));
    const asked = mine.filter((r) => !q.after || r[q.key] > q.after).sort((a, b) => (a[q.key] < b[q.key] ? -1 : 1));
    if (server.broken?.(table, q)) return { data: null, error: { message: 'network' }, count: null };
    const data = asked.slice(0, Math.min(q.size, server.cap)); // 잘려도 오류는 없다
    server.onPage?.(table);
    return { data, error: null, count: q.count ? asked.length : null };
  };
  const b = {
    select: (_c, o) => ((q.count = o?.count === 'exact'), b), order: (k) => ((q.key = k), b), limit: (n) => ((q.size = n), b), gt: (k, v) => ((q.gt = k), (q.after = v), b),
    eq: (k, v) => (k.includes('.') || q.hits.push((r) => r[k] === v), b), in: (k, v) => (assert.ok(v.length <= 40, `주소에 id ${v.length}개`), q.hits.push((r) => v.includes(r[k])), b), lt: (k, v) => (q.hits.push((r) => r[k] < v), b),
    or: (f) => { const any = f.split(',').map((x) => x.match(/^(\w+)\.(eq|lte?)\.(.+)$/)); assert.ok(any.every(Boolean), `알 수 없는 조건 ${f}`); q.hits.push((r) => any.some(([, k, op, v]) => (op === 'eq' ? r[k] === v : r[k] < v || (op === 'lte' && r[k] === v)))); return b; },
    then: (ok, no) => run().then(ok, no),
  };
  return b;
};
globalThis.__supabase = { from };
globalThis.__auth = create(() => ({ session: { user: { id: 'u1' } } }));
registerHooks({
  resolve(spec, ctx, next) {
    const code = (s) => ({ shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(s)}` });
    if (/\/lib\/supabase$/.test(spec)) return code('export const supabase = globalThis.__supabase;');
    if (/authStore$/.test(spec)) return code('export const useAuthStore = globalThis.__auth;');
    if (/async-storage$/.test(spec)) return code('export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {}, getAllKeys: async () => [] };');
    if (/pushService$/.test(spec)) return code('export const notifyTeam = 0, notifyTeamOrTell = 0, notifyPromotion = 0;');
    if (/components\/Toast$/.test(spec)) return code('export const showToast = () => {}, tell = () => {};');
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useRecordsStore } = await import('../src/features/profile/recordsStore.ts');
const { fetchMatches } = await import('../src/features/attendance/services/attendanceService.ts');
const { fetchAssignments } = await import('../src/features/assignment/services/assignmentService.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { fetchRemovalImpact } = await import('../src/features/team/services/teamService.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { costOf, costRows } = await import('../src/features/settlement/utils/costs.ts');
const { headCount } = await import('../src/features/settlement/utils/split.ts');
const { daysUntil } = await import('../src/features/attendance/utils/matchWhen.ts');
const { readAll } = await import('../src/lib/readAll.ts');

// 경기 1300개(매일 하나), 경기마다 12명 참석 = 투표 15600줄. 나는 모든 경기에 나와 한 골 한 도움씩
const N = 1300;
const id = (p, i) => `${p}${String(i).padStart(6, '0')}`;
const day = (i) => new Date(Date.now() - (i + 1) * 86400_000).toISOString();
const mix = (i) => (i * 7919) % N; // id 순서와 날짜 순서가 다르다
server.tables = {
  matches: Array.from({ length: N }, (_, i) => ({ id: id('g', i), team_id: 'A', match_date: day(mix(i)), status: 'completed', team_count: 2, match_type: 'intra', capacity: 12, location: null, location_pending: false })),
  attendance_votes: Array.from({ length: N * 12 }, (_, i) => ({ id: id('v', mix(i % N) * 12 + Math.floor(i / N)), match_id: id('g', i % N), team_member_id: `m${1 + Math.floor(i / N)}`, status: 'attend', updated_at: '2026-01-01T00:00:00Z' })),
  match_games: Array.from({ length: N }, (_, i) => ({ id: id('q', i), match_id: id('g', i), match_game_scores: [], match_goals: [{ scorer_member_id: 'm1', assist_member_id: null, is_own_goal: false }, { scorer_member_id: 'm2', assist_member_id: 'm1', is_own_goal: false }] })),
  team_assignments: Array.from({ length: N * 12 }, (_, i) => ({ id: id('a', i), match_id: id('g', i % N), team_member_id: `m${1 + Math.floor(i / N)}`, group_label: 'A' })),
  settlements: Array.from({ length: N }, (_, i) => ({ id: id('s', i), match_id: id('g', i), team_id: 'A', total_amount: 1000, per_person: 100, surplus: 0, status: 'done', account_no: 'x', created_at: day(mix(i)), settlement_shares: [] })),
  settlement_shares: Array.from({ length: N }, (_, i) => ({ id: id('x', i), team_member_id: 'm3', settlements: { status: i === N - 1 ? 'open' : 'done' } })),
};
// 앞의 1300경기는 정산이 끝났고, 뒤의 1300경기는 구장비만 적은 다음 경기다
server.tables.later = Array.from({ length: N }, (_, i) => ({ ...server.tables.matches[i], id: id('n', i), match_date: new Date(Date.now() + (i + 1) * 86400_000).toISOString(), status: 'scheduled' }));
server.tables.match_bookings = [...server.tables.matches, ...server.tables.later].map((m) => ({ match_id: m.id, team_id: 'A', fee: 700 }));
const mine = { team: { id: 'A', name: 'A', sport: 'futsal' }, membershipId: 'm1', role: 'admin' };
useTeamStore.setState({ memberships: [mine], activeTeam: mine, loaded: true });
const records = () => useRecordsStore.getState();

for (const cap of [1000, 700]) { // 서버 상한이 우리가 묻는 크기보다 작아도
  server.cap = cap;
  await records().load();
  assert.deepEqual([records().data.played, records().data.goals, records().data.assists, records().failed], [N, N, N, false], `상한 ${cap}: 누적이 빠짐`);
  assert.equal(records().data.recent[0].match.match_date, new Date(Math.max(...server.tables.matches.map((m) => Date.parse(m.match_date)))).toISOString(), '가장 최근 경기가 아님');
  const matches = await fetchMatches('A');
  assert.deepEqual([matches.length, matches.every((m) => m.votes.length === 12)], [N, true], '참석 인원이 빠짐');
  assert.ok(matches.every((m, i) => i === 0 || m.match_date >= matches[i - 1].match_date), '날짜 순서가 아님');
  assert.equal((await fetchAssignments(matches.map((m) => m.id))).length, N * 12);
  await useSettlementStore.getState().load('A', 'm1');
  const { past, error } = useSettlementStore.getState();
  assert.deepEqual([error, past.length, past.reduce((n, s) => n + s.totalAmount, 0)], [null, N, N * 1000], '지난 정산 합계가 빠짐');
  assert.ok(past.every((s, i) => i === 0 || s.createdAt <= past[i - 1].createdAt));
  // 85·86: 구장비 기록 2600줄을 끝까지 읽고, 정산에서 온 줄의 합계·건수·1인 금액이 정산 탭(47)과 같다
  await useBookingStore.getState().load('A');
  const { byMatch, error: feeError } = useBookingStore.getState();
  assert.deepEqual([feeError, Object.keys(byMatch).length], [null, 2 * N], '구장비 기록이 빠짐');
  const rows86 = costRows([...matches, ...server.tables.later], past, [], byMatch);
  const sum = (state) => rows86.filter((r) => r.state === state).reduce((n, r) => [n[0] + 1, n[1] + r.amount], [0, 0]);
  assert.deepEqual([sum('done'), sum('expected'), rows86.length], [[N, past.reduce((n, s) => n + s.totalAmount, 0)], [N, N * 700], 2 * N], '비용 내역 합계가 정산 탭과 다름');
  for (const s of past) { const c = costOf(matches.find((m) => m.id === s.matchId), s, 1); assert.deepEqual([c.total, c.people, c.perPerson], [s.totalAmount, headCount(s), s.perPerson]); }
  assert.deepEqual(await fetchRemovalImpact('m3'), { open: 1, past: N - 1 }, '상한 뒤에 있는 진행 중 정산을 못 봄');
}

// 정산할 경기: 시작했거나, 시작 전이라도 끝냈다고 저장된 경기. 이미 정산이 있거나 시작 전인 경기는 아니다. 못 읽으면 '없음'이 아니라 실패다
{
  const all = server.tables;
  const m = (id, hours, status) => ({ id, team_id: 'A', match_date: new Date(Date.now() + hours * 3600_000).toISOString(), status, location: null, attendance_votes: [] });
  server.tables = { ...all, matches: [m('early', 2, 'completed'), m('paid', 3, 'completed'), m('soon', 1, 'open'), m('locked', 1, 'locked'), m('on', -1, 'open'), m('auto', -5, 'open')], settlements: [{ ...all.settlements[0], match_id: 'paid' }] };
  await useSettlementStore.getState().load('A', 'm1');
  const ids = () => useSettlementStore.getState().pendingMatches.map((p) => [p.matchId, p.daysSince]);
  const day = (h) => Math.max(0, -daysUntil(new Date(Date.now() + h * 3600_000).toISOString())); // 자정을 넘긴 새벽에는 어제 경기다
  assert.deepEqual(ids().sort(), [['auto', day(-5)], ['early', 0], ['on', day(-1)]], '정산할 경기 고르기');
  server.broken = (table) => table === 'matches';
  await useSettlementStore.getState().load('A', 'm1');
  assert.ok(useSettlementStore.getState().error, '경기를 못 읽었는데 정산할 경기가 없다고 함');
  server.broken = null;
  server.tables = all;
}

// 뒤쪽을 못 읽으면 일부 합계를 내지 않는다: 처음이면 숫자 없음, 보던 숫자가 있으면 그대로 두고 실패로 표시
server.cap = 1000;
server.broken = (table, q) => table === 'matches' && !!q.after;
await records().load();
assert.deepEqual([records().data.played, records().failed], [N, true]);
useRecordsStore.setState({ key: '', data: null, failed: false });
await records().load();
assert.deepEqual([records().data, records().failed], [null, true], '일부만 읽고 합계를 보여 줌');
await assert.rejects(fetchMatches('A'));
server.broken = null;

// 읽는 사이 줄이 늘거나 지워져도 겹치거나 건너뛰지 않는다. 더 있다는데 오지 않으면 실패다
const rows = Array.from({ length: 2500 }, (_, i) => ({ id: id('r', i * 2) }));
server.tables.t = [...rows];
let page = 0;
server.onPage = () => { if (++page === 1) server.tables.t = [{ id: id('r', 1) }, ...rows.filter((r) => r.id !== id('r', 0))]; };
const all = await readAll((after, size) => { const q = from('t').select('*', { count: 'exact' }).order('id').limit(size); return after ? q.gt('id', after) : q; });
assert.deepEqual(all.map((r) => r.id), rows.map((r) => r.id));
await assert.rejects(readAll(async () => ({ data: [], error: null, count: 5 })), /끝까지/);
console.log('check-read-all OK');
