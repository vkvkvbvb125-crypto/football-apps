// 득점이 사라지거나 두 번 들어가지 않는지: node scripts/check-record-loss.mjs   (네트워크·DB·소리·타이머 미사용)
// 진짜 matchdayStore·teamStore 를 '기기'마다 따로 띄우고(앱 재시작 = 같은 저장소로 새로 띄움), 서버는 골 id 를 기억하는 가짜 하나를 같이 쓴다.
// 서버 규칙은 record_match_goal·remove_match_goal 과 같다(그 SQL 자체는 check-matchday-sql.mjs): 같은 id 는 한 번만, 지운 id 는 되살아나지 않음, 팀장만.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { create } from 'zustand';

const G = 'g1';
const server = { goals: new Map(), removed: new Set(), games: new Map(), admins: new Set() };
const reset = () => { server.goals.clear(); server.removed.clear(); server.games.clear(); server.admins = new Set(['u1', 'u2']); };
const ok = (data = []) => ({ data, error: null, status: 200 });
const offline = { data: null, error: { message: 'TypeError: Network request failed' }, status: 0 };
const denied = { data: null, error: { code: '42501', message: '팀장만 기록할 수 있어요' }, status: 403 };
const RPC = {
  record_match_goal: (a) => {
    if (server.removed.has(a.p_id)) return ok(null);
    if (!server.goals.has(a.p_id)) server.goals.set(a.p_id, { id: a.p_id, match_id: a.p_match_id, quarter: a.p_game_no, group_label: a.p_group_label, scorer_member_id: a.p_scorer_member_id, assist_member_id: a.p_assist_member_id, created_at: a.p_created_at });
    return ok(server.goals.get(a.p_id));
  },
  remove_match_goal: (a) => (server.goals.delete(a.p_id), server.removed.add(a.p_id), ok(null)),
  end_match_game: (a) => (server.games.set(`${a.p_match_id}:${a.p_game_no}`, a.p_ended_at), ok(null)),
};
const gamesOf = (matchId) => {
  const mine = [...server.goals.values()].filter((g) => g.match_id === matchId);
  const ended = [...server.games].filter(([k]) => k.startsWith(`${matchId}:`)).map(([k, at]) => [Number(k.split(':')[1]), at]);
  return [...new Set([...mine.map((g) => g.quarter), ...ended.map(([q]) => q)])].sort().map((no) => {
    const goals = mine.filter((g) => g.quarter === no);
    return { game_no: no, ended_at: ended.find(([q]) => q === no)?.[1] ?? null, match_goals: goals, match_game_scores: [...new Set(goals.map((g) => g.group_label))].map((group_label) => ({ group_label, score: goals.filter((g) => g.group_label === group_label).length })) };
  });
};

const devices = (globalThis.__devices = []);
registerHooks({
  resolve(spec, ctx, next) {
    const dev = ctx.parentURL?.match(/[?&]dev=(\d+)/)?.[1];
    const D = `globalThis.__devices[${dev}]`;
    const js = (src) => ({ url: `data:text/javascript,${encodeURIComponent(src)}`, shortCircuit: true });
    if (/async-storage$/.test(spec)) return js(`export default ${D}.storage;`);
    if (/\/lib\/supabase$/.test(spec)) return js(`export const supabase = ${D}.supabase;`);
    if (/\/auth\/stores\/authStore$/.test(spec)) return js(`export const useAuthStore = ${D}.auth;`);
    if (/pushService$/.test(spec)) return js('export const notifyTeam = async () => ({ total: 1, pushed: 1 }), notifyTeamOrTell = () => {}, notifyPromotion = async () => {};');
    let r;
    if (spec.startsWith('.') && !/\.[cm]?[jt]sx?(\?|$)/.test(spec)) { try { r = next(spec + '.ts', ctx); } catch { r = next(spec + '.tsx', ctx); } } else r = next(spec, ctx);
    return dev && r.url.includes('/src/') && !r.url.includes('dev=') ? { ...r, url: `${r.url}?dev=${dev}` } : r;
  },
});

