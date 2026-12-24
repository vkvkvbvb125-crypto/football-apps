// 팀 관리(82)·모집(83)·가입 신청(84)·비용(85·86) 화면 점검: node scripts/check-club-screens.mjs   (네트워크·DB 미접속)
// 팀원이 열거나 권한을 잃으면 관리 내용이 없다 / 서버가 없는 동안 '등록'·'승인'이 된 것처럼 보이지 않는다 / 두 번 눌러도 한 번 / 팀을 바꾸면 이전 팀 결과가 뜨지 않는다.
import assert from 'node:assert/strict';
import { React, act, alerts, button, create, flush, nav, navs, pending, rpcCalls, shows, take, texts } from './screen-harness.mjs';

const { ClubScreen } = await import('../src/features/team/screens/ClubScreen.tsx');
const { CostsScreen } = await import('../src/features/settlement/screens/CostsScreen.tsx');
const { HiringScreen } = await import('../src/features/recruit/HiringScreen.tsx');
const { ApplicationsScreen } = await import('../src/features/recruit/ApplicationsScreen.tsx');
const { recruiting, recruitMessage } = await import('../src/features/recruit/recruitService.ts');
const { ToastHost, hideToast } = await import('../src/components/Toast.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { dueCount, useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');

const real = { ...recruiting };
const membership = (id, role) => ({ team: { id, name: `${id}팀`, invite_code: role === 'admin' ? `CODE-${id}` : undefined, home_place_name: '서울 송파구', sport: 'futsal' }, membershipId: 'm1', role });
const switchTo = (id, role) => act(async () => { const m = membership(id, role); useTeamStore.setState({ memberships: [m], activeTeam: m }); await flush(); });
async function open(Screen, role) {
  hideToast();
  await switchTo('Z', role);
  await switchTo('A', role);
  await act(async () => useAttendanceStore.setState({ matches: [], loaded: true, error: null })); // 일정을 읽은 뒤의 모습
  navs.length = alerts.length = pending.length = rpcCalls.length = 0;
  let r;
  await act(async () => { r = create(React.createElement(React.Fragment, null, React.createElement(Screen, { navigation: nav, route: { params: {} } }), React.createElement(ToastHost))); await flush(); });
  return r;
}
const close = (r) => act(async () => { r.unmount(); await flush(); });
const press = (r, label, times = 1) => act(async () => { const go = button(r, label); for (let i = 0; i < times; i++) void go(); await flush(); });
const has = (r, label) => r.root.findAll((n) => n.type === 'Pressable' && (n.props.accessibilityLabel === label || texts({ root: n }).includes(label))).length > 0;
const type = (r, label, text) => act(async () => r.root.findAll((n) => n.type === 'TextInput' && n.props.accessibilityLabel === label).at(-1).props.onChangeText(text));
const settle = () => act(async () => { for (let i = 0; i < 6; i++) await flush(); });
const asked = () => pending.map((p) => `${p.kind} ${p.asked?.cols ?? ''}`).join('\n');

// ── 권한: 팀원이 열면 관리 내용이 없고 남의 납부·계좌·구장비를 묻지 않는다. 보던 중 팀장이 아니게 되면 바로 닫힌다 ──
const secret = { [ClubScreen.name]: '팀 운영', [CostsScreen.name]: '정산 보기', [HiringScreen.name]: '모집 제목', [ApplicationsScreen.name]: '초대 코드 보내기' };
const seen = (r, text) => shows(r, text) || r.root.findAll((n) => n.props?.accessibilityLabel === text).length > 0;
for (const Screen of [ClubScreen, CostsScreen, HiringScreen, ApplicationsScreen]) {
  let r = await open(Screen, 'member');
  await settle();
  assert.ok(!seen(r, secret[Screen.name]), `${Screen.name}: 팀원에게 관리 화면이 보임`);
  assert.ok(!/account_no|settlement_accounts|match_bookings|marked_paid_at, confirmed_at \), guest/.test(asked()), `${Screen.name}: 팀원이 계좌·구장비를 물음\n${asked()}`);
  await close(r);
  r = await open(Screen, 'admin');
  assert.ok(seen(r, secret[Screen.name]), `${Screen.name}: 팀장 화면이 안 열림 — ${texts(r)}`);
  await switchTo('A', 'member');
  assert.ok(!seen(r, secret[Screen.name]), `${Screen.name}: 팀장이 아닌데 화면이 남음`);
  await close(r);
}

