// 팀 전환 시 즐겨찾기 구장 혼입 차단 점검: node scripts/check-booking-team-switch.mjs   (Node 22.15+/24, 타입 스트리핑)
// 실제 bookingStore·teamStore 를 그대로 불러오고 supabase 만 응답 시점을 조절할 수 있는 가짜로 바꾼다 (네트워크·DB 미접속).
// A팀 즐겨찾기 구장 선택 → B팀 전환 → B팀 목록·선택·저장 페이로드에 A팀 구장이 없고, 늦게 온 A팀 응답도 무시되는지.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// ── 가짜 supabase: 조회는 test 가 resolve 할 때까지 대기, rpc 는 호출만 기록 ──
const pending = [];
const rpcCalls = [];
const query = (table) => {
  const q = { table, filters: {} };
  const b = {
    select: () => b, order: () => b, limit: () => b, single: () => b,
    eq: (k, v) => ((q.filters[k] = v), b),
    upsert: (row) => ((q.upsert = row), b),
    then: (ok, fail) => new Promise((resolve) => pending.push({ ...q, resolve })).then(ok, fail),
  };
  return b;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
globalThis.__fakeSupabase = {
  from: query,
  rpc: async (name, args) => (rpcCalls.push({ name, args }), { data: { sync: 'no_settlement' }, error: null }),
};
// await 는 thenable.then 을 마이크로태스크로 부르므로 한 번 흘려보낸 뒤 찾는다
const take = async (table, teamId) => {
  await flush();
  const i = pending.findIndex((p) => p.table === table && (p.filters.team_id ?? p.upsert?.team_id) === teamId);
  assert.ok(i >= 0, `대기 중인 ${table}(${teamId}) 요청 없음`);
  return pending.splice(i, 1)[0];
};

registerHooks({
  resolve(spec, ctx, next) {
    if (/async-storage$/.test(spec)) return { url: 'data:text/javascript,export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };', shortCircuit: true }; // 오프라인 일정 보관
    if (/\/lib\/supabase$/.test(spec)) return { url: 'data:text/javascript,export const supabase = globalThis.__fakeSupabase;', shortCircuit: true };
    // bookingStore 가 불러오는 attendanceStore 의 알림·인증 의존성 (이 점검에서는 쓰지 않음)
    if (/\/notifications\/services\/pushService$/.test(spec)) return { url: 'data:text/javascript,export const notifyTeam = async () => ({ total: 1, pushed: 1 }); export const notifyTeamOrTell = () => {}; export const notifyPromotion = async () => {};', shortCircuit: true };
    if (/\/auth\/stores\/authStore$/.test(spec)) return { url: 'data:text/javascript,export const useAuthStore = { getState: () => ({}), subscribe() {} };', shortCircuit: true };
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(spec)) {
      try { return next(spec + '.ts', ctx); } catch { return next(spec + '.tsx', ctx); }
    }
    return next(spec, ctx);
  },
});

const { useBookingStore, pickedFavorite } = await import('../src/features/booking/bookingStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

const membership = (id) => ({ team: { id, name: id }, membershipId: `m-${id}`, role: 'admin' });
const fav = (id, team_id, name) => ({ id, team_id, name, default_fee: 90000, booking_url: `https://${name}.example.com/book`, created_by: null, created_at: '' });
const favA = fav('fa', 'A', 'a-ground');
const favB = fav('fb', 'B', 'b-ground');
const booking = () => useBookingStore.getState();

// 1) A팀 활성 → 불러오기 → A팀 구장 선택
useTeamStore.setState({ activeTeam: membership('A') });
booking().load('A');
(await take('favorite_venues', 'A')).resolve({ data: [favA], error: null });
(await take('match_bookings', 'A')).resolve({ data: [{ match_id: 'matchA', team_id: 'A', fee: 90000 }], error: null });
await flush();
assert.deepEqual(booking().favorites, [favA]);
const picked = favA; // CreateMatchSheet 의 useState(picked) — 컴포넌트가 계속 떠 있어 팀을 바꿔도 남는 값
assert.equal(pickedFavorite(picked, booking().favorites), favA);

// 2) A팀 요청이 아직 안 끝난 상태로 B팀 전환 (A팀 재조회 하나를 걸어 둔다)
booking().load('A');
useTeamStore.setState({ activeTeam: membership('B') });
// 전환 즉시: A팀 구장·예약 기록이 비워지고, 남아 있던 선택도 무효
assert.equal(booking().teamId, 'B');
assert.deepEqual(booking().favorites, []);
assert.deepEqual(booking().byMatch, {});
assert.equal(pickedFavorite(picked, booking().favorites), null, '전환 직후 화면에 A팀 선택이 남으면 안 됨');

// 3) B팀 불러오기, 그 뒤 늦게 도착한 A팀 응답
booking().load('B');
(await take('favorite_venues', 'B')).resolve({ data: [favB], error: null });
(await take('match_bookings', 'B')).resolve({ data: [], error: null });
await flush();
(await take('favorite_venues', 'A')).resolve({ data: [favA], error: null });
(await take('match_bookings', 'A')).resolve({ data: [{ match_id: 'matchA', team_id: 'A', fee: 90000 }], error: null });
await flush();
assert.deepEqual(booking().favorites, [favB], '늦은 A팀 응답이 B팀 목록을 덮으면 안 됨');
assert.deepEqual(booking().byMatch, {});
// 이전 팀 화면에서 load('A') 를 또 불러도(effect 정리 전) B팀 상태를 건드리지 않는다
booking().load('A');
await flush();
assert.equal(pending.length, 0, '활성 팀이 아닌 팀 조회는 시작하지 않음');

// 4) B팀 일정 작성 저장 페이로드: A팀 선택은 null → 예약 기록(대관비·링크) 저장 안 함
const payloadFavorite = pickedFavorite(picked, booking().favorites);
assert.equal(payloadFavorite, null);
assert.equal(rpcCalls.length, 0);

// 5) A팀에서 시작한 즐겨찾기 저장 응답이 B팀 전환 뒤 오면 B팀 목록에 넣지 않는다
useTeamStore.setState({ activeTeam: membership('A') });
const add = booking().addFavorite({ teamId: 'A', name: 'a-ground-2', defaultFee: 80000, bookingUrl: null });
useTeamStore.setState({ activeTeam: membership('B') });
(await take('favorite_venues', 'A')).resolve({ data: fav('fa2', 'A', 'a-ground-2'), error: null });
await add;
assert.deepEqual(booking().favorites, [], 'A팀 즐겨찾기 저장 결과가 B팀 목록에 들어가면 안 됨');

console.log('check-booking-team-switch OK');
