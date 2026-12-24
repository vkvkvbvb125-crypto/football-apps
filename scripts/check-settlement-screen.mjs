// 정산 화면 점검: node scripts/check-settlement-screen.mjs   (Node 22.15+/24, 네트워크·DB 미접속)
// 실제 정산·정산 만들기·계좌 등록 화면과 store 를 띄우고 서버 응답 시점만 조절한다. 만들기·송금 표시·입금 확인·완료·계좌 저장마다:
//  두 번 누름 = 요청 1회 / 느린 응답 = 끝나기 전 성공 표시 없음 / 실패 = 성공 표시 없이 그대로, 다시 누르면 됨 / 저장 중 팀 전환 = 새 팀 화면에 안내·자료 없음
// 화면의 1인당 금액·대상 = 서버로 보내는 값(서버 계산은 check-settlement-targets), 탭바 숫자는 팀원이면 자기 몫만, 계좌는 낼 사람에게만, 로그에 계좌 없음.
import assert from 'node:assert/strict';
import { React, act, alerts, button, create, flush, nav, navs, notices, notifyReply, pending, rpcCalls, shows, take, texts } from './screen-harness.mjs';

const NO = '987-654-3210';
const logged = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug']) {
  const real = console[k];
  console[k] = (...a) => (logged.push(a.map((x) => (x instanceof Error ? x.stack : JSON.stringify(x))).join(' ')), real(...a));
}

const { SettlementScreen } = await import('../src/features/settlement/screens/SettlementScreen.tsx');
const { SettlementFormScreen } = await import('../src/features/settlement/screens/SettlementFormScreen.tsx');
const { SettlementAccountScreen } = await import('../src/features/settlement/screens/SettlementAccountScreen.tsx');
const { ToastHost, hideToast } = await import('../src/components/Toast.tsx');
const { useSettlementStore, dueCount } = await import('../src/features/settlement/stores/settlementStore.ts');
const { splitAmount } = await import('../src/features/settlement/utils/split.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

const IDS = ['m1', 'm2', 'm3', 'm4', 'm5'];
const people = IDS.map((id, i) => ({ id, userId: `u${i}`, displayName: `팀원${i + 1}`, role: 'member' }));
const match = { id: 'g1', team_id: 'A', match_date: '2026-12-19T11:00:00Z', status: 'open', location: 'A구장', capacity: 4, match_type: 'intra', votes: IDS.map((id, i) => ({ team_member_id: id, status: 'attend', updated_at: `2026-12-01T10:0${i}:00Z` })) };
const share = (i, extra = {}) => ({ id: `s${i}`, teamMemberId: `m${i}`, guestName: null, name: `팀원${i}`, amount: 25010, exempt: false, markedPaid: false, paid: false, isMe: i === 1, ...extra });
const settlement = (shares) => ({ id: 'S', matchId: 'g1', totalAmount: 100001, perPerson: 25010, surplus: 39, memo: '12월 구장비', bankName: '하나은행', accountNo: NO, accountHolder: '김총무', status: 'open', createdAt: '2026-12-20T00:00:00Z', bookingFee: null, shares });
const account = { bankName: '하나은행', accountNo: NO, accountHolder: '김총무' };
const membership = (id, role) => ({ team: { id, name: `${id}팀` }, membershipId: 'm1', role });

/** 팀 A 상태를 놓고 화면을 연다. 화면이 처음 부르는 조회는 답하지 않고 버린다 */
async function open(Screen, role, state) {
  hideToast();
  navs.length = rpcCalls.length = alerts.length = notices.length = 0;
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership('B', role), members: [] });
    useTeamStore.setState({ activeTeam: membership('A', role), members: people });
    useAttendanceStore.setState({ teamId: 'A', matches: [match], loaded: true, loadMatches: () => new Promise(() => {}) });
    useSettlementStore.setState({ loaded: true, error: null, current: null, others: [], past: [], pendingMatches: [], account, loadAccount: async () => {}, ...state });
  });
  let r;
  await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(Screen, { navigation: nav, route: { params: {} } }), React.createElement(ToastHost))); });
  pending.length = 0;
  return r;
}
const twice = async (press) => act(async () => { void press(); void press(); await flush(); });
const type = (r, label, text) => act(async () => r.root.find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === label).props.onChangeText(text));
const answer = async (kind, key, how, value) => { const q = await take(kind, key); await act(async () => { q[how](value); await flush(); await flush(); }); };
const count = (kind) => pending.filter((p) => p.kind === kind).length;
const toB = () => act(async () => { useTeamStore.setState({ activeTeam: membership('B', 'admin'), members: [] }); });
const close = (r) => act(async () => r.unmount());