// ── 서버가 없는 동안 ──
assert.equal(real.ready, false);
{
  let r = await open(ClubScreen, 'admin');
  assert.ok(has(r, '팀원 모집') && !has(r, '가입 신청'), '늘 빈 가입 신청 입구가 보임');
  await press(r, '팀 정보');
  assert.deepEqual(navs.at(-1), ['Team']);
  await close(r);

  r = await open(ApplicationsScreen, 'admin');
  assert.ok(shows(r, '아직 받을 수 없어요') && !has(r, '승인'));
  await close(r);

  r = await open(HiringScreen, 'admin');
  assert.ok(!texts(r).some((t) => /등록|올렸/.test(t)) && shows(r, '준비 중이에요') && shows(r, '연락 방법은 소개에') && !shows(r, '승인 없이 바로 팀원'), '앱에 등록되는 것처럼 보임');
  await press(r, '모집 글 보내기');
  assert.ok(shows(r, '모집 제목을 적어 주세요') && pending.every((p) => p.kind !== 'share'), '빈 글을 보냄');
  await type(r, '모집 제목', ' 함께 뛰어요 ');
  await press(r, '모집 글 보내기', 2);
  let q = await take('share', '창');
  assert.ok(!pending.some((p) => p.kind === 'share'), '두 번 눌러 창이 두 번 열림');
  assert.match(q.row.message, /함께 뛰어요[\s\S]*A팀 · 서울 송파구/);
  assert.ok(!/CODE-A|참여하기|http/.test(q.row.message), '켜지 않았는데 초대 링크가 들어감');
  await act(async () => { q.reject(new Error('native')); await flush(); });
  assert.ok(shows(r, '보내기 창을 열지 못했어요') && !shows(r, 'native'));
  await act(async () => { r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'switch').at(-1).props.onPress?.() ?? r.root.findAll((n) => n.props?.onValueChange).at(-1)?.props.onValueChange(true); });
  assert.ok(shows(r, '승인 없이 바로 팀원') && !shows(r, '연락 방법은 소개에'));
  await press(r, '모집 글 보내기');
  q = await take('share', '창');
  assert.match(q.row.message, /참여하기: \S*CODE-A/);
  await act(async () => { q.resolve({ action: 'sharedAction' }); await flush(); });
  assert.deepEqual([navs, rpcCalls], [[], []], '보내기만 했는데 화면을 떠나거나 서버에 씀');
  assert.ok(!texts(r).some((t) => /올렸어요|등록했/.test(t)));
  await switchTo('B', 'admin');
  assert.ok(!shows(r, 'A팀') && r.root.findAll((n) => n.type === 'TextInput' && n.props.accessibilityLabel === '모집 제목').at(-1).props.value === '', '이전 팀 글이 새 팀에 남음');
  assert.ok(shows(r, '연락 방법은 소개에'), '팀을 바꿨는데 링크가 켜져 있음');
  await close(r);
  r = await open(HiringScreen, 'admin');
  assert.ok(shows(r, '연락 방법은 소개에'), '다시 열었는데 링크가 켜져 있음');
  await close(r);
}
assert.ok(!/undefined|null|false/.test(recruitMessage('팀', { region: '서울', position: '전체', title: '제목', intro: '' }, null)));

