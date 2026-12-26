// 정산 화면 점검: node scripts/check-settlement-screen.mjs   (Node 22.15+/24, 네트워크·DB 미접속)
// 실제 정산·정산 만들기·계좌 등록 화면과 store 를 띄우고 서버 응답 시점만 조절한다. 만들기·송금 표시·입금 확인·완료·계좌 저장마다:
//  두 번 누름 = 요청 1회 / 느린 응답 = 끝나기 전 성공 안내 없음(송금 표시와 입금 확인은 줄만 먼저 바뀐다) / 실패 = 성공 표시 없이 그대로, 다시 누르면 됨 / 저장 중 팀 전환 = 새 팀 화면에 안내·자료 없음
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
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const real = useSettlementStore.getState(); // 가짜로 바꾸기 전의 실제 조회

const IDS = ['m1', 'm2', 'm3', 'm4', 'm5'];
const people = IDS.map((id, i) => ({ id, userId: `u${i}`, displayName: `팀원${i + 1}`, role: 'member' }));
const match = { id: 'g1', team_id: 'A', match_date: '2026-12-19T11:00:00Z', status: 'open', location: 'A구장', capacity: 4, match_type: 'intra', votes: IDS.map((id, i) => ({ team_member_id: id, status: 'attend', updated_at: `2026-12-01T10:0${i}:00Z` })) };
const share = (i, extra = {}) => ({ id: `s${i}`, teamMemberId: `m${i}`, guestName: null, name: `팀원${i}`, amount: 25010, exempt: false, markedPaid: false, paid: false, isMe: i === 1, ...extra });
const settlement = (shares) => ({ id: 'S', matchId: 'g1', totalAmount: 100001, perPerson: 25010, surplus: 39, memo: '12월 구장비', bankName: '하나은행', accountNo: NO, accountHolder: '김총무', status: 'open', createdAt: '2026-12-20T00:00:00Z', bookingFee: null, shares });
const account = { bankName: '하나은행', accountNo: NO, accountHolder: '김총무' };
const membership = (id, role) => ({ team: { id, name: `${id}팀` }, membershipId: 'm1', role });