const team = (id, role = 'admin') => ({ team: { id, name: id }, membershipId: `m-${id}`, role });
/** 기기 하나를 켠다. disk 를 넘기면 그 기기를 껐다 켠 것 */
async function boot(user = 'u1', { disk = new Map(), net = 'on', role = 'admin' } = {}) {
  const n = devices.length;
  const d = { disk, net, user };
  d.auth = create(() => ({ session: { user: { id: user }, access_token: user } }));
  d.storage = { getItem: async (k) => disk.get(k) ?? null, setItem: async (k, v) => void disk.set(k, v), removeItem: async (k) => void disk.delete(k), getAllKeys: async () => [...disk.keys()] };
  const run = (work, write) => {
    const b = { setHeader: () => b, abortSignal: () => b, select: () => b, order: () => b, upsert: () => ((write = true), b), delete: () => ((write = true), b), eq: (k, v) => ((b[k] = v), b),
      then: (yes, no) => (async () => {
        await null;
        if (d.off) return new Promise(() => {}); // 꺼진 앱에는 답이 오지 않는다
        if (d.net === 'off' || (d.net === 'no-read' && !write)) return offline; // no-read: 올리기는 되고 이어진 조회가 끊김
        if (write && !server.admins.has(user)) return denied;
        const r = work(b);
        return d.net === 'reply-lost' && write ? offline : r; // 서버는 저장했는데 답이 오지 않음
      })().then(yes, no) };
    return b;
  };
  d.supabase = {
    auth: { getSession: async () => ({ data: d.auth.getState(), error: null }) },
    from: (table) => run((b) => ok(table === 'match_games' ? gamesOf(b.match_id) : [])),
    rpc: (name, args) => run(() => RPC[name](args), true),
  };
  devices.push(d);
  const { useMatchdayStore, flushStoredRecords } = await import(`../src/features/matchday/stores/matchdayStore.ts?dev=${n}`);
  const { useTeamStore } = await import(`../src/features/team/stores/teamStore.ts?dev=${n}`);
  useTeamStore.setState({ activeTeam: team('A', role) });
  Object.assign(d, { flush: flushStoredRecords, md: () => useMatchdayStore.getState(), setTeam: (id, r) => useTeamStore.setState({ activeTeam: team(id, r) }) });
  d.goal = (scorerId, side = 'A') => d.md().addGoal({ side, scorerId, assistId: null, quarter: 1 });
  d.kill = () => { d.off = true; return boot(user, { disk: new Map(disk), net: 'on', role }); }; // 저장소에 남은 것만 가지고 다시 켠다
  await d.md().load(G);
  return d;
}
const who = (d) => d.md().goals.map((g) => g.scorer_id).sort().join();
const saved = () => [...server.goals.values()].map((g) => g.scorer_member_id).sort().join();
let bad = 0;
async function scenario(name, f) {
  reset();
  try { await f(); console.log('  OK  ', name); } catch (e) { bad++; console.log('  FAIL', name, '\n      ', e.message.split('\n').slice(0, 6).join('\n       ')); }
}