// ── 서버가 생기면: 승인·거절은 한 번, 다른 팀장이 먼저 처리했으면 그렇게 말한다 ──
{
  const calls = [];
  Object.assign(recruiting, { ready: true, requests: async (t) => (calls.push(['requests', t]), [{ id: 'r1', name: '김서진', note: '주말', position: 'FW' }, { id: 'r2', name: '박지호', note: null, position: null }]), decide: (id, ok) => (calls.push(['decide', id, ok]), new Promise((resolve, reject) => pending.push({ kind: 'decide', key: id, resolve, reject }))) });
  const reply = async (id, how, v) => { const q = await take('decide', id); await act(async () => { q[how](v); for (let i = 0; i < 4; i++) await flush(); }); };
  const decided = () => calls.filter((c) => c[0] === 'decide').length;
  let r = await open(ApplicationsScreen, 'admin');
  await settle();
  assert.ok(shows(r, '검토 대기 2명'));
  await press(r, '김서진 승인', 2);
  assert.equal(decided(), 1, '두 번 눌러 승인이 두 번 감');
  assert.ok(!shows(r, '팀원이 됐어요'), '응답 전에 성공 표시');
  await reply('r1', 'reject', new Error('boom'));
  assert.ok(shows(r, '저장하지 못했어요') && shows(r, '검토 대기 2명') && !shows(r, 'boom'));
  await press(r, '김서진 승인');
  await reply('r1', 'resolve', 'done');
  assert.ok(shows(r, '김서진님이 팀원이 됐어요') && shows(r, '검토 대기 1명'));
  await press(r, '박지호 거절');
  assert.equal(decided(), 2, '묻지 않고 거절함');
  await act(async () => { alerts.pop().buttons.at(-1).onPress(); await flush(); });
  await reply('r2', 'resolve', 'gone');
  assert.ok(shows(r, '이미 처리됐거나 취소된') && !shows(r, '거절했어요') && shows(r, '검토 대기 0명'));
  await close(r);
  // 승인을 기다리는 사이 팀을 바꾸거나 권한을 잃으면 그 결과를 새 화면에 말하지 않는다
  for (const [id, role] of [['B', 'admin'], ['A', 'member']]) {
    r = await open(ApplicationsScreen, 'admin');
    await settle();
    await press(r, '김서진 승인');
    const q = await take('decide', 'r1');
    await switchTo(id, role);
    await act(async () => { q.resolve('done'); for (let i = 0; i < 4; i++) await flush(); });
    assert.ok(!shows(r, '팀원이 됐어요'), `${id} ${role}: 이전 화면 결과가 뜸`);
    await close(r);
  }
  r = await open(ClubScreen, 'admin');
  await settle();
  assert.ok(has(r, '가입 신청') && shows(r, '2건'));
  await close(r);
  r = await open(HiringScreen, 'admin');
  assert.ok(has(r, '모집 글 등록') && !shows(r, '준비 중'));
  await close(r);
  Object.assign(recruiting, real);
}

