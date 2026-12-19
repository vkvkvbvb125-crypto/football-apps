// 경기 생성·예약 저장·일정 조회 응답 대기 중 팀 전환 점검: node scripts/check-create-match-team-switch.mjs   (Node 22.15+/24, 타입 스트리핑)
// 실제 bookingStore·attendanceStore·teamStore 를 불러오고, supabase·attendanceService·알림·인증만 응답 시점을 조절하는 가짜로 바꾼다 (네트워크·DB 미접속).
// (a) A팀 경기 생성 응답 전 B팀 전환  (b) A팀 예약 저장 응답 전 B팀 전환  (c) A팀 일정 조회 응답 전 B팀 전환
// → 어느 경우에도 A팀 정보가 B팀 화면 상태·캐시에 들어가지 않고, 서버 저장은 A팀 경기로만 간다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// ── 응답을 test 가 직접 풀어 주는 가짜들 ──
const pending = []; // { kind, key, args, resolve, reject }
const wait = (kind, key, args) => new Promise((resolve, reject) => pending.push({ kind, key, args, resolve, reject }));
const flush = () => new Promise((r) => setTimeout(r, 0));
const take = async (kind, key) => {
  await flush();
  const i = pending.findIndex((p) => p.kind === kind && p.key === key);
  assert.ok(i >= 0, `대기 중인 ${kind}(${key}) 요청 없음 — 대기 목록: ${pending.map((p) => `${p.kind}(${p.key})`).join(', ')}`);
  return pending.splice(i, 1)[0];
};
const query = (table) => {
  const q = { filters: {} };
  const b = {
    select: () => b, order: () => b, single: () => b, in: () => b,
    eq: (k, v) => ((q.filters[k] = v), b),
    then: (ok, fail) => wait(`from:${table}`, q.filters.team_id ?? '?', q).then(ok, fail),
  };
  return b;
};
globalThis.__fake = {
  supabase: { from: query, rpc: (name, args) => wait(`rpc:${name}`, args.p_match_id, args) },
  fetchMatches: (teamId) => wait('fetchMatches', teamId),
  createMatch: (input) => wait('createMatch', input.teamId, input),
};
const stub = (src) => ({ url: `data:text/javascript,${encodeURIComponent(src)}`, shortCircuit: true });
registerHooks({
  resolve(spec, ctx, next) {
    if (/\/lib\/supabase$/.test(spec)) return stub('export const supabase = globalThis.__fake.supabase;');
    if (/\/attendance\/services\/attendanceService$|^\.\.\/services\/attendanceService$/.test(spec))
      return stub('export const fetchMatches = (t) => globalThis.__fake.fetchMatches(t); export const createMatch = (i) => globalThis.__fake.createMatch(i); const no = async () => {}; export const castVote = no, deleteMatch = no, updateMatch = no, updateMatchStatus = no;');
    if (/\/notifications\/services\/pushService$/.test(spec)) return stub('export const notifyTeam = async () => {};');
    if (/\/auth\/stores\/authStore$/.test(spec)) return stub('export const useAuthStore = { getState: () => ({ session: { user: { id: "u1" } } }) };');
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) {
      try { return next(spec + '.ts', ctx); } catch { return next(spec + '.tsx', ctx); }
    }
    return next(spec, ctx);
  },
});