const cases = [
  {
    name: '정산 만들기', Screen: SettlementFormScreen, role: 'admin', state: { pendingMatches: [{ matchId: 'g1', label: '', attendCount: 5, daysSince: 5 }] },
    async prepare(r) {
      await type(r, '총 금액 (원)', '100,001원');
      await act(async () => button(r, '팀원4')()); // 면제 한 명
      const { perPerson, surplus } = splitAmount(100001, 3);
      assert.ok(shows(r, `${perPerson.toLocaleString()}원`) && shows(r, `${surplus.toLocaleString()}원이 더 모여요`), '화면의 1인당·차액이 계산과 다름');
      assert.equal(perPerson * 3, 100001 + surplus);
    },
    label: '정산 요청하기', kind: 'rpc:create_settlement', key: 'g1', ok: { data: 'new', error: null }, done: '정산을 만들었어요',
    sent() {
      assert.equal(rpcCalls.length, 1);
      // 정원 4명이라 다섯째는 대기 → 대상 아님, 면제한 넷째도 빠짐
      assert.deepEqual(rpcCalls[0].args, { p_match_id: 'g1', p_total_amount: 100001, p_targets: [{ team_member_id: 'm1' }, { team_member_id: 'm2' }, { team_member_id: 'm3' }], p_memo: '12월 구장비', p_bank_name: '하나은행', p_account_no: NO, p_account_holder: '김총무' });
    },
    // 성공하면 목록을 다시 읽는다
    after: async () => answer('from:settlements', 'A', 'resolve', { data: [], error: null }).then(() => answer('from:matches', 'A', 'resolve', { data: [], error: null })),
    result: () => assert.deepEqual(navs, [['goBack']]), kept: () => assert.deepEqual(navs, []),
  },
  {
    name: '송금 표시', Screen: SettlementScreen, role: 'member', state: { current: settlement([share(1), share(2)]) },
    prepare: async (r) => act(async () => button(r, '송금 방법 보기')()),
    label: '송금했어요', kind: 'update:settlement_shares', key: 's1', ok: { data: [{ id: 's1' }], error: null }, done: '팀장에게 송금했다고 알렸어요',
    result: () => assert.deepEqual(useSettlementStore.getState().current.shares.map((x) => x.markedPaid), [true, false]),
    kept: () => assert.equal(useSettlementStore.getState().current.shares[0].markedPaid, false),
  },
  {
    name: '입금 확인', Screen: SettlementScreen, role: 'admin', state: { current: settlement([share(1), share(2, { markedPaid: true })]) },
    label: '팀원2 입금 확인', kind: 'update:settlement_shares', key: 's2', ok: { data: [{ id: 's2' }], error: null }, done: '팀원2님 입금을 확인했어요',
    result: () => assert.deepEqual(useSettlementStore.getState().current.shares.map((x) => x.paid), [false, true]),
    kept: () => assert.equal(useSettlementStore.getState().current.shares[1].paid, false),
  },
  {
    name: '정산 완료', Screen: SettlementScreen, role: 'admin', state: { current: settlement([share(1, { paid: true })]), others: [{ ...settlement([share(2)]), id: 'S2' }] },
    label: '정산 완료', kind: 'update:settlements', key: 'S', ok: { data: [{ id: 'S' }], error: null }, done: '정산을 완료했어요',
    result: () => { const s = useSettlementStore.getState(); assert.deepEqual([s.current.id, s.others.length, s.past.map((x) => x.id)], ['S2', 0, ['S']]); },
    kept: () => assert.equal(useSettlementStore.getState().current.id, 'S'),
  },
  {
    name: '계좌 저장', Screen: SettlementAccountScreen, role: 'admin', state: {},
    prepare: (r) => type(r, '계좌번호', `${NO}-1 가`),
    label: '계좌 저장하고 돌아가기', kind: 'upsert:team_settings', key: '?', ok: { error: null }, done: '계좌를 저장했어요',
    result: () => { assert.equal(useSettlementStore.getState().account.accountNo, `${NO}-1`); assert.deepEqual(navs, [['goBack']]); },
    kept: () => { assert.equal(useSettlementStore.getState().account.accountNo, NO); assert.deepEqual(navs, []); },
  },
];

