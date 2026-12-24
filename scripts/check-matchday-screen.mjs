// 경기 당일 화면(38~44) 점검: node scripts/check-matchday-screen.mjs   (네트워크·DB·소리 미사용)
// 타이머를 시작하지 않는다: '경기 시작'·'쿼터 시작'·'경기 재개'·'기록 이어가기'는 누르지 않고, 화면이 스스로 시작하지 않는지만 본다.
import assert from 'node:assert/strict';
import { React, act, alerts, button, create, flush, nav, navs, pending, shows, storage, texts } from './screen-harness.mjs';

globalThis.require = () => 1; // useTimer 의 소리 파일 — 플레이어도 가짜라 소리가 나면 오류로 멈춘다
nav.isFocused = () => true;
const { ToastHost } = await import('../src/components/Toast.tsx');
const { MatchdayScreen } = await import('../src/features/matchday/screens/MatchdayScreen.tsx');
const { MatchDetailScreen } = await import('../src/features/attendance/screens/MatchDetailScreen.tsx');
const { useMatchdayStore } = await import('../src/features/matchday/stores/matchdayStore.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
const { useAssignmentStore } = await import('../src/features/assignment/stores/assignmentStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { clockKey, useTimerStore } = await import('../src/features/timer/timerStore.ts');

const HOUR = 3600_000;
const noop = async () => {};
const membership = (id, role) => ({ team: { id, name: `${id}팀` }, membershipId: 'm1', role });
const members = [1, 2, 3, 4].map((i) => ({ id: `m${i}`, userId: `u${i}`, displayName: `선수${i}`, role: i === 1 ? 'admin' : 'member', skillTag: null, position: null, avatarUrl: null }));
const matchAt = (hours, more = {}) => ({ id: 'g1', team_id: 'A', match_date: new Date(Date.now() + hours * HOUR).toISOString(), location: '구장', address: null, latitude: null, longitude: null, match_type: 'internal', opponent_name: null, status: 'open', quarter_minutes: 10, team_count: 2, capacity: 10, vote_deadline: null, venue_id: null, location_pending: false,
  votes: members.map((m, i) => ({ id: `v${i}`, match_id: 'g1', team_member_id: m.id, status: 'attend', created_at: '2026-12-20T00:00:00Z', responded_at: '2026-12-20T00:00:00Z' })), ...more });
const goal = (n, side, scorer) => ({ id: `go${n}`, match_id: 'g1', quarter: 1, side, scorer_id: scorer, assist_id: null, created_at: `2026-12-20T00:00:0${n}Z` });
const added = [], removed = [], statuses = [];
let finishOk = true;

async function open(role, { match = matchAt(-0.3), goals = [goal(1, 'A', 'm1')], rec = {}, Screen = MatchdayScreen, clock } = {}) {
  storage.clear();
  const key = clockKey('A', 'g1');
  if (clock) storage.set(key, JSON.stringify(clock));
  // 앱을 다시 켠 것처럼 — 타이머를 기기에서 새로 읽는다
  const saved = clock && (await import('../src/features/timer/clock.ts')).parseClock(JSON.stringify(clock));
  await act(async () => {
    useTeamStore.setState({ activeTeam: membership('Z', role), members: [] });
    useTeamStore.setState({ memberships: [membership('A', role)], activeTeam: membership('A', role), members, loadMembers: noop });
    useAttendanceStore.setState({ teamId: 'A', matches: match ? [match] : [], loaded: true, error: null, loadMatches: noop,
      updateMatchStatus: async (id, status) => { statuses.push([id, status]); await flush(); if (!finishOk) { useAttendanceStore.setState({ error: '네트워크를 확인하고 다시 시도해 주세요.' }); return false; } useAttendanceStore.setState((s) => ({ matches: s.matches.map((m) => ({ ...m, status })) })); return true; } });
    useBookingStore.setState({ loaded: true });
    useAnnouncementsStore.setState({ loaded: true });
    useAssignmentStore.setState({ loaded: true, error: null, loadAssignments: noop, assignments: members.map((m, i) => ({ id: `a${i}`, match_id: 'g1', team_member_id: m.id, group_label: 'AB'[i % 2] })) });
    useSettlementStore.setState({ load: noop, current: null, others: [], past: [] });
    useTimerStore.setState({ load: noop, clocks: { [key]: saved ? { ...saved, left: 300_000, endAt: null } : null }, interrupted: { [key]: saved || undefined } });
    useMatchdayStore.setState({ teamId: 'A', matchId: 'g1', available: true, goals, quarters: [], checkins: [], mvpVotes: [], unlisted: {}, memberRecords: [], pending: 0, stuck: 0, unsent: [], noTables: false, stuckElsewhere: 0, device: 'saved', error: null,
      load: async () => true, retry: noop, discard: async (id) => useMatchdayStore.setState((s) => ({ unsent: s.unsent.filter((u) => u.id !== id), goals: s.goals.filter((g) => g.id !== id) })), addGoal: async (g) => void added.push(g), removeGoal: async (id) => void removed.push(id), endQuarter: noop, ...rec });
  });
  navs.length = alerts.length = added.length = removed.length = statuses.length = 0;
  finishOk = true;
  let r;
  await act(async () => { r = create(React.createElement(Screen, { navigation: nav, route: { params: { matchId: 'g1' } } })); });
  await act(async () => { await flush(); });
  pending.length = 0;
  return r;
}
const press = (r, label, times = 1) => act(async () => { const go = button(r, label); for (let i = 0; i < times; i++) void go(); await flush(); await flush(); });
const has = (r, label) => r.root.findAll((n) => n.type === 'Pressable' && (n.props.accessibilityLabel === label || texts({ root: n }).join('').includes(label))).length > 0;
const all = (r) => texts(r).join(' ');
const stopped = () => assert.ok(Object.values(useTimerStore.getState().clocks).every((c) => !c || c.endAt == null), '타이머가 저절로 갔음');
const close = (r) => act(async () => r.unmount());
let bad = 0;
const check = async (name, f) => { try { await f(); console.log('  OK  ', name); } catch (e) { bad++; console.log('  FAIL', name, '\n      ', e.message.split('\n').slice(0, 5).join('\n       ')); } };

const RECORD = ['득점 추가', '득점 취소', '경기 종료', '경기 재개', '쿼터 시작', '쿼터 종료', '시간 조정', '팀 편성', '경기 시작', '타이머 없이', '다시 섞기', '팀 추가', '지우기', '점수 수정', '결과 확정'];
await check('41 팀원 — 기록 버튼이 하나도 없고 실력이 보이지 않으며, 점수가 바뀌면 바로 보인다', async () => {
  const r = await open('member');
  for (const b of RECORD) assert.ok(!has(r, b), `팀원에게 '${b}' 버튼이 보임`);
  assert.ok(!shows(r, '실력')); assert.ok(shows(r, 'LIVE'));
  assert.ok(shows(r, '선수1 득점') && !shows(r, '선수2 득점'));
  await act(async () => useMatchdayStore.setState((s) => ({ goals: [...s.goals, goal(2, 'B', 'm2')] })));
  assert.ok(shows(r, '선수2 득점'));
  stopped(); await close(r);
});
await check('41 팀원 — 기록을 아직 못 읽었으면 0 : 0 으로 보이지 않는다', async () => {
  const r = await open('member', { goals: [], rec: { available: null } });
  assert.ok(!shows(r, 'LIVE'));
  await close(r);
});
await check('39 팀장 — 화면이 열려도 타이머는 멈춰 있고, 득점을 여러 번 눌러도 한 골만', async () => {
  const r = await open('admin');
  stopped();
  await press(r, 'A팀 득점 추가');
  await press(r, '선수1 득점', 4);
  assert.ok(added.length <= 1, `${added.length}골`);
  if (added.length === 0) await press(r, '도움 없음', 3);
  assert.equal(added.length, 1); assert.deepEqual(added[0], { side: 'A', scorerId: 'm1', assistId: null, quarter: 1 });
  await press(r, 'B팀 득점 추가');
  await press(r, '점수만 기록', 3);
  assert.equal(added.length, 2); assert.equal(added[1].scorerId, null);
  await close(r);
});
await check('39 득점 취소 — 확인을 거쳐야 지운다', async () => {
  const r = await open('admin');
  await press(r, '득점 취소');
  assert.equal(removed.length, 0); assert.equal(alerts.length, 1);
  await act(async () => alerts[0].buttons.at(-1).onPress());
  assert.deepEqual(removed, ['go1']);
  await close(r);
});
await check('39 기록 중 팀장이 아니게 됨 — 열어 둔 시트와 기록 버튼이 사라진다', async () => {
  const r = await open('admin');
  await press(r, '경기 종료');
  assert.ok(shows(r, '경기를 종료할까요?'));
  await act(async () => useTeamStore.setState({ activeTeam: membership('A', 'member') }));
  assert.ok(!shows(r, '경기를 종료할까요?'));
  for (const b of RECORD) assert.ok(!has(r, b), `'${b}' 버튼이 남음`);
  assert.equal(statuses.length, 0);
  await close(r);
});
await check('39 기록 중 팀 전환 — 이전 팀 점수와 시트가 남지 않는다', async () => {
  const r = await open('admin');
  await press(r, 'A팀 득점 추가');
  await act(async () => { useTeamStore.setState({ activeTeam: membership('B', 'admin') }); await flush(); });
  assert.ok(!shows(r, '선수1 득점') && !shows(r, '누가 넣었나요?'), all(r));
  assert.equal(added.length, 0);
  await close(r);
});
await check('40 종료 — 확인 뒤 한 번만 저장, 실패하면 그대로, 끝나면 이 경기 정산으로', async () => {
  const r = await open('admin');
  await press(r, '경기 종료');
  assert.equal(statuses.length, 0, '확인 전에 끝냄'); assert.ok(shows(r, '다시 경기 중으로 돌릴 수 없어요'));
  finishOk = false;
  await press(r, '결과 확정', 2);
  assert.equal(statuses.length, 1); assert.ok(shows(r, '네트워크를 확인') && shows(r, '경기를 종료할까요?'));
  finishOk = true;
  await press(r, '결과 확정', 2);
  assert.deepEqual(statuses, [['g1', 'completed'], ['g1', 'completed']]);
  assert.ok(shows(r, 'FULL TIME') && !shows(r, '경기를 종료할까요?'));
  await press(r, '이 경기 정산하기');
  assert.deepEqual(navs.at(-1), ['SettlementForm', { matchId: 'g1' }]);
  stopped(); await close(r);
});
await check('40 종료 결과 음성 — 타이머를 쓴 기기에서, 저장된 뒤 한 번만. 말하기는 가짜 함수이고 타이머는 멈춘 채다', async () => {
  const { device, useVoice } = await import('../src/features/timer/voice.ts');
  const said = [];
  Object.assign(device, { korean: async () => true, speak: (text, done) => { said.push(text); done(); }, stop() {}, awake: async () => {} });
  useVoice.setState({ korean: true });
  for (const [used, want] of [[true, ['경기 종료, A팀 1점, B팀 0점. A팀 승리입니다.']], [false, []]]) {
    const r = await open('admin');
    if (used) await act(async () => useTimerStore.setState({ clocks: { [clockKey('A', 'g1')]: { quarter: 1, minutes: 10, left: 300, endAt: null } } }));
    finishOk = false;
    await press(r, '경기 종료'); await press(r, '결과 확정');
    assert.deepEqual(said, [], '저장에 실패했는데 말함');
    finishOk = true;
    await press(r, '결과 확정', 2);
    assert.deepEqual(said, want);
    said.length = 0; stopped(); await close(r);
  }
});
await check('40 시작 전에 끝낸 경기 — 정산이 있으면 그 정산을 펼치고, 끝난 정산이면 지난 정산으로. 기록 표가 없는 서버도 같다', async () => {
  const dues = (id, matchId, status) => ({ id, matchId, status, shares: [] });
  for (const role of ['admin', 'member']) for (const [status, to] of [['open', ['Settlement']], ['done', ['PastSettlements']]]) {
    const r = await open(role, { match: { ...matchAt(0.05), status: 'completed' }, rec: { noTables: true, available: false } });
    await act(async () => useSettlementStore.setState({ current: dues('X', 'zz', 'open'), others: status === 'open' ? [dues('S', 'g1', 'open')] : [], past: status === 'done' ? [dues('S', 'g1', 'done')] : [] }));
    await press(r, '정산 보기');
    assert.deepEqual([navs.at(-1), useSettlementStore.getState().current.id], [to, status === 'open' ? 'S' : 'X']);
    stopped(); await close(r);
  }
  const r = await open('admin', { match: { ...matchAt(0.05), status: 'completed' }, rec: { noTables: true, available: false } });
  await press(r, '이 경기 정산하기');
  assert.deepEqual(navs.at(-1), ['SettlementForm', { matchId: 'g1' }]);
  await close(r);
});
const stuckGoal = { id: 'go2', goal: goal(2, 'B', 'm2'), remove: false, stuck: true, reason: '팀장만 기록할 수 있어요' };
for (const [name, match, openSheet] of [['40 종료', undefined, '경기 종료'], ['42 자동 종료 뒤 확정', matchAt(-4.5), '결과 확정하기']])
  await check(`${name} — 서버가 거절한 골이 점수에 남아 있으면 확정하지 않고, 무엇을 정리할지 보여 준다`, async () => {
    const r = await open('admin', { ...(match && { match }), goals: [goal(1, 'A', 'm1'), goal(2, 'B', 'm2')], rec: { stuck: 1, unsent: [stuckGoal] } });
    await press(r, openSheet);
    assert.ok(!has(r, '결과 확정') || match, '정리 전에 확정 버튼이 보임');
    assert.ok(shows(r, '서버가 받지 않은 골') && shows(r, '팀장만 기록할 수 있어요') && has(r, '다시 올리기'), all(r));
    assert.equal(statuses.length, 0);
    await press(r, '거절된 선수2 득점 지우기'); await act(async () => alerts.at(-1).buttons.at(-1).onPress());
    await act(async () => { await button(r, '결과 확정')(); await flush(); });
    assert.deepEqual(statuses, [['g1', 'completed']]);
    await close(r);
  });
await check('43 이대로 경기 종료 — 거절된 골이 있으면 여기서도 확정하지 않는다', async () => {
  const r = await open('admin', { rec: { stuck: 1, unsent: [stuckGoal] }, clock: { quarter: 1, minutes: 10, left: 400_000, endAt: null } });
  await press(r, '이대로 경기 종료');
  assert.ok(shows(r, '서버가 받지 않은 골') && !has(r, '결과 확정')); assert.equal(statuses.length, 0);
  await close(r);
});
await check('40 종료 — 확정 직전에 서버 점수를 다시 읽는다: 못 읽으면 멈추고, 점수가 달라졌으면 다시 묻는다', async () => {
  let read = async () => false;
  const r = await open('admin', { rec: { load: () => read() } });
  await press(r, '경기 종료'); await press(r, '결과 확정');
  assert.equal(statuses.length, 0); assert.ok(shows(r, '서버에 저장된 점수를 확인하지 못했어요'), all(r));
  read = async () => { useMatchdayStore.setState({ goals: [goal(1, 'A', 'm1'), goal(2, 'B', 'm2')] }); return true; };
  await press(r, '결과 확정');
  assert.equal(statuses.length, 0); assert.ok(shows(r, '점수가 바뀌었어요'), all(r));
  await press(r, '결과 확정');
  assert.equal(statuses.length, 1);
  await close(r);
});
await check('40 종료 — 확인하는 사이 새로 거절되면 확정하지 않는다', async () => {
  const r = await open('admin');
  await press(r, '경기 종료');
  await act(async () => useMatchdayStore.setState({ load: async () => (useMatchdayStore.setState({ unsent: [{ ...stuckGoal, id: 'go1', goal: goal(1, 'A', 'm1') }], stuck: 1 }), true) }));
  await press(r, '결과 확정');
  assert.equal(statuses.length, 0); assert.ok(shows(r, '서버가 받지 않은 골'));
  await close(r);
});
await check('40 종료 — 기록 저장 공간이 없는 서버에서는 점수가 이 기기에만 남는다고 알리고 끝낼 수 있다', async () => {
  const r = await open('admin', { rec: { available: false, noTables: true, pending: 1, unsent: [{ ...stuckGoal, stuck: false }], load: async () => false } });
  await press(r, '경기 종료');
  assert.ok(shows(r, '점수는 이 기기에만 남아요'), all(r));
  await press(r, '결과 확정');
  assert.equal(statuses.length, 1);
  await close(r);
});
// 자동 종료는 시계를 돌리지 않고 경기 시각을 4시간 반 전으로 바꾼 예시로 만든다
const autoEnd = (...more) => act(async () => { useAttendanceStore.setState({ matches: [matchAt(-4.5), ...more] }); await flush(); });
await check('자동 종료 — 득점자를 고르던 중이면 창이 남고, 고른 대로 그 경기 그 쿼터에 기록된다', async () => {
  const r = await open('admin');
  await press(r, 'A팀 득점 추가');
  await autoEnd();
  assert.ok(shows(r, '누가 넣었나요?') && shows(r, '그사이 경기가 끝났어요'), all(r));
  await press(r, '선수1 득점'); await press(r, '도움 없음', 3);
  assert.deepEqual(added, [{ side: 'A', scorerId: 'm1', assistId: null, quarter: 1 }]);
  assert.equal(statuses.length, 0); stopped(); await close(r);
});
await check('자동 종료 — 도움을 고르던 중에도 고른 득점자가 남고, 같은 날 다음 경기로 넘어가지 않는다', async () => {
  const r = await open('admin');
  await press(r, 'A팀 득점 추가'); await press(r, '선수1 득점');
  await autoEnd({ ...matchAt(1), id: 'g2' });
  assert.ok(shows(r, '선수1 득점 · 도움을 준 선수를 고르세요'), all(r));
  await press(r, '선수3 도움');
  assert.deepEqual(added, [{ side: 'A', scorerId: 'm1', assistId: 'm3', quarter: 1 }]);
  await close(r);
});
await check('쿼터 종료와 겹침 — 다른 기기가 쿼터를 넘겨도 고르던 골은 연 때의 쿼터에 들어간다', async () => {
  const r = await open('admin');
  await press(r, 'A팀 득점 추가');
  await act(async () => useMatchdayStore.setState({ quarters: [{ match_id: 'g1', quarter: 1, ended_at: '2026-12-20T00:10:00Z' }] }));
  assert.ok(shows(r, '1쿼터에 기록돼요'), all(r));
  await press(r, '점수만 기록');
  assert.equal(added[0]?.quarter, 1);
  await close(r);
});
await check('점수 수정과 겹침 — 자동 종료된 경기를 고치던 중 다른 기기가 확정해도 고르던 창이 남는다', async () => {
  const r = await open('admin', { match: matchAt(-4.5) });
  await press(r, '점수 수정'); await press(r, 'B팀 득점 추가');
  await act(async () => { useAttendanceStore.setState({ matches: [matchAt(-4.5, { status: 'completed' })] }); await flush(); });
  assert.ok(shows(r, '누가 넣었나요?'));
  await press(r, '선수2 득점'); await press(r, '도움 없음');
  assert.equal(added.length, 1);
  await close(r);
});
await check('고르던 중 팀장이 아니게 됨 — 창을 닫고 기록하지 않았다고 알린다', async () => {
  const r = await open('admin');
  await press(r, 'A팀 득점 추가'); await press(r, '선수1 득점');
  await act(async () => { useTeamStore.setState({ activeTeam: membership('A', 'member') }); await flush(); });
  assert.ok(!shows(r, '도움을 준 선수')); assert.equal(added.length, 0);
  let host; await act(async () => { host = create(React.createElement(ToastHost)); });
  assert.ok(shows(host, '고르던 골은 기록하지 않았어요'), all(host)); await close(host);
  await close(r);
});
await check('자책골 — 저장되지 않는 구분을 저장되는 것처럼 말하지 않는다', async () => {
  const r = await open('admin');
  await press(r, 'A팀 득점 추가');
  assert.ok(shows(r, '자책골이라는 표시는 남지 않아요'), all(r));
  await close(r);
});
await check('40 팀원 — 결과는 보이고 정산하기·점수 수정은 없다', async () => {
  const r = await open('member', { match: matchAt(-2, { status: 'completed' }) });
  assert.ok(shows(r, 'FULL TIME'));
  for (const b of ['정산하기', '점수 수정', '결과 확정']) assert.ok(!has(r, b), b);
  await close(r);
});
await check('42 자동 종료 — 앱이 서버 상태를 바꾸지 않고, 기록은 그대로 보인다', async () => {
  const r = await open('admin', { match: matchAt(-4.5) });
  assert.ok(shows(r, '자동으로 끝났어요') && shows(r, '선수1 득점') && has(r, '결과 확정하기'));
  assert.equal(statuses.length, 0);
  await close(r);
});
await check('43 복구 — 가던 타이머도 멈춘 채 묻고, 무엇이 합쳐지고 버려지는지 적는다. 닫아도 점수는 그대로', async () => {
  const r = await open('admin', { rec: { pending: 1 }, clock: { quarter: 1, minutes: 10, left: 400_000, endAt: Date.now() + 300_000 } });
  assert.ok(shows(r, '기록이 중단됐어요'), all(r)); stopped();
  const t = texts(r).join('');
  assert.match(t, /이 기기에만 있던 기록 1건은 연결되면 서버 기록에 더해요/); assert.match(t, /고르던 중에 꺼졌다면 그 골은 저장되지 않았어요/); assert.match(t, /각각 눌렀다면 둘 다 남아요/);
  await press(r, '이대로 경기 종료');
  assert.ok(shows(r, '경기를 종료할까요?') && !shows(r, '기록이 중단됐어요')); assert.equal(statuses.length, 0);
  assert.ok(shows(r, '선수1 득점')); stopped();
  await close(r);
});
await check('38 시작 전 — 저절로 시작하지 않고, 타이머 없이도 기록 화면으로 간다', async () => {
  const r = await open('admin', { goals: [] });
  assert.ok(has(r, '경기 시작')); stopped();
  await press(r, '타이머 없이 기록하기');
  assert.ok(has(r, 'A팀 득점 추가')); stopped();
  await close(r);
});
await check('44 경기 없는 날 — 가짜 경기를 보이지 않는다', async () => {
  const r = await open('member', { match: null });
  assert.ok(shows(r, '예정된 경기가 없어요') && !has(r, '경기 만들기'));
  await close(r);
});
await check('경기 상세 — 진행 중이면 그 경기로 돌아가는 버튼이 있다', async () => {
  const r = await open('member', { Screen: MatchDetailScreen });
  await press(r, '진행 중인 경기로 돌아가기');
  assert.deepEqual(navs.at(-1), ['Main', { screen: 'Matchday', params: { matchId: 'g1' } }]);
  await close(r);
});
console.log(bad ? `check-matchday-screen FAIL ${bad}` : 'check-matchday-screen OK');
process.exit(bad ? 1 : 0);