// ── 85·86: 이번 경기 정산의 금액·인원이 그대로 보이고, 줄마다 맞는 화면으로 간다 ──
{
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
  const match = (id, n) => ({ id, team_id: 'A', match_date: day(n), match_type: 'intra', location: '잠실', capacity: 12, votes: [], status: 'scheduled' });
  const dues = (id, matchId, status, total) => ({ id, matchId, status, totalAmount: total, perPerson: total / 10, surplus: 0, bookingFee: null, memo: id, createdAt: day(-3), bankName: null, accountNo: null, accountHolder: null, shares: Array.from({ length: 10 }, (_, i) => ({ id: `${id}${i}`, paid: i > 3, markedPaid: false, amount: total / 10, name: '' })) });
  const r = await open(CostsScreen, 'admin');
  await act(async () => {
    useAttendanceStore.setState({ teamId: 'A', matches: [match('g1', -2), match('g2', 3), match('g3', -40)], loaded: true, error: null });
    useSettlementStore.setState({ loaded: true, error: null, current: dues('s1', 'g1', 'open', 120000), others: [], past: [dues('s0', 'g3', 'done', 90000)], pendingMatches: [], skipped: [] });
    useBookingStore.setState({ teamId: 'A', loaded: true, error: null, byMatch: { g2: { fee: 70000 } } });
  });
  for (const t of ['120,000원', '10명이 나눠 내요', '12,000원']) assert.ok(shows(r, t), `${t} 없음 — ${texts(r)}`);
  await press(r, '입금 확인하기');
  assert.deepEqual(navs.at(-1), ['Settlement']);
  await press(r, '내역');
  for (const t of ['70,000원', '비용 예상', '120,000원', '입금 확인 중', '90,000원', '완료']) assert.ok(shows(r, t), `내역에 ${t} 없음`);
  await press(r, '90,000원');
  assert.deepEqual(navs.at(-1), ['PastSettlements']);
  await press(r, '70,000원');
  assert.deepEqual(navs.at(-1), ['Booking', { matchId: 'g2' }]);
  await switchTo('B', 'admin');
  assert.ok(!texts(r).some((t) => /120,000|90,000|70,000/.test(t)), '이전 팀 금액이 남음');
  await close(r);
}
// ── 85·86: 시작 시각 전에 끝낸 경기 — 정산 전에는 만들 수 있고, 만든 뒤에는 85·86·탭 숫자가 같은 정산을 본다 ──
{
  const at = (h) => new Date(Date.now() + h * 3600_000).toISOString();
  const match = (id, h, status) => ({ id, team_id: 'A', match_date: at(h), match_type: 'intra', location: `${id}구장`, capacity: 12, votes: Array.from({ length: 5 }, (_, i) => ({ team_member_id: `m${i}`, status: 'attend', updated_at: at(-99) })), status });
  const r = await open(CostsScreen, 'admin');
  const put = (status, settle) => act(async () => {
    useAttendanceStore.setState({ teamId: 'A', matches: [match('g1', 0.01, status), match('g2', 72, 'open')], loaded: true, error: null });
    useSettlementStore.setState({ loaded: true, error: null, current: null, others: [], past: [], pendingMatches: [], skipped: [], ...settle });
    useBookingStore.setState({ teamId: 'A', loaded: true, error: null, byMatch: { g1: { fee: 50000 } } });
  });
  await put('open');
  assert.ok(shows(r, 'g1구장') && shows(r, '경기가 시작되면 정산을 만들 수 있어요'), '대조: 시작 전');
  await put('completed', { pendingMatches: [{ matchId: 'g1', label: 'x', attendCount: 5, daysSince: 0 }] });
  assert.ok(shows(r, 'g1구장') && !shows(r, '경기가 시작되면'), `일찍 끝낸 경기 — ${texts(r)}`);
  assert.ok(!shows(r, 'D-DAY'), '끝난 경기가 D-DAY 로 보임');
  await press(r, '정산 만들기');
  assert.deepEqual(navs.at(-1), ['SettlementForm', { matchId: 'g1' }]);
  await press(r, '내역');
  assert.ok(shows(r, '정산 전') && !shows(r, '비용 예상'));
  await put('completed'); // 정산할 경기 목록이 아직 옛것이어도 같은 곳으로
  await press(r, '50,000원');
  assert.deepEqual(navs.at(-1), ['SettlementForm', { matchId: 'g1' }]);
  const made = { id: 's1', matchId: 'g1', status: 'open', totalAmount: 60000, perPerson: 12000, surplus: 0, bookingFee: 50000, memo: '구장비', createdAt: at(0), bankName: null, accountNo: null, accountHolder: null, shares: Array.from({ length: 5 }, (_, i) => ({ id: `x${i}`, paid: i > 2, markedPaid: false, amount: 12000, name: '' })) };
  await put('completed', { current: made });
  assert.ok(shows(r, '60,000원') && shows(r, '입금 확인 중') && !shows(r, '정산 전'));
  assert.equal(dueCount(useSettlementStore.getState(), true), 3);
  await press(r, '이번 경기');
  for (const t of ['g1구장', '60,000원', '5명이 나눠 내요', '12,000원', '입금 확인하기']) assert.ok(shows(r, t), `${t} 없음 — ${texts(r)}`);
  await close(r);
}
console.log('check-club-screens OK');
process.exit(0);
