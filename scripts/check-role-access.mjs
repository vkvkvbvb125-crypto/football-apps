// 역할별 자료 접근 점검: node scripts/check-role-access.mjs   (네트워크·DB 미접속)
// 팀장만 볼 자료(입금 계좌, 초대 코드, 실력, 남의 납부 상태)는 팀원이면 요청 자체가 나가지 않는다.
// 다른 기기에서 역할이 바뀌거나 내보내지면(실시간·앱으로 돌아옴·멤버 목록) 다시 읽어 메모리에서 지우고, 늦게 온 응답도 버린다.
import assert from 'node:assert/strict';
import { React, act, appState, channels, create, emit, flush, nav, pending, real, rpcCalls, take } from './screen-harness.mjs';

real.teamService = true;
const { useTeamStore, onAccessLost } = await import('../src/features/team/stores/teamStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { SettlementAccountScreen } = await import('../src/features/settlement/screens/SettlementAccountScreen.tsx');
const { SettlementFormScreen } = await import('../src/features/settlement/screens/SettlementFormScreen.tsx');
const { TeamSettingsScreen } = await import('../src/features/team/screens/TeamSettingsScreen.tsx');
const { useTeamRealtime } = await import('../src/lib/useTeamRealtime.ts');

const SECRET = /bank_name|account_no|account_holder|team_accounts|settlement_accounts|invite_code|skill/;
const asked = (p) => `${p.kind} ${p.asked?.cols ?? ''}`;
const secrets = () => pending.map(asked).filter((s) => SECRET.test(s) || /\*/.test(s));
const team = (id) => ({ id, name: `${id}팀` });
const me = (role, id = 'A') => ({ team: { ...team(id), ...(role === 'admin' ? { invite_code: 'CODE' } : {}) }, membershipId: 'm1', role });
const person = (id, role, skillTag) => ({ id, userId: `u-${id}`, displayName: id, role, skillTag, position: null, avatarUrl: null });
const account = { bankName: '은행', accountNo: '000-0000', accountHolder: '예금주' };
const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
const answer = async (kind, key, data) => { const q = await take(kind, key); await act(async () => { q.resolve({ data, error: null }); await settle(); }); return q; };
const set = async (role) => {
  await act(async () => {
    useTeamStore.setState({ activeTeam: null, memberships: [], members: [] });
    const m = me(role);
    useTeamStore.setState({ activeTeam: m, memberships: [m], members: [person('m1', role, role === 'admin' ? '상' : null), person('m2', 'admin', role === 'admin' ? '하' : null)] });
    await settle();
  });
  pending.length = rpcCalls.length = 0;
};

// ── 1. 계좌: 팀원이 어느 길로 들어와도 요청 0건 ──
await set('member');
const S = useSettlementStore.getState();
await S.loadAccount('A');
await assert.rejects(() => S.saveAccount('A', account), /팀장/);
for (const [Screen, params] of [[SettlementAccountScreen, {}], [SettlementFormScreen, { matchId: 'x' }], [TeamSettingsScreen, {}]]) {
  let r;
  await act(async () => { r = create(React.createElement(Screen, { navigation: nav, route: { params } })); await settle(); });
  await act(async () => r.unmount());
}
assert.deepEqual([secrets(), pending.filter((p) => /account|upsert/.test(p.kind)).length], [[], 0], '팀원이 팀 계좌를 물음');
void S.load('A', 'm1');
await settle();
assert.deepEqual(secrets(), [], '팀원 정산 조회에 계좌 칸이 있음');
// 다른 팀(내가 팀장이어도 지금 보는 팀이 아니면) 요청도 나가지 않는다
await set('admin');
await S.loadAccount('B');
assert.equal(pending.length, 0, '보고 있지 않은 팀의 계좌를 물음');
// 팀장은 된다 (대조). 응답을 기다리는 사이 팀원이 되면 버린다
void S.loadAccount('A');
await settle();
assert.equal(secrets().length, 1);
await act(async () => useTeamStore.setState({ activeTeam: me('member'), memberships: [me('member')] }));
await answer('from:team_accounts', 'A', { bank_name: '은행', account_no: '1', account_holder: '가' });
assert.equal(useSettlementStore.getState().account, undefined, '팀원이 된 뒤 도착한 계좌가 들어감');

// ── 3. 초대 코드와 실력: 팀원 조회에는 그 칸이 없다 ──
const row = (role, id = 'A') => ({ id: 'm1', team_id: id, role, joined_at: '2026-01-01' });
for (const role of ['member', 'admin']) {
  await set(role);
  void useTeamStore.getState().loadMemberships();
  await settle();
  const seen = [];
  const reply = async (kind, key, data) => { seen.push(asked(await answer(kind, key, data))); };
  await reply('from:team_members', '?', [row(role)]);
  for (const p of [...pending]) { seen.push(asked(p)); await act(async () => { p.resolve({ data: /invite_code/.test(p.asked.cols) ? [{ id: 'A', invite_code: 'CODE' }] : [team('A')], error: null }); await settle(); }); pending.splice(pending.indexOf(p), 1); }
  await settle();
  seen.push(...pending.map(asked));
  const leak = seen.filter((s) => SECRET.test(s) || /\*/.test(s));
  assert.equal(leak.length, role === 'admin' ? 2 : 0, `${role}: ${leak}`);
  assert.equal(useTeamStore.getState().activeTeam.team.invite_code, role === 'admin' ? 'CODE' : undefined);
}
// 서버가 그 칸을 막은 뒤에는(42501) 팀장 전용 함수로 받는다
{
  await set('admin');
  void useTeamStore.getState().loadMemberships();
  await settle();
  await answer('from:team_members', '?', [row('admin')]);
  const denied = { data: null, error: { code: '42501', message: 'permission denied' } };
  const code = pending.find((p) => /invite_code/.test(p.asked?.cols));
  await act(async () => { code.resolve(denied); pending.splice(pending.indexOf(code), 1); await settle(); });
  await answer('rpc:team_invite_codes', undefined, [{ team_id: 'A', invite_code: 'NEW' }]);
  await answer('from:teams', 'A', [team('A')]);
  assert.equal(useTeamStore.getState().activeTeam.team.invite_code, 'NEW');
  const list = await take('from:team_members', 'A'); // 명단과 실력을 따로 묻는다
  await act(async () => { (await take('rpc:team_skills', undefined)).resolve({ data: null, error: { code: 'PGRST202' } }); await settle(); }); // 레벨 함수가 없는 서버
  const skill = await take('from:team_members', 'A');
  assert.ok(!SECRET.test(asked(list)) && /skill_tag/.test(asked(skill)));
  await act(async () => { skill.resolve(denied); await settle(); });
  await answer('rpc:team_member_skills', undefined, [{ team_member_id: 'm2', skill_tag: '중' }]);
  await act(async () => { list.resolve({ data: [{ id: 'm1', user_id: 'u1', role: 'admin', position: null }, { id: 'm2', user_id: 'u2', role: 'member', position: null }], error: null }); await settle(); });
  await answer('from:profiles', 'u1,u2', []);
  assert.deepEqual(useTeamStore.getState().members.map((m) => m.skillTag), [null, '중']);
}

// ── 5. 다른 기기에서 역할이 바뀌었을 때 ──
const Listen = () => { useTeamRealtime(); return null; };
const lost = [];
onAccessLost((name, removed) => lost.push([name, removed]));
const ways = {
  '실시간': () => emit('team_members', 'UPDATE'),
  '앱으로 돌아옴': () => appState('active'),
  '멤버 목록': async () => { void useTeamStore.getState().loadMembers(); await settle(); await answer('rpc:team_skills', undefined, []); await answer('from:team_members', 'A', [{ id: 'm1', user_id: 'u1', role: 'member', position: null }]); await answer('from:profiles', 'u1', []); },
};
for (const [how, go] of Object.entries(ways)) {
  await set('admin');
  lost.length = 0;
  const share = (id, mine) => ({ id, teamMemberId: mine ? 'm1' : 'm2', guestName: null, name: id, amount: 1000, exempt: false, markedPaid: false, paid: false, isMe: mine });
  const s1 = { id: 's', matchId: 'x', totalAmount: 2000, perPerson: 1000, surplus: 0, memo: null, ...account, status: 'open', createdAt: '', bookingFee: null, shares: [share('a', true), share('b', false)] };
  await act(async () => useSettlementStore.setState({ current: s1, past: [{ ...s1, id: 'p' }], others: [], account, pendingMatches: [{}], loaded: true }));
  let r;
  await act(async () => { r = create(React.createElement(Listen)); await settle(); });
  pending.length = 0;
  await act(async () => { await go(); await new Promise((ok) => setTimeout(ok, 450)); });
  const mine = pending.find((p) => p.kind === 'from:team_members' && p.key === '?');
  assert.ok(mine, `${how}: 내 역할을 다시 읽지 않음 — ${pending.map(asked)}`);
  pending.length = 0;
  await act(async () => { mine.resolve({ data: [row('member')], error: null }); await settle(); });
  await answer('from:teams', 'A', [team('A')]);
  const t = useTeamStore.getState();
  const s = useSettlementStore.getState();
  assert.equal(t.activeTeam.role, 'member', how);
  assert.deepEqual([t.activeTeam.team.invite_code, t.memberships[0].team.invite_code, t.members.map((m) => m.skillTag)], [undefined, undefined, [null, null]], `${how}: 초대 코드·실력이 남음`);
  assert.deepEqual([s.account, s.current, s.past, s.pendingMatches], [undefined, null, [], []], `${how}: 계좌·남의 납부 상태가 남음`);
  assert.deepEqual(lost, [['A팀', false]], `${how}: 관리 화면을 닫으라는 신호가 없음`);
  const again = pending.find((p) => p.kind === 'from:settlements');
  assert.ok(again && !SECRET.test(asked(again)), `${how}: 팀원 몫으로 다시 읽지 않음`);
  assert.ok(!channels.some((c) => c.listens.some((l) => l.table === 'settlements')), `${how}: 정산 전체 구독이 남음`);
  await act(async () => r.unmount());
}
// 내보내짐: 다른 팀이 있으면 그 팀으로, 없으면 팀 없음. 다른 사람이 나간 소식에는 다시 읽지 않는다
{
  await set('admin');
  lost.length = 0;
  let r;
  await act(async () => { r = create(React.createElement(Listen)); await settle(); });
  pending.length = 0;
  await act(async () => { emit('team_members', 'DELETE', { old: { id: 'm9' } }); await new Promise((ok) => setTimeout(ok, 450)); });
  assert.ok(!pending.some((p) => p.kind === 'from:team_members'), '남이 나갔는데 내 역할을 다시 읽음');
  await act(async () => { emit('team_members', 'DELETE', { old: { id: 'm1' } }); await new Promise((ok) => setTimeout(ok, 450)); });
  await answer('from:team_members', '?', []);
  assert.deepEqual([useTeamStore.getState().activeTeam, useTeamStore.getState().members, lost], [null, [], [['A팀', true]]]);
  await act(async () => r.unmount());
}
// 못 읽었을 때는 보던 역할 그대로 (연결이 끊긴 것을 내보내진 것으로 알지 않는다)
{
  await set('admin');
  void useTeamStore.getState().loadMemberships();
  await settle();
  const q = await take('from:team_members', '?');
  await act(async () => { q.resolve({ data: null, error: { message: 'x' } }); await settle(); });
  assert.equal(useTeamStore.getState().activeTeam.role, 'admin');
}
console.log('check-role-access OK');
process.exit(0);
