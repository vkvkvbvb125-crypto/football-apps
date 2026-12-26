// 경기 생성·예약 저장·일정 조회 응답 대기 중 팀 전환 점검: node scripts/check-create-match-team-switch.mjs   (Node 22.15+/24, 타입 스트리핑)
// 실제 bookingStore·attendanceStore·teamStore 를 불러오고, supabase·attendanceService·알림·인증만 응답 시점을 조절하는 가짜로 바꾼다 (네트워크·DB 미접속).
// (a) A팀 경기 생성 응답 전 B팀 전환  (b) A팀 예약 저장 응답 전 B팀 전환  (c) A팀 일정 조회 응답 전 B팀 전환
// (d) H-1: B팀 전환 뒤 B팀 일정 조회가 지연·실패해도 A팀 경기에 B팀 구장이 저장되지 않음
// (e) M-1: A팀 경기 생성(단건·반복)·수정·상태 변경·취소·투표 실패가 B팀 전환 뒤 도착해도 B팀 화면에 오류를 띄우거나 B팀 로딩을 끝내지 않음
// (f) M-4: 같은 6개 요청의 성공이 B팀 전환 뒤 도착해도 B팀 일정을 다시 조회하거나 B팀 오류·로딩·일정을 건드리지 않음
// → 어느 경우에도 A팀 정보가 B팀 화면 상태·캐시에 들어가지 않고, 다른 팀 경기·구장 조합은 서버에 보내지 않는다.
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
    select: () => b, order: () => b, limit: () => b, single: () => b, in: () => b,
    eq: (k, v) => ((q.filters[k] = v), b),
    then: (ok, fail) => wait(`from:${table}`, q.filters.team_id ?? '?', q).then(ok, fail),
  };
  return b;
};
globalThis.__fake = {
  supabase: { from: query, rpc: (name, args) => wait(`rpc:${name}`, args.p_match_id, args) },
  fetchMatches: (teamId) => wait('fetchMatches', teamId),
  createMatch: (input) => wait('createMatch', input.teamId, input),
  updateMatch: (matchId) => wait('updateMatch', matchId),
  updateMatchStatus: (matchId) => wait('updateMatchStatus', matchId),
  deleteMatch: (matchId) => wait('deleteMatch', matchId),
  castVote: (matchId) => wait('castVote', matchId),
};
const stub = (src) => ({ url: `data:text/javascript,${encodeURIComponent(src)}`, shortCircuit: true });
registerHooks({
  resolve(spec, ctx, next) {
    if (/async-storage$/.test(spec)) return { url: 'data:text/javascript,export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };', shortCircuit: true }; // 오프라인 일정 보관
    if (/\/lib\/supabase$/.test(spec)) return stub('export const supabase = globalThis.__fake.supabase;');
    if (/\/attendance\/services\/attendanceService$|^\.\.\/services\/attendanceService$/.test(spec))
      return stub('export const fetchMatches = (t) => globalThis.__fake.fetchMatches(t); export const createMatch = (i) => globalThis.__fake.createMatch(i); const f = globalThis.__fake; export const castVote = (m) => f.castVote(m), deleteMatch = (m) => f.deleteMatch(m), updateMatch = (m) => f.updateMatch(m), updateMatchStatus = (m) => f.updateMatchStatus(m);');
    if (/\/notifications\/services\/pushService$/.test(spec)) return stub('export const notifyTeam = async () => ({ total: 1, pushed: 1 }); export const notifyTeamOrTell = () => {}; export const notifyPromotion = async () => {};');
    if (/\/auth\/stores\/authStore$/.test(spec)) return stub('export const useAuthStore = { getState: () => ({ session: { user: { id: "u1" } } }), subscribe() {} };');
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
const switchTo = async (id, favs, matches = []) => {
  useTeamStore.setState({ activeTeam: membership(id) });
  booking().load(id);
  (await take('from:favorite_venues', id)).resolve({ data: favs, error: null });
  (await take('from:match_bookings', id)).resolve({ data: [], error: null });
  const loading = attendance().loadMatches();
  (await take('fetchMatches', id)).resolve(matches);
  await loading;
  await flush();
};
const rpcCount = () => pending.filter((p) => p.kind.startsWith('rpc:')).length;
const REJECT = /지금 팀의 경기가 아니라/;
const noSettlementLoads = () => assert.equal(pending.filter((p) => p.kind.startsWith('from:settlement')).length, 0, '이전 팀 저장 응답으로 정산을 다시 불러오면 안 됨');

// ── (a) A팀 경기 생성 응답을 기다리는 동안 B팀으로 전환 ──
await switchTo('A', [favA]);
{
  // AttendanceScreen.handleCreateSubmit 과 같은 순서: 시작 시점 팀 캡처 → 생성 대기 → 예약 기록 붙이기
  const teamId = useTeamStore.getState().activeTeam.team.id;
  const created = attendance().createMatch({ matchDate: '2026-12-26T10:00:00Z', voteDeadline: null, location: '' });
  const createReq = await take('createMatch', 'A');
  await switchTo('B', [favB], matchesB); // 응답 전 전환
  createReq.resolve('matchA1');
  // M-4: 생성 뒤 다시 불러오기는 요청을 시작한 A팀이 아직 활성 팀일 때만 — B팀 일정을 한 번 더 조회하지 않는다
  await flush();
  assert.equal(pending.filter((p) => p.kind === 'fetchMatches').length, 0, 'A팀 생성 성공 뒤 B팀 일정을 다시 조회하면 안 됨');
  const ids = await created;
  attachFavoriteBooking(teamId, ids, favA);
  await flush();
  // 저장 직전 검증: A팀 경기는 지금 활성 팀(B) 경기가 아니므로 서버에 보내지 않는다 (예약 기록은 A팀으로 돌아가 다시 남김)
  assert.equal(rpcCount(), 0, '활성 팀이 아닌 팀 경기에는 예약 기록을 저장하지 않음');
  assert.equal(booking().teamId, 'B');
  assert.deepEqual(booking().byMatch, {}, 'A팀 경기 예약 기록이 B팀 캐시에 들어가면 안 됨');
  assert.deepEqual(booking().favorites, [favB]);
  assert.deepEqual(attendance().matches, matchesB);
  noSettlementLoads();
  // 다른 팀 즐겨찾기를 넘기면 서버 저장도 하지 않는다
  attachFavoriteBooking('B', ['matchB1'], favA);
  await flush();
  assert.equal(rpcCount(), 0);
}

// ── (b) A팀 예약 시트 저장 응답이 B팀 전환 뒤 늦게 도착 ──
const matchA = (id) => ({ id, team_id: 'A', status: 'open', match_date: new Date(Date.now() + 86_400_000).toISOString(), vote_deadline: null, votes: [], attendance_votes: [] });
await switchTo('A', [favA], [matchA('matchA0'), matchA('matchA2')]);
{
  // 대조: 전환이 없으면 응답이 A팀 캐시에 반영된다
  const ok = booking().save({ teamId: 'A', matchId: 'matchA0', venueName: 'a-ground', fee: 1000 });
  (await take('rpc:save_match_booking', 'matchA0')).resolve({ data: { sync: 'no_settlement' }, error: null });
  await ok;
  assert.equal(booking().byMatch.matchA0?.team_id, 'A');

  const saving = booking().save({ teamId: 'A', matchId: 'matchA2', venueName: 'a-ground', fee: 90000, bookingUrl: 'https://a.example.com' });
  const rpc = await take('rpc:save_match_booking', 'matchA2');
  await switchTo('B', [favB], matchesB);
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

// ── (d) H-1: B팀 전환 뒤 B팀 일정 조회가 지연·실패 — 화면에 남은 A팀 경기로 예약 시트를 다시 열어 B팀 구장을 저장하려는 경로 ──
await switchTo('A', [favA], [matchA('matchA3')]);
{
  assert.deepEqual(attendance().matches.map((m) => m.id), ['matchA3']);
  // B팀으로 전환 — 즐겨찾기는 B팀 것이 왔지만 일정 조회는 아직 응답이 없다(지연)
  useTeamStore.setState({ activeTeam: membership('B') });
  booking().load('B');
  (await take('from:favorite_venues', 'B')).resolve({ data: [favB], error: null });
  (await take('from:match_bookings', 'B')).resolve({ data: [], error: null });
  const loadB = attendance().loadMatches();
  const reqB = await take('fetchMatches', 'B');
  assert.deepEqual(attendance().matches, [], '전환 즉시 A팀 일정이 비워져야 함 (B팀 조회 지연 중)');
  assert.equal(attendance().teamId, 'B');

  const tryAll = async () => {
    // 예약 시트가 넘기는 그대로: 경기 팀 = A, 고른 즐겨찾기 = B팀 구장
    await assert.rejects(booking().save({ teamId: 'A', matchId: 'matchA3', venueName: favB.name, fee: 90000, bookingUrl: favB.booking_url, venueTeamId: 'B' }), REJECT);
    // 경기 팀을 활성 팀으로 속여도 활성 팀 일정에 없는 경기라 거부
    await assert.rejects(booking().save({ teamId: 'B', matchId: 'matchA3', venueName: favB.name, fee: 90000, venueTeamId: 'B' }), REJECT);
    attachFavoriteBooking('A', ['matchA3'], favB);
    attachFavoriteBooking('B', ['matchA3'], favB);
    await flush();
    assert.equal(rpcCount(), 0, 'A팀 경기에 B팀 구장 정보가 서버로 가면 안 됨');
  };
  await tryAll(); // 지연 중

  reqB.reject(new Error('B팀 조회 실패'));
  await loadB;
  assert.deepEqual(attendance().matches, [], '조회 실패 뒤에도 A팀 일정이 다시 나타나면 안 됨');
  assert.equal(attendance().error, 'B팀 조회 실패');
  await tryAll(); // 실패 뒤

  // 응답에 다른 팀 경기가 섞여 와도 활성 팀 경기만 쓴다
  const reload = attendance().loadMatches();
  (await take('fetchMatches', 'B')).resolve([matchA('matchA3'), ...matchesB]);
  await reload;
  assert.deepEqual(attendance().matches, matchesB);
  await tryAll();

  // 활성 팀 경기라도 다른 팀 즐겨찾기 구장이면 거부
  await assert.rejects(booking().save({ teamId: 'B', matchId: 'matchB1', venueName: favA.name, fee: 90000, venueTeamId: 'A' }), REJECT);
  assert.equal(rpcCount(), 0);
  // 대조: 활성 팀 경기 + 활성 팀 구장은 저장된다
  const ok = booking().save({ teamId: 'B', matchId: 'matchB1', venueName: favB.name, fee: 90000, venueTeamId: 'B' });
  (await take('rpc:save_match_booking', 'matchB1')).resolve({ data: { sync: 'no_settlement' }, error: null });
  await ok;
  assert.equal(booking().byMatch.matchB1?.team_id, 'B');
}

// ── (e) M-1: A팀 요청 실패가 B팀 전환(B팀 일정 조회 대기 중) 뒤 도착 ──
{
  const FAIL = new Error('A팀 요청 실패');
  // A팀에서 요청 시작 → 응답 전 B팀 전환, B팀 일정 조회는 아직 대기 → A팀 요청 실패 도착
  const failAfterSwitch = async (label, start, kind, key) => {
    await switchTo('A', [favA], [matchA('matchA5')]);
    const req = start();
    const r = await take(kind, key);
    useTeamStore.setState({ activeTeam: membership('B') });
    const loadB = attendance().loadMatches();
    const reqB = await take('fetchMatches', 'B');
    assert.equal(attendance().loading, true);
    r.reject(FAIL);
    await req;
    assert.equal(attendance().error, null, `${label}: A팀 실패 오류가 B팀 화면에 뜨면 안 됨`);
    assert.equal(attendance().loading, true, `${label}: A팀 실패가 B팀 로딩을 먼저 끝내면 안 됨`);
    assert.equal(attendance().teamId, 'B');
    reqB.resolve(matchesB);
    await loadB;
    assert.equal(attendance().loading, false);
    assert.deepEqual(attendance().matches, matchesB);
  };
  const input = { matchDate: '2026-12-26T10:00:00Z', voteDeadline: null, location: '' };
  await failAfterSwitch('createMatch', async () => assert.deepEqual(await attendance().createMatch(input), []), 'createMatch', 'A');
  await failAfterSwitch('createMatches', async () => assert.deepEqual(await attendance().createMatches([input, input]), []), 'createMatch', 'A');
  await failAfterSwitch('updateMatch', () => attendance().updateMatch('matchA5', {}), 'updateMatch', 'matchA5');
  await failAfterSwitch('updateMatchStatus', () => attendance().updateMatchStatus('matchA5', 'closed'), 'updateMatchStatus', 'matchA5');
  await failAfterSwitch('deleteMatch', () => attendance().deleteMatch('matchA5'), 'deleteMatch', 'matchA5');
  await failAfterSwitch('vote', () => attendance().vote('matchA5', 'attend'), 'castVote', 'matchA5');

  // 대조: 전환이 없으면 실패 오류가 그 팀 화면에 뜨고 로딩이 끝난다
  await switchTo('A', [favA], [matchA('matchA5')]);
  const req = attendance().createMatch(input);
  (await take('createMatch', 'A')).reject(FAIL);
  await req;
  assert.equal(attendance().error, 'A팀 요청 실패');
  assert.equal(attendance().loading, false);
  const del = attendance().deleteMatch('matchA5');
  (await take('deleteMatch', 'matchA5')).reject(new Error('취소 실패'));
  await del;
  assert.equal(attendance().error, '취소 실패');
  assert.equal(attendance().loading, false);
}

// ── (f) M-4: A팀 요청 성공이 B팀 전환 뒤 도착 — B팀 일정 조회 대기 중·실패 뒤·성공 뒤 모두 ──
{
  const successAfterSwitch = async (label, start, kind, key, n = 1) => {
    for (const bState of ['pending', 'failed', 'loaded']) {
      const tag = `${label}/${bState}`;
      await switchTo('A', [favA], [matchA('matchA5')]);
      const req = start();
      const first = await take(kind, key);
      useTeamStore.setState({ activeTeam: membership('B') });
      const loadB = attendance().loadMatches();
      const reqB = await take('fetchMatches', 'B');
      if (bState === 'failed') (reqB.reject(new Error('B팀 조회 실패')), await loadB);
      if (bState === 'loaded') (reqB.resolve(matchesB), await loadB);
      const before = attendance();
      first.resolve('matchA9');
      for (let i = 1; i < n; i++) (await take(kind, key)).resolve('matchA9'); // 반복 생성의 나머지 요청
      await flush();
      assert.equal(pending.filter((p) => p.kind === 'fetchMatches').length, 0, `${tag}: A팀 성공 뒤 B팀 일정을 다시 조회하면 안 됨`);
      await req;
      const now = attendance();
      assert.equal(now.teamId, 'B');
      assert.equal(now.loading, before.loading, `${tag}: A팀 성공이 B팀 로딩을 바꾸면 안 됨`);
      assert.equal(now.error, before.error, `${tag}: A팀 성공이 B팀 오류를 지우면 안 됨`);
      assert.equal(now.loaded, before.loaded);
      assert.equal(now.matches, before.matches, `${tag}: A팀 성공이 B팀 일정을 덮으면 안 됨`);
      if (bState === 'pending') {
        assert.equal(now.loading, true, `${tag}: B팀 로딩이 먼저 끝나면 안 됨`);
        reqB.resolve(matchesB);
        await loadB;
        assert.equal(attendance().loading, false);
        assert.deepEqual(attendance().matches, matchesB);
      }
      if (bState === 'failed') assert.equal(now.error, 'B팀 조회 실패');
      if (bState === 'loaded') assert.deepEqual(now.matches, matchesB);
    }
  };
  const input = { matchDate: '2026-12-26T10:00:00Z', voteDeadline: null, location: '' };
  await successAfterSwitch('createMatch', async () => assert.deepEqual(await attendance().createMatch(input), ['matchA9']), 'createMatch', 'A');
  await successAfterSwitch('createMatches', async () => assert.deepEqual(await attendance().createMatches([input, input]), ['matchA9', 'matchA9']), 'createMatch', 'A', 2);
  await successAfterSwitch('updateMatch', () => attendance().updateMatch('matchA5', {}), 'updateMatch', 'matchA5');
  await successAfterSwitch('updateMatchStatus', () => attendance().updateMatchStatus('matchA5', 'closed'), 'updateMatchStatus', 'matchA5');
  await successAfterSwitch('deleteMatch', () => attendance().deleteMatch('matchA5'), 'deleteMatch', 'matchA5');
  await successAfterSwitch('vote', () => attendance().vote('matchA5', 'attend'), 'castVote', 'matchA5');

  // 대조: 전환이 없으면 성공 뒤 그 팀 일정을 한 번 다시 불러온다
  await switchTo('A', [favA], [matchA('matchA5')]);
  const upd = attendance().updateMatch('matchA5', {});
  (await take('updateMatch', 'matchA5')).resolve();
  (await take('fetchMatches', 'A')).resolve([matchA('matchA5')]);
  await upd;
  assert.equal(attendance().loading, false);
  assert.equal(pending.filter((p) => p.kind === 'fetchMatches').length, 0, '대조: 다시 불러오기는 한 번만');
}

assert.equal(pending.length, 0, `남은 요청: ${pending.map((p) => p.kind).join(', ')}`);
console.log('check-create-match-team-switch OK');