/** 팀 A 상태를 놓고 화면을 연다. 화면이 처음 부르는 조회는 답하지 않고 버린다 */
async function open(Screen, role, state, { params = {}, matches = [match] } = {}) {
  hideToast();
  navs.length = rpcCalls.length = alerts.length = notices.length = 0;
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership('B', role), members: [] });
    useTeamStore.setState({ activeTeam: membership('A', role), members: people });
    useAttendanceStore.setState({ teamId: 'A', matches, loaded: true, error: null, loadMatches: () => new Promise(() => {}) });
    useBookingStore.setState({ loaded: true });
    useSettlementStore.setState({ loaded: true, error: null, current: null, others: [], past: [], pendingMatches: [], skipped: [], account, loadAccount: async () => {}, ...state });
  });
  let r;
  await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(Screen, { navigation: nav, route: { params } }), React.createElement(ToastHost))); });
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
      await act(async () => button(r, '경기 참석자 전원')());
      await act(async () => button(r, '팀원4')()); // 면제 한 명
      await act(async () => button(r, '3명으로 나누기')());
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
    early: () => assert.equal(useSettlementStore.getState().current.shares[0].markedPaid, true),
    kept: () => assert.equal(useSettlementStore.getState().current.shares[0].markedPaid, false),
  },
  {
    name: '입금 확인', Screen: SettlementScreen, role: 'admin', state: { current: settlement([share(1), share(2, { markedPaid: true })]) },
    early: () => assert.equal(useSettlementStore.getState().current.shares[1].paid, true),
    label: '팀원2 입금 확인', kind: 'update:settlement_shares', key: 's2', ok: { data: [{ id: 's2' }], error: null }, done: '팀원2님 입금을 확인했어요',
    result: () => assert.deepEqual(useSettlementStore.getState().current.shares.map((x) => x.paid), [false, true]),
    kept: () => assert.equal(useSettlementStore.getState().current.shares[1].paid, false),
  },
  {
    name: '입금 확인 되돌리기', Screen: SettlementScreen, role: 'admin', state: { current: settlement([share(1, { paid: true }), share(2, { paid: true, markedPaid: true })]) },
    label: '팀원2 입금 확인 되돌리기', ask: true, kind: 'update:settlement_shares', key: 's2', ok: { data: [{ id: 's2' }], error: null }, done: '팀원2님 입금 확인을 되돌렸어요',
    // 저장 전에 정산이 아직 진행 중인지 먼저 묻는다
    first: () => answer('from:settlements', 'S', 'resolve', { data: { status: 'open' }, error: null }),
    result: () => assert.deepEqual(useSettlementStore.getState().current.shares.map((x) => [x.paid, x.markedPaid]), [[true, false], [false, true]]),
    kept: () => assert.equal(useSettlementStore.getState().current.shares[1].paid, true),
  },
  {
    name: '정산 완료', Screen: SettlementScreen, role: 'admin', state: { current: settlement([share(1, { paid: true })]), others: [{ ...settlement([share(2)]), id: 'S2' }] },
    label: '정산 완료', kind: 'update:settlements', key: 'S', ok: { data: [{ id: 'S' }], error: null }, done: '정산이 끝났어요!',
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

/** 버튼 누름. 확인 창이 뜨는 버튼(ask)은 '예'까지 누른다 */
const presser = (r, c) => (c.ask ? () => { button(r, c.label)(); return alerts.pop().buttons.at(-1).onPress(); } : button(r, c.label));
for (const c of cases) {
  const start = async () => {
    const r = await open(c.Screen, c.role, c.state);
    await c.prepare?.(r);
    return [r, presser(r, c)];
  };
  // 두 번 누름 + 느린 응답 → 실패 → 다시 눌러 성공
  let [r, press] = await start();
  await twice(press);
  await c.first?.();
  assert.equal(count(c.kind), 1, `${c.name}: 두 번 눌러 요청이 여러 번 감`);
  c.sent?.();
  assert.ok(!shows(r, c.done), `${c.name}: 응답 전에 성공 표시`);
  (c.early ?? c.kept)();
  await answer(c.kind, c.key, 'resolve', { data: null, error: { message: 'connection reset' } });
  assert.ok(!shows(r, c.done), `${c.name}: 실패했는데 성공 표시`);
  assert.ok(texts(r).some((t) => /못했어요/.test(t)) && !shows(r, 'connection'), `${c.name}: 실패 안내 없음`);
  c.kept();
  if (c.key !== '?' && !c.kind.startsWith('rpc')) { // 권한이 없어 0행이 바뀐 것도 실패다
    await twice(presser(r, c));
    await c.first?.();
    await answer(c.kind, c.key, 'resolve', { data: [], error: null });
    assert.ok(!shows(r, c.done), `${c.name}: 0행 저장을 성공으로 표시`);
    c.kept();
  }
  await twice(presser(r, c));
  await c.first?.();
  await answer(c.kind, c.key, 'resolve', c.ok);
  await c.after?.();
  assert.ok(shows(r, c.done), `${c.name}: 성공 안내 없음 — ${texts(r).slice(-3)}`);
  c.result();
  await close(r);

  // 저장 중 팀 전환 → 성공·실패 어느 쪽도 새 팀에 드러나지 않는다
  for (const how of ['성공', '실패']) {
    [r, press] = await start();
    await twice(press);
    await c.first?.();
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

// 되돌리기: '아니오'면 아무것도 안 보냄 / 그 사이 정산이 끝났으면 저장하지 않고 알림 / 팀원 화면에는 없음
{
  const state = { current: settlement([share(1, { paid: true })]) };
  const r = await open(SettlementScreen, 'admin', state);
  await act(async () => button(r, '팀원1 입금 확인 되돌리기')());
  assert.equal(pending.length, 0, '묻기 전에 요청이 감');
  await act(async () => void alerts[0].buttons.at(-1).onPress());
  await answer('from:settlements', 'S', 'resolve', { data: { status: 'done' }, error: null });
  assert.equal(count('update:settlement_shares'), 0, '끝난 정산을 되돌림');
  assert.ok(shows(r, '이미 끝난 정산이라 되돌릴 수 없어요'));
  await close(r);
  const m = await open(SettlementScreen, 'member', state);
  assert.ok(!shows(m, '되돌리기'), '팀원에게 되돌리기가 보임');
  await close(m);
}

// 계좌는 팀장과 이번에 낼 팀원에게만. 정산 대상이 아닌 팀원에게는 번호가 없다
for (const [role, shares, seen] of [['member', [share(1), share(2)], true], ['member', [share(2)], false], ['admin', [share(2)], true]]) {
  const r = await open(SettlementScreen, role, { current: settlement(shares) });
  if (role === 'admin') await act(async () => button(r, '정산 계좌')()); // 팀장은 계좌 시트에서 본다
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

// 경기 결과(40)의 '이 경기 정산하기'로 연 정산 만들기
{
  const at = (h) => new Date(Date.now() + h * 3600_000).toISOString();
  const g = (id, h, status, more) => ({ ...match, id, match_date: at(h), status, location: `${id}구장`, ...more });
  const other = g('다른', -72, 'completed');
  const wait = [{ matchId: '다른', label: '', attendCount: 5, daysSince: 3 }];
  nav.replace = (...a) => void navs.push(a);
  const go = (m, state = {}, matchId = m.id) => open(SettlementFormScreen, 'admin', { pendingMatches: wait, ...state }, { params: { matchId }, matches: [other, m] });
  // 시작 전에 끝낸 경기는 정산할 경기 목록이 아직 옛것이어도 그 경기로 열리고, 저장까지 간다
  let r = await go(g('이른', 2, 'completed'));
  assert.ok(shows(r, '이른구장') && !shows(r, '정산할 경기가 없어요'), `일찍 끝낸 경기로 열리지 않음 — ${texts(r)}`);
  await type(r, '총 금액 (원)', '100000');
  await twice(button(r, '정산 요청하기'));
  assert.deepEqual(rpcCalls.map((c) => [c.name, c.args.p_match_id, c.args.p_targets.length]), [['create_settlement', '이른', 4]]);
  // 그 사이 다른 팀장이 만들었으면 (23505) 그 정산으로 간다
  await act(async () => useSettlementStore.setState({ load: async () => useSettlementStore.setState({ others: [{ ...settlement([share(1)]), matchId: '이른' }], current: { ...settlement([share(1)]), id: 'X', matchId: '다른' }, pendingMatches: [] }), pick: real.pick }));
  await answer('rpc:create_settlement', '이른', 'resolve', { data: null, error: { code: '23505' } });
  assert.deepEqual([navs, useSettlementStore.getState().current.id], [[['Main', { screen: 'Settlement' }, { pop: true }]], 'S'], '이미 있는 정산으로 가지 않음');
  await close(r);
  // 시작한 경기, 자동 종료(확정 전·후)는 된다. 시작 전이고 안 끝난 경기, 정산 없이 끝낸 경기, 취소된 경기는 안 된다 — 다른 경기로 바꿔 열지도 않는다
  for (const [why, m, state, ok, id] of [
    ['시작한 경기', g('이른', -1, 'open'), {}, true], ['자동 종료 확정 전', g('이른', -5, 'open'), {}, true], ['자동 종료 확정 뒤', g('이른', -5, 'completed'), {}, true],
    ['시작 전', g('이른', 2, 'open'), {}, false], ['투표만 마감', g('이른', 2, 'locked'), {}, false], ['정산 없이 끝냄', g('이른', 2, 'completed'), { skipped: ['이른'] }, false], ['취소된 경기', g('이른', 2, 'completed'), {}, false, '지워짐'],
  ]) {
    r = await go(m, state, id);
    assert.deepEqual([shows(r, '이른구장'), shows(r, '다른구장')], [ok, false], `${why} — ${texts(r)}`);
    if (!ok) assert.ok(shows(r, id ? '경기를 찾을 수 없어요' : '정산할 경기가 없어요'), why);
    await close(r);
  }
  // 이미 정산이 있으면 그 정산으로
  for (const [status, to] of [['open', ['Main', { screen: 'Settlement' }, { pop: true }]], ['done', ['PastSettlements']]]) {
    const mine = { ...settlement([share(1)]), matchId: '이른', status };
    r = await go(g('이른', 2, 'completed'), { current: { ...settlement([share(1)]), id: 'X', matchId: '다른' }, ...(status === 'open' ? { others: [mine] } : { past: [mine] }), pick: real.pick });
    assert.deepEqual([navs, useSettlementStore.getState().current.id], [[to], status === 'open' ? 'S' : 'X'], status);
    await close(r);
  }
  // 참석자 0명: 그 경기로 열리지만 보내지 않는다
  r = await go(g('이른', 2, 'completed', { votes: [] }));
  assert.ok(shows(r, '이른구장') && shows(r, '참석한 팀원이 없어 나눌 수 없어요'));
  await twice(button(r, '정산 요청하기'));
  assert.equal(rpcCalls.length, 0);
  await close(r);
  // 정산을 못 읽었으면 '없음'이 아니라 다시 시도. 읽히면 그대로 이어진다
  let asked = 0;
  r = await go(g('이른', 2, 'completed'), { pendingMatches: [], error: 'network', load: async () => { asked++; useSettlementStore.setState({ error: null }); } });
  assert.ok(shows(r, '불러오지 못했어요') && !shows(r, '정산할 경기가 없어요'), `${texts(r)}`);
  await act(async () => { await button(r, '다시 시도')(); await flush(); });
  assert.ok(asked === 1 && shows(r, '이른구장'));
  await close(r);
  // 일정을 못 읽어 경기를 모르는 것을 취소된 경기라고 하지 않는다
  r = await go(g('이른', 2, 'completed'), {}, '못읽음');
  await act(async () => useAttendanceStore.setState({ error: 'network', loadMatches: async () => { asked++; useAttendanceStore.setState({ error: null, matches: [g('못읽음', 2, 'completed')] }); } }));
  assert.ok(shows(r, '불러오지 못했어요') && !shows(r, '경기를 찾을 수 없어요'), `${texts(r)}`);
  await act(async () => { await button(r, '다시 시도')(); await flush(); });
  assert.ok(asked >= 2 && shows(r, '못읽음구장'));
  await close(r);
}

// 등록한 계좌가 없고 지난 정산 계좌만 있는 팀: 화면이 끝없이 다시 그려지지 않고 그 계좌를 제안한다 (코덱스 묶음 3 검수 2)
for (const old of [{ current: settlement([share(2)]) }, { past: [{ ...settlement([share(2)]), status: 'done' }] }]) {
  const r = await open(SettlementFormScreen, 'admin', { ...cases[0].state, account: null, ...old });
  assert.ok(shows(r, `하나은행 ${NO}`), '지난 정산 계좌를 제안하지 않음');
  await close(r);
}

// 계좌 저장 중 팀을 바꿔도 새 팀 계좌 화면이 열리고 저장된다 — 옛 팀 저장이 성공하든 실패하든 (코덱스 묶음 3 검수 3)
/** 계좌 조회에 답한다. 새 표(team_accounts)가 아직 없는 서버면 팀 설정에서 읽는다 */
const replyAccount = async (team, row) => {
  await act(async () => { await flush(); });
  if (pending.some((p) => p.kind === 'from:team_accounts')) await answer('from:team_accounts', team, 'resolve', { data: null, error: { code: 'PGRST205', message: 'no table' } });
  await answer('from:team_settings', team, 'resolve', { data: row, error: null });
};
const rowB = { team_id: 'B', bank_name: '우리은행', account_no: '111-222-333', account_holder: '박팀장' };
for (const how of ['성공', '실패']) {
  const r = await open(SettlementAccountScreen, 'admin', { loadAccount: real.loadAccount });
  await twice(button(r, '계좌 저장하고 돌아가기'));
  await toB();
  await answer('upsert:team_settings', '?', 'resolve', how === '성공' ? { error: null } : { error: { message: 'x' } });
  await replyAccount('B', rowB);
  assert.ok(shows(r, '우리은행') && !shows(r, NO), `저장(${how}) 중 팀을 바꾸니 새 팀 계좌 화면이 열리지 않음 — ${texts(r)}`);
  await twice(button(r, '계좌 저장하고 돌아가기'));
  assert.equal(count('upsert:team_settings'), 1, '새 팀에서 저장이 막힘');
  await answer('upsert:team_settings', '?', 'resolve', { error: null });
  assert.deepEqual(navs, [['goBack']]);
  await close(r);
}

// 정산 저장 중 팀을 바꿨다가 돌아와도 끝난 경기로 다시 만들 수 없고, 새 팀에서는 그 팀 경기로 만들 수 있다
{
  const r = await open(SettlementFormScreen, 'admin', cases[0].state);
  await cases[0].prepare(r);
  await twice(button(r, '정산 요청하기'));
  await toB();
  await act(async () => {
    useAttendanceStore.setState({ teamId: 'B', matches: [{ ...match, id: 'gB', team_id: 'B', location: 'B구장' }], loaded: true });
    useBookingStore.setState({ loaded: true });
    useSettlementStore.setState({ loaded: true, account, pendingMatches: [{ matchId: 'gB', label: '', attendCount: 5, daysSince: 1 }] });
  });
  assert.ok(shows(r, 'B구장') && !!button(r, '정산 요청하기'), `새 팀 경기가 열리지 않음 — ${texts(r)}`);
  await answer('rpc:create_settlement', 'g1', 'resolve', { data: 'new', error: null });
  await act(async () => { useSettlementStore.setState({ pendingMatches: [] }); });
  assert.ok(shows(r, '정산할 경기가 없어요'), '저장 상태가 새 팀에 남음');
  await close(r);
}

// 조회 범위(코덱스 묶음 3 검수 1 앱 쪽): 팀원은 자기 납부 행과, 진행 중이고 자기가 낼 정산의 계좌만 묻는다. 계좌 표가 생기기 전·후 서버 모두에서 된다
const raw = (id, status, shares) => ({ id, match_id: `g-${id}`, total_amount: 100001, per_person: 25010, surplus: 39, memo: id, status, created_at: '2026-12-20T00:00:00Z', settlement_shares: shares.map((i) => ({ id: `${id}-${i}`, team_member_id: `m${i}`, guest_name: null, amount: 25010, exempt: false, marked_paid_at: null, confirmed_at: null })) });
const bankRow = { bank_name: '하나은행', account_no: NO, account_holder: '김총무' };
for (const role of ['member', 'admin']) {
  for (const after of [false, true]) {
    const r = await open(SettlementScreen, role, { load: real.load, loaded: false });
    await act(async () => void useSettlementStore.getState().load('A', 'm1'));
    const q = await take('from:settlements', 'A');
    const mine = role === 'member';
    assert.equal(q.asked.filters['settlement_shares.team_member_id'], mine ? 'm1' : undefined, '팀원이 남의 납부 행을 물음');
    if (mine) assert.ok(!/\*|account|bank/.test(q.asked.cols), '팀원이 정산 목록에서 계좌를 물음');
    // 팀장: 옛 서버는 정산 행에 계좌가 있고, 새 서버는 비어 있다
    const rows = [raw('S1', 'open', mine ? [1] : [1, 2, 3, 4]), raw('S2', 'open', mine ? [] : [2]), raw('S3', 'done', [1]), raw('S4', 'done', [1])];
    await act(async () => { q.resolve({ data: rows.map((s) => (mine || after ? s : { ...s, ...bankRow })), error: null }); await flush(); });
    if (mine || after) {
      const a = await take('from:settlement_accounts', '?');
      assert.equal(a.asked.filters.settlement_id, mine ? 'S1' : 'S1,S2,S3', '필요 없는 정산의 계좌를 물음');
      await act(async () => { a.resolve(after ? { data: [{ id: 'S1', ...bankRow }], error: null } : { data: null, error: { code: 'PGRST205', message: 'no table' } }); await flush(); });
      if (!after) await answer('from:settlements', 'S1', 'resolve', { data: [{ id: 'S1', ...bankRow }], error: null });
    }
    if (mine) assert.equal(count('from:matches'), 0, '팀원이 정산 안 한 경기를 물음');
    else await answer('from:matches', 'A', 'resolve', { data: [], error: null });
    const s = useSettlementStore.getState();
    assert.deepEqual([s.current.id, s.current.accountNo, s.others.map((x) => x.id), s.past.length, s.error], ['S1', NO, ['S2'], 2, null], `${role} ${after ? '적용 뒤' : '적용 전'}`);
    assert.ok(shows(r, '하나은행'), '계좌가 화면에 없음');
    if (mine) assert.ok(shows(r, '참석자 4명') && shows(r, '내가 낼 금액 없음'), `팀원 화면 인원·몫 — ${texts(r)}`);
    await close(r);
  }
}

// 올림으로 더 모이는 돈: 다를 때만 짧게 알리고, 차이가 0이면 숨긴다 (코덱스 묶음 3 검수 4)
for (const role of ['admin', 'member']) {
  for (const more of [true, false]) {
    const s = settlement([1, 2, 3, 4].map((i) => share(i, more ? {} : { amount: 25000 })));
    const r = await open(SettlementScreen, role, { current: more ? s : { ...s, totalAmount: 100000, perPerson: 25000, surplus: 0 } });
    assert.equal(texts(r).join('').includes(more ? '10원 단위로 올려 39원이 더 모여요' : '더 모여요'), more, `${role}: 차이 ${more ? 39 : 0}원`);
    await close(r);
  }
}

assert.ok(!logged.some((l) => l.includes('987')), '계좌번호가 로그에 남음');
console.log('check-settlement-screen OK');
process.exit(0); // 토스트 타이머를 기다리지 않는다