await scenario('오프라인에서 넣은 골 — 화면에 남고, 연결되면 한 번만 올라간다', async () => {
  const d = await boot();
  d.net = 'off';
  await d.goal('kim'); await d.goal('lee', 'B');
  assert.equal(who(d), 'kim,lee'); assert.equal(d.md().pending, 2); assert.equal(d.md().device, 'saved'); assert.equal(saved(), '');
  d.net = 'on';
  await Promise.all([d.md().load(G), d.flush(), d.md().load(G)]);
  assert.equal(saved(), 'kim,lee'); assert.equal(who(d), 'kim,lee'); assert.equal(d.md().pending, 0); assert.equal(d.md().available, true);
});
await scenario('서버는 저장했는데 답을 못 받음 — 다시 보내도 두 골이 되지 않는다', async () => {
  const d = await boot();
  d.net = 'reply-lost';
  await d.goal('kim');
  assert.equal(saved(), 'kim'); assert.equal(d.md().pending, 1); assert.equal(who(d), 'kim');
  d.net = 'on';
  await d.md().load(G);
  assert.equal(saved(), 'kim'); assert.equal(who(d), 'kim'); assert.equal(d.md().pending, 0);
});
await scenario('오프라인에서 넣고 앱이 꺼짐 — 다시 켜면 그대로 있고 한 번만 올라간다', async () => {
  const d = await boot();
  d.net = 'off';
  await d.goal('kim'); await d.md().endQuarter(1);
  const again = await d.kill();
  assert.equal(who(again), 'kim'); assert.equal(saved(), 'kim'); assert.equal(server.games.size, 1); assert.equal(again.disk.size, 0, '올라간 기록은 기기에서 지운다');
  assert.equal(who(await again.kill()), 'kim');
  assert.equal(server.goals.size, 1);
});
await scenario('답을 못 받은 채 앱이 꺼짐 — 다시 켜도 한 골', async () => {
  const d = await boot();
  d.net = 'reply-lost';
  await d.goal('kim');
  assert.equal(who(await d.kill()), 'kim'); assert.equal(server.goals.size, 1);
});
await scenario('두 기기에서 동시에 — 서로의 골이 덮이지 않고 모두 남는다', async () => {
  const [a, b] = [await boot('u1'), await boot('u2')];
  await Promise.all([a.goal('kim'), b.goal('lee'), a.goal('park', 'B'), b.goal('choi')]);
  await Promise.all([a.md().load(G), b.md().load(G)]);
  assert.equal(who(a), 'choi,kim,lee,park'); assert.equal(who(b), who(a)); assert.equal(saved(), who(a));
});
await scenario('한 기기는 오프라인, 한 기기는 온라인 — 연결되면 합쳐진다', async () => {
  const [a, b] = [await boot('u1'), await boot('u2')];
  a.net = 'off';
  await a.goal('kim'); await b.goal('lee');
  a.net = 'on';
  await a.md().load(G); await b.md().load(G);
  assert.equal(who(a), 'kim,lee'); assert.equal(who(b), 'kim,lee');
});
await scenario('다른 기기에서 지운 골 — 늦게 다시 올려도 되살아나지 않는다', async () => {
  const [a, b] = [await boot('u1'), await boot('u2')];
  a.net = 'reply-lost';
  await a.goal('kim');
  await b.md().load(G); await b.md().removeGoal(b.md().goals[0].id);
  a.net = 'on';
  await a.md().load(G);
  assert.equal(saved(), ''); assert.equal(who(a), '');
});
await scenario('다른 기기에서 지운 골 — 다시 올린 직후 조회가 끊겨도 이 기기 점수에 되살아나지 않는다', async () => {
  const [a, b] = [await boot('u1'), await boot('u2')];
  a.net = 'reply-lost';
  await a.goal('kim');
  await b.md().load(G); await b.md().removeGoal(b.md().goals[0].id);
  a.net = 'no-read';
  const read = await a.md().load(G);
  assert.equal(saved(), ''); assert.equal(who(a), '', '지운 골이 이 기기 점수에 다시 보임'); assert.equal(a.md().pending, 0); assert.equal(read, false, '조회를 못 했는데 확인했다고 함');
});
await scenario('다른 기기에서 지운 골 — 지우기가 먼저 도착해도, 거절됐다가 다시 시도해도 되살아나지 않는다', async () => {
  const [a, b] = [await boot('u1'), await boot('u2')];
  a.net = 'reply-lost';
  await a.goal('kim');
  await b.md().load(G); await b.md().removeGoal(b.md().goals[0].id);
  server.admins.delete('u1'); a.net = 'on';
  await a.md().load(G);
  assert.equal(a.md().stuck, 1);
  server.admins.add('u1'); a.net = 'no-read';
  await a.md().retry();
  assert.equal(saved(), ''); assert.equal(who(a), ''); assert.equal(a.md().stuck, 0);
});
await scenario('확정 전에 정리할 골 — 못 올린 골과 거절된 골을 하나씩 알려 주고, 하나만 지울 수 있다', async () => {
  const d = await boot();
  await d.goal('kim');
  d.net = 'off'; await d.goal('lee'); await d.goal('park');
  assert.deepEqual(d.md().unsent.map((u) => [u.goal.scorer_id, u.remove, u.stuck]), [['lee', false, false], ['park', false, false]]);
  assert.equal(await d.md().load(G), false);
  server.admins.delete('u1'); d.net = 'on';
  assert.equal(await d.md().load(G), true);
  assert.equal(who(d), 'kim,lee,park'); assert.equal(saved(), 'kim'); // 화면과 서버가 다르다 → 확정하면 안 된다
  assert.deepEqual(d.md().unsent.map((u) => u.stuck), [true, true]); assert.match(d.md().unsent[0].reason, /팀장만/);
  await d.md().discard(d.md().unsent[0].id);
  assert.equal(who(d), 'kim,park'); assert.equal(d.md().unsent.length, 1);
  server.admins.add('u1');
  await d.md().retry();
  assert.deepEqual(d.md().unsent, []); assert.equal(who(d), saved());
});
await scenario('두 기기에서 같은 골을 함께 지움 — 다른 골은 줄지 않는다', async () => {
  const [a, b] = [await boot('u1'), await boot('u2')];
  await a.goal('kim'); await a.goal('lee');
  await b.md().load(G);
  const id = b.md().goals.find((g) => g.scorer_id === 'kim').id;
  await Promise.all([a.md().removeGoal(id), b.md().removeGoal(id)]);
  await a.md().load(G);
  assert.equal(saved(), 'lee'); assert.equal(who(a), 'lee');
});
await scenario('기록 중 팀 전환 — 다른 팀 점수에 섞이지 않고 원래 팀 경기로 올라간다', async () => {
  const d = await boot();
  d.net = 'off';
  await d.goal('kim');
  const saving = d.goal('lee'); // 저장 중에 바꾼다
  d.setTeam('B');
  await saving;
  assert.equal(who(d), '');
  await d.md().load('g9');
  assert.equal(who(d), '');
  await d.flush(); // 팀을 바꿀 때 시작한 올리기(끊긴 채)가 끝나기를 기다린다 — 앱은 1분마다, 연결이 돌아올 때 다시 올린다
  d.net = 'on';
  await d.flush();
  assert.equal(saved(), 'kim,lee'); assert.ok([...server.goals.values()].every((g) => g.match_id === G));
  d.setTeam('A');
  await d.md().load(G);
  assert.equal(who(d), 'kim,lee');
});
await scenario('기록 중 팀장이 아니게 됨 — 이미 넣은 골은 남고, 새 골은 받지 않고 알린다', async () => {
  const d = await boot();
  await d.goal('kim');
  d.net = 'off';
  await d.goal('lee');
  server.admins.delete('u1');
  d.setTeam('A', 'member');
  await d.goal('park');
  assert.equal(who(d), 'kim,lee'); assert.match(d.md().error, /팀장이 아니라서/);
  await d.md().removeGoal(d.md().goals[0].id); await d.md().endQuarter(1);
  assert.equal(who(d), 'kim,lee'); assert.equal(d.md().quarters.length, 0);
  d.net = 'on';
  await d.md().load(G);
  assert.equal(saved(), 'kim'); assert.equal(who(d), 'kim,lee'); assert.equal(d.md().stuck, 1); assert.match(d.md().error, /이 기기에만 남아/);
  // 다시 팀장이 되어 다시 시도하면 올라간다
  server.admins.add('u1'); d.setTeam('A');
  await d.md().retry();
  assert.equal(saved(), 'kim,lee'); assert.equal(d.md().stuck, 0);
});
await scenario('거절된 기록 지우기 — 그 기록만 사라지고 서버 기록은 그대로', async () => {
  const d = await boot();
  await d.goal('kim');
  d.net = 'off'; await d.goal('lee'); server.admins.delete('u1'); d.net = 'on';
  await d.md().load(G);
  assert.equal(d.md().stuck, 1);
  await d.md().discard();
  assert.equal(who(d), 'kim'); assert.equal(d.md().stuck, 0);
  assert.equal(who(await d.kill()), 'kim');
});
await scenario('기기에 저장하지 못함 — 저장됐다고 말하지 않는다', async () => {
  const d = await boot();
  d.storage.setItem = async () => { throw new Error('quota'); };
  d.net = 'off';
  await d.goal('kim');
  assert.equal(d.md().device, 'failed'); assert.equal(who(d), 'kim');
  d.net = 'on';
  await d.md().load(G);
  assert.equal(saved(), 'kim');
});
console.log(bad ? `check-record-loss FAIL ${bad}` : 'check-record-loss OK');
process.exit(bad ? 1 : 0);