const { useBookingStore, attachFavoriteBooking } = await import('../src/features/booking/bookingStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

const membership = (id) => ({ team: { id, name: id }, membershipId: `m-${id}`, role: 'admin' });
const fav = (id, team_id, name) => ({ id, team_id, name, default_fee: 90000, booking_url: `https://${name}.example.com/book`, created_by: null, created_at: '' });
const favA = fav('fa', 'A', 'a-ground');
const favB = fav('fb', 'B', 'b-ground');
const matchesB = [{ id: 'matchB1', team_id: 'B', attendance_votes: [] }];
const booking = () => useBookingStore.getState();
const attendance = () => useAttendanceStore.getState();
const switchTo = async (id, favs) => {
  useTeamStore.setState({ activeTeam: membership(id) });
  booking().load(id);
  (await take('from:favorite_venues', id)).resolve({ data: favs, error: null });
  (await take('from:match_bookings', id)).resolve({ data: [], error: null });
  await flush();
};
const noSettlementLoads = () => assert.equal(pending.filter((p) => p.kind.startsWith('from:settlement')).length, 0, '이전 팀 저장 응답으로 정산을 다시 불러오면 안 됨');

// ── (a) A팀 경기 생성 응답을 기다리는 동안 B팀으로 전환 ──
await switchTo('A', [favA]);
{
  // AttendanceScreen.handleCreateSubmit 과 같은 순서: 시작 시점 팀 캡처 → 생성 대기 → 예약 기록 붙이기
  const teamId = useTeamStore.getState().activeTeam.team.id;
  const created = attendance().createMatch({ matchDate: '2026-12-26T10:00:00Z', voteDeadline: null, location: '' });
  const createReq = await take('createMatch', 'A');
  await switchTo('B', [favB]); // 응답 전 전환
  createReq.resolve('matchA1');
  (await take('fetchMatches', 'B')).resolve(matchesB); // 생성 뒤 다시 불러오기는 지금 활성 팀(B) 것
  attachFavoriteBooking(teamId, await created, favA);
  const rpc = await take('rpc:save_match_booking', 'matchA1');
  assert.equal(rpc.args.p_fee, 90000, '서버 저장은 A팀 경기(matchA1)에 A팀 구장 대관비로 — 팀은 RPC 가 matches.team_id 로 정한다');
  rpc.resolve({ data: { sync: 'updated' }, error: null });
  await flush();
  assert.equal(booking().teamId, 'B');
  assert.deepEqual(booking().byMatch, {}, 'A팀 경기 예약 기록이 B팀 캐시에 들어가면 안 됨');
  assert.deepEqual(booking().favorites, [favB]);
  assert.deepEqual(attendance().matches, matchesB);
  noSettlementLoads();
  // 다른 팀 즐겨찾기를 넘기면 서버 저장도 하지 않는다
  attachFavoriteBooking('B', ['matchB1'], favA);
  await flush();
  assert.equal(pending.filter((p) => p.kind.startsWith('rpc:')).length, 0);
}

// ── (b) A팀 예약 시트 저장 응답이 B팀 전환 뒤 늦게 도착 ──
await switchTo('A', [favA]);
{
  // 대조: 전환이 없으면 응답이 A팀 캐시에 반영된다
  const ok = booking().save({ teamId: 'A', matchId: 'matchA0', venueName: 'a-ground', fee: 1000 });
  (await take('rpc:save_match_booking', 'matchA0')).resolve({ data: { sync: 'no_settlement' }, error: null });
  await ok;
  assert.equal(booking().byMatch.matchA0?.team_id, 'A');

  const saving = booking().save({ teamId: 'A', matchId: 'matchA2', venueName: 'a-ground', fee: 90000, bookingUrl: 'https://a.example.com' });
  const rpc = await take('rpc:save_match_booking', 'matchA2');
  await switchTo('B', [favB]);
  rpc.resolve({ data: { sync: 'updated' }, error: null });
  assert.equal(await saving, 'updated', '저장 결과 문구는 그대로 돌려준다');
  await flush();
  assert.deepEqual(booking().byMatch, {}, '늦은 A팀 저장 응답이 B팀 캐시에 들어가면 안 됨');
  assert.deepEqual(booking().favorites, [favB]);
  noSettlementLoads();
}

// ── (c) A팀 일정 조회 응답이 B팀 전환 뒤 늦게 도착 (성공·실패 모두) ──
useTeamStore.setState({ activeTeam: membership('A') });
{
  const lateOk = attendance().loadMatches();
  const reqA = await take('fetchMatches', 'A');
  const lateErr = attendance().loadMatches();
  const reqA2 = await take('fetchMatches', 'A');
  useTeamStore.setState({ activeTeam: membership('B') });
  const loadB = attendance().loadMatches();
  (await take('fetchMatches', 'B')).resolve(matchesB);
  await loadB;
  reqA.resolve([{ id: 'matchA1', team_id: 'A', attendance_votes: [] }]);
  reqA2.reject(new Error('A팀 조회 실패'));
  await lateOk;
  await lateErr;
  assert.deepEqual(attendance().matches, matchesB, '늦은 A팀 일정이 B팀 화면을 덮으면 안 됨');
  assert.equal(attendance().error, null, '늦은 A팀 오류가 B팀 화면에 뜨면 안 됨');
  assert.equal(attendance().loading, false);
}

assert.equal(pending.length, 0, `남은 요청: ${pending.map((p) => p.kind).join(', ')}`);
console.log('check-create-match-team-switch OK');