for (const c of cases) {
  const start = async () => {
    const r = await open(c.Screen, c.role, c.state);
    await c.prepare?.(r);
    return [r, button(r, c.label)];
  };
  // 두 번 누름 + 느린 응답 → 실패 → 다시 눌러 성공
  let [r, press] = await start();
  await twice(press);
  assert.equal(count(c.kind), 1, `${c.name}: 두 번 눌러 요청이 여러 번 감`);
  c.sent?.();
  assert.ok(!shows(r, c.done), `${c.name}: 응답 전에 성공 표시`);
  c.kept();
  await answer(c.kind, c.key, 'resolve', { data: null, error: { message: 'connection reset' } });
  assert.ok(!shows(r, c.done), `${c.name}: 실패했는데 성공 표시`);
  assert.ok(texts(r).some((t) => /못했어요/.test(t)) && !shows(r, 'connection'), `${c.name}: 실패 안내 없음`);
  c.kept();
  if (c.key !== '?' && !c.kind.startsWith('rpc')) { // 권한이 없어 0행이 바뀐 것도 실패다
    await twice(button(r, c.label));
    await answer(c.kind, c.key, 'resolve', { data: [], error: null });
    assert.ok(!shows(r, c.done), `${c.name}: 0행 저장을 성공으로 표시`);
    c.kept();
  }
  await twice(button(r, c.label));
  await answer(c.kind, c.key, 'resolve', c.ok);
  await c.after?.();
  assert.ok(shows(r, c.done), `${c.name}: 성공 안내 없음 — ${texts(r).slice(-3)}`);
  c.result();
  await close(r);

  // 저장 중 팀 전환 → 성공·실패 어느 쪽도 새 팀에 드러나지 않는다
  for (const how of ['성공', '실패']) {
    [r, press] = await start();
    await twice(press);
    await toB();
    assert.ok(!shows(r, NO) && !shows(r, '12월 구장비'), `${c.name}: 전환 뒤 이전 팀 정산이 보임`);
    await answer(c.kind, c.key, 'resolve', how === '성공' ? c.ok : { data: null, error: { message: 'x' } });
    const s = useSettlementStore.getState();
    assert.ok(!shows(r, c.done) && !texts(r).some((t) => /못했어요/.test(t)), `${c.name}: 저장 중 전환(${how}) 안내가 새 팀에 뜸`);
    assert.deepEqual([s.current, s.others, s.past, s.account, navs], [null, [], [], undefined, []], `${c.name}: 저장 중 전환(${how}) 결과가 새 팀에 들어감`);
    await close(r);
  }
}

// 응답을 못 받고 다시 눌렀는데 서버에는 이미 있다 → 새로 만들었다고 하지 않는다
{
  const c = cases[0];
  const r = await open(c.Screen, c.role, c.state);
  await c.prepare(r);
  await twice(button(r, c.label));
  await answer(c.kind, c.key, 'resolve', { data: null, error: { code: '23505', message: 'duplicate key' } });
  await c.after();
  assert.ok(shows(r, '이미 만든 정산이 있어요') && !shows(r, c.done));
  await close(r);
}

