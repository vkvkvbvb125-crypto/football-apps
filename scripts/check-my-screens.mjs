// 내 정보·설정·알림 화면과 푸시 이동 점검 (시안 65·66·68·87·89): node scripts/check-my-screens.mjs   (서버·기기 권한은 가짜)
import assert from 'node:assert/strict';
import { React, act, appState, button, create, flush, nav, navs, push, render, shows, texts } from './screen-harness.mjs';

const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useRecordsStore } = await import('../src/features/profile/recordsStore.ts');
const { useNotificationsStore } = await import('../src/features/notifications/stores/notificationsStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { device, readPermission, changePermission } = await import('../src/lib/permissions.ts');
const { ProfileScreen } = await import('../src/features/profile/ProfileScreen.tsx');
const { RecordsScreen } = await import('../src/features/profile/RecordsScreen.tsx');
const { MyPageScreen } = await import('../src/features/profile/MyPageScreen.tsx');
const { AppSettingsScreen } = await import('../src/features/account/AppSettingsScreen.tsx');
const { NotificationsScreen } = await import('../src/features/notifications/NotificationsScreen.tsx');
const { usePushNavigation } = await import('../src/features/notifications/usePushNavigation.ts');

const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
const press = async (r, label) => { navs.length = 0; await act(async () => { await button(r, label)(); await settle(); }); return navs.at(-1); };
const noop = async () => {};
const team = (id, role = 'admin') => ({ team: { id, name: `${id}팀` }, membershipId: `m-${id}`, role });
const as = (role, more = []) => useTeamStore.setState({ memberships: [team('A', role), ...more], activeTeam: team('A', role), members: [{ id: 'm-A', displayName: '김범준' }], loadMembers: noop });
const match = (id, team_id, more = {}) => ({ id, team_id, match_date: '2026-12-20T11:00:00Z', status: 'completed', location: '잠실', team_count: 2, votes: [], ...more });
const data = { played: 3, goals: 2, assists: 1, month: { played: 1, total: 2 }, months: ['7월', '8월', '9월', '10월', '11월', '12월'].map((label, i) => ({ label, played: i % 2 })), recent: [{ match: match('g1', 'A'), score: '3 : 2' }, { match: match('g2', 'B'), score: null }] };

// ── 87: 이동, 없는 자료는 0 이 아니라 '—', 실패하면 다시 시도 ──
as('admin');
useRecordsStore.setState({ data, failed: false, load: noop });
let r;
const show = async (C) => { if (r) await act(async () => r.unmount()); return render(C); };
r = await show(ProfileScreen);
for (const [label, to] of [['설정', ['AppSettings']], ['기록 · 통계', ['Records']], ['참여 경기', ['Discover', { tab: 'mine' }]], ['프로필과 팀 설정', ['MyPage']], ['뒤로 가기', ['Home']]]) assert.deepEqual(await press(r, label), to, label);
assert.ok(shows(r, '3회') && shows(r, '2골') && shows(r, '1개'));
assert.doesNotMatch(texts(r).join(' '), /Lv|XP|매칭 팀|관심/, '자료가 없는 항목이 보임');
await act(async () => useRecordsStore.setState({ data: { ...data, goals: null, assists: null, month: { played: 0, total: 0 } } }));
assert.equal(texts(r).filter((t) => t === '—').length, 2);
assert.ok(!shows(r, '이번 달 참석'), '이번 달 경기가 없는데 0/0 이 보임');
await act(async () => useRecordsStore.setState({ data: null, failed: true }));
assert.ok(shows(r, '기록을 불러오지 못했어요') && !shows(r, '0회'));

// ── 89: 지금 팀의 불러온 경기만 눌린다 ──
await act(async () => useRecordsStore.setState({ data, failed: false }));
useAttendanceStore.setState({ matches: [match('g1', 'A')] });
r = await show(RecordsScreen);
const rows = r.root.findAll((n) => n.type === 'Pressable' && texts({ root: n }).some((t) => /12월 20일/.test(t)));
assert.equal(rows.length, 1, '열 수 없는 경기가 눌림');
navs.length = 0;
await act(async () => rows[0].props.onPress());
assert.deepEqual(navs, [['MatchDetail', { matchId: 'g1' }]]);
assert.ok(shows(r, '3 : 2'));

// ── 65: 팀 설정은 팀장만 ──
await act(async () => as('admin', [team('B', 'member')]));
r = await show(MyPageScreen);
assert.ok(shows(r, 'me@example.com') && shows(r, '2개 팀에 참여 중'));
for (const [label, to] of [['참석 일정', ['Main', { screen: 'Attendance' }]], ['정산 내역', ['PastSettlements']], ['앱 설정', ['AppSettings']], ['팀 설정', ['TeamSettings']]]) assert.deepEqual(await press(r, label), to, label);
// 내 팀: 눌러서 고른 팀을 연다. 다른 팀 만들기·참여하기로도 간다
await press(r, '내 팀');
assert.ok(shows(r, '보는 중'));
assert.deepEqual(await press(r, '다른 팀 만들기 · 참여하기'), ['JoinTeam']);
await act(async () => as('member'));
assert.ok(!shows(r, '팀 설정') && shows(r, '팀원'));

// ── 66: 권한은 기기 값 그대로. 바꾸고 돌아오면 다시 읽는다 ──
const phone = { notifications: { granted: false, canAskAgain: true }, location: { granted: true, canAskAgain: true } };
let opened = 0; const asked = [];
for (const kind of ['notifications', 'location']) device[kind] = { supported: true, get: async () => { if (!phone[kind]) throw new Error('모름'); return phone[kind]; }, ask: async () => (asked.push(kind), phone[kind]) };
device.openSettings = async () => void opened++;
const values = () => texts(r).filter((t) => /^(허용됨|꺼짐|확인 못 함|휴대폰 앱에서만)$/.test(t));
await act(async () => { r.unmount(); r = create(React.createElement(AppSettingsScreen, { navigation: nav })); await settle(); });
assert.deepEqual(values(), ['꺼짐', '허용됨']);
assert.ok(shows(r, '1.0.0'));
// 처음엔 묻고, 거절했으면 다음부터 기기 설정으로. 이미 켜진 권한도 앱이 끌 수 없으니 설정으로
await press(r, '팀 알림');
assert.deepEqual([asked, opened, push.registered], [['notifications'], 0, []], '거절했는데 알림을 등록함');
await press(r, '팀 알림');
assert.deepEqual([asked.length, opened], [1, 1]);
await press(r, '위치 사용');
assert.deepEqual([asked.length, opened], [1, 2]);
phone.notifications.granted = true; phone.location.granted = false;
await act(async () => { appState('active'); await settle(); });
assert.deepEqual(values(), ['허용됨', '꺼짐'], '기기 설정에서 바꾸고 돌아왔는데 그대로임');
await press(r, '팀 알림');
assert.deepEqual(push.registered, ['u1'], '켜진 뒤 이 기기를 알림 받을 곳으로 등록하지 않음');
phone.location = null;
await act(async () => { appState('active'); await settle(); });
assert.deepEqual(values(), ['허용됨', '확인 못 함']);
device.location.supported = false;
assert.equal(await readPermission('location'), 'unsupported');
assert.equal(typeof changePermission, 'function');
// 효과 없는 스위치가 없다, 탈퇴는 시트부터
assert.equal(r.root.findAll((n) => n.type === 'Switch' || n.props.accessibilityRole === 'switch').length, 0);

// ── 68: 누르면 읽음 + 그 화면으로. 다른 팀 알림은 읽음만 ──
const note = (id, title, team_id = 'A') => ({ id, user_id: 'u1', team_id, title, body: '내용', is_read: false, created_at: new Date().toISOString() });
const read = [];
useNotificationsStore.setState({ load: noop, markRead: async (id) => void read.push(id), loaded: true, failed: false, notifications: [note('1', 'A팀 공지사항'), note('2', 'A팀 정산 요청'), note('3', 'A팀 새 경기'), note('4', 'B팀 정산 요청', 'B')] });
r = await show(NotificationsScreen);
assert.deepEqual([await press(r, '공지사항'), await press(r, '정산 요청'), await press(r, '새 경기'), await press(r, 'B팀 정산 요청'), await press(r, '알림 설정')],
  [['Announcements'], ['Main', { screen: 'Settlement' }], ['Main', { screen: 'Attendance' }], undefined, ['AppSettings']]);
assert.deepEqual(read, ['1', '2', '3', '4']);

// ── 푸시: 팀을 다 불러온 뒤에 한 번만 이동. 꺼져 있다 열린 경우와 켜져 있을 때 모두 ──
const tap = (d, how = 'tap', title = '') => ({ actionIdentifier: how, notification: { request: { content: { data: d, title } } } });
const went = [];
const Host = ({ ready, teamId }) => { usePushNavigation({ navigate: (...a) => went.push(a) }, ready, teamId); return null; };
push.last = tap({ teamId: 'A', screen: 'Settlement' });
await act(async () => { r.unmount(); r = create(React.createElement(Host, { ready: false, teamId: null })); });
assert.deepEqual(went, []);
await act(async () => r.update(React.createElement(Host, { ready: true, teamId: null })));
assert.deepEqual(went, [], '팀을 불러오기 전에 이동함');
await act(async () => r.update(React.createElement(Host, { ready: true, teamId: 'A' })));
assert.deepEqual(went.splice(0), [['Main', { screen: 'Settlement' }, { pop: true }]]);
assert.equal(push.last, null, '다시 열면 같은 푸시로 또 이동함');
for (const [d, to] of [[{ teamId: 'A', screen: 'Attendance' }, 'Attendance'], [{ teamId: '나간 팀', screen: 'Settlement' }, 'Home'], [{ teamId: 'A', screen: '모름' }, undefined]]) {
  await act(async () => push.listener(tap(d)));
  assert.equal(went.splice(0)[0]?.[1].screen, to);
}
// 새 공지는 공지사항으로, 내 다른 팀 알림은 그 팀을 연 뒤에
await act(async () => push.listener(tap({ teamId: 'A', screen: 'Team' })));
assert.deepEqual(went.splice(0), [['Announcements', undefined, { pop: true }]]);
// 경기 취소는 알림함으로 — 경기는 사라졌고 날짜·구장은 거기에만 남는다
await act(async () => push.listener(tap({ teamId: 'A', screen: 'Attendance' }, 'tap', 'A팀 경기 취소')));
assert.deepEqual(went.splice(0), [['Notifications', undefined, { pop: true }]]);
{
  const before = useTeamStore.getState();
  const inTeam = (id) => ({ team: { id, name: `${id}팀` }, membershipId: `m-${id}`, role: 'member' });
  useTeamStore.setState({ memberships: [inTeam('A'), inTeam('B')], activeTeam: inTeam('A') });
  await act(async () => push.listener(tap({ teamId: 'B', screen: 'Settlement' })));
  assert.deepEqual([useTeamStore.getState().activeTeam.team.id, went.splice(0)], ['B', [['Main', { screen: 'Settlement' }, { pop: true }]]], '다른 팀 알림인데 그 팀이 열리지 않음');
  useTeamStore.setState(before, true);
}
await act(async () => push.listener(tap({ teamId: 'A', screen: 'Team' }, 'dismiss')));
assert.deepEqual(went, [], '밀어서 지운 푸시로 이동함');
console.log('check-my-screens OK');