// 정산 요청 알림: 저장이 성공한 뒤 한 번만, 낼 사람 중 나(m1)·면제(m4)·대기(m5)를 뺀 사람에게만, 계좌 없이. 결과는 사실대로, 실패해도 정산은 남는다
for (const [reply, say] of [
  [async () => ({ total: 2, pushed: 2 }), '정산을 만들었어요. 2명에게 알림을 보냈어요'],
  [async () => ({ total: 2, pushed: 1 }), '2명 중 1명에게 푸시를 보냈어요'],
  [async () => { throw new Error('offline'); }, '정산은 만들었지만 알림은 보내지 못했어요'],
]) {
  notifyReply.fn = reply;
  const c = cases[0];
  const r = await open(c.Screen, c.role, c.state);
  await c.prepare(r);
  await type(r, '정산 이름', `하나은행 ${NO}`); // 이름 칸에 계좌를 적어도 알림에는 안 나간다
  await twice(button(r, c.label));
  assert.equal(notices.length, 0, '저장 전에 알림이 감');
  await answer(c.kind, c.key, 'resolve', { data: null, error: { message: 'x' } });
  assert.equal(notices.length, 0, '정산 저장이 실패했는데 알림이 감');
  await twice(button(r, c.label));
  await answer(c.kind, c.key, 'resolve', c.ok);
  await c.after();
  await act(async () => { await flush(); });
  assert.equal(notices.length, 1, '알림이 한 번이 아님');
  assert.deepEqual(notices[0], ['A', 'A팀 정산 요청', '12월 19일 경기 회비 33,340원을 보내 주세요', undefined, ['u1', 'u2'], 'Settlement']);
  assert.ok(shows(r, say), `알림 결과 안내 없음 — ${texts(r).slice(-3)}`);
  assert.deepEqual(navs, [['goBack']], '알림 결과와 상관없이 정산은 끝나야 함');
  await close(r);
}

// 알리지 않은 사람의 납부 처리는 한 번 묻고, 예를 눌러야 저장된다
{
  const r = await open(SettlementScreen, 'admin', { current: settlement([share(2)]) });
  await act(async () => button(r, '팀원2 납부 처리')());
  assert.equal(count('update:settlement_shares'), 0);
  await act(async () => void alerts[0].buttons.at(-1).onPress());
  assert.equal(count('update:settlement_shares'), 1);
  await close(r);
}

// 계좌는 팀장과 이번에 낼 팀원에게만. 정산 대상이 아닌 팀원에게는 번호가 없다
for (const [role, shares, seen] of [['member', [share(1), share(2)], true], ['member', [share(2)], false], ['admin', [share(2)], true]]) {
  const r = await open(SettlementScreen, role, { current: settlement(shares) });
  assert.equal(shows(r, NO), seen, `${role} ${shares.length}몫: 계좌 표시`);
  await close(r);
}

// 탭바 숫자: 팀장은 팀 미납 전체, 팀원은 자기가 안 낸 몫만 (진행 중인 정산 모두에서)
{
  const s = (...shares) => ({ current: settlement(shares), others: [settlement([share(1), share(2)])] });
  const cur = s(share(1), share(2, { markedPaid: true }), share(3), share(4, { paid: true }));
  assert.deepEqual([dueCount(cur, true), dueCount(cur, false)], [4, 2]);
  assert.equal(dueCount({ current: settlement([share(1, { markedPaid: true }), share(2)]), others: [] }, false), 0, '보냈다고 알린 팀원에게 숫자가 남음');
  assert.equal(dueCount({ current: null, others: [] }, true), 0);
}

assert.ok(!logged.some((l) => l.includes('987')), '계좌번호가 로그에 남음');
console.log('check-settlement-screen OK');
process.exit(0); // 토스트 타이머를 기다리지 않는다
