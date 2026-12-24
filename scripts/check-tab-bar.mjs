// 하단 탭바 점검: node scripts/check-tab-bar.mjs   (네트워크·DB 미접속)
// 가운데 '팀'은 늘 행성이라 눈에 띈다 — 어느 화면에서든 켜진 탭은 하나뿐이고, 고리와 빛은 팀일 때만 켜지며, 낭독기에도 같은 상태가 간다.
import assert from 'node:assert/strict';
import { React, act, create, keyboard } from './screen-harness.mjs';

const { KickdayTabBar } = await import('../src/navigation/MainTabNavigator.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { color } = await import('../src/kickday/tokens.ts');

const NAMES = ['Home', 'Discover', 'Attendance', 'Team', 'Settlement', 'Profile', 'Matchday', 'Club', 'Costs'];
const OWNER = { Home: '홈', Discover: '경기', Attendance: '경기', Team: '팀', Club: '팀', Matchday: '팀', Settlement: '정산', Costs: '정산', Profile: '내 정보' };
const flat = (s) => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));
const went = [];
const navigation = { emit: () => ({ defaultPrevented: false }), navigate: (name) => went.push(name) };

async function open(name, { role = 'admin', unpaid = 0 } = {}) {
  await act(async () => {
    useTeamStore.setState({ activeTeam: { team: { id: 'A', name: 'A팀' }, membershipId: 'm1', role } });
    useSettlementStore.setState({ current: unpaid ? { status: 'open', shares: Array.from({ length: unpaid }, (_, i) => ({ id: `s${i}`, amount: 1000, paid: false, markedPaid: false, exempt: false, isMe: i === 0 })) } : null, others: [] });
  });
  let r;
  await act(async () => { r = create(React.createElement(KickdayTabBar, { navigation, state: { index: NAMES.indexOf(name), routes: NAMES.map((n) => ({ key: n, name: n })) } })); });
  const tabs = r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'tab');
  const planet = tabs[2].findByType('Image');
  return { r, tabs, ring: flat(planet.parent.props.style), planet: flat(planet.props.style) };
}

for (const role of ['admin', 'member']) {
  for (const name of NAMES) {
    const { r, tabs, ring, planet } = await open(name, { role });
    assert.deepEqual(tabs.map((t) => t.props.accessibilityLabel), ['홈', '경기', '팀', '정산', '내 정보']);
    const on = tabs.filter((t) => t.props['aria-selected'] === true).map((t) => t.props.accessibilityLabel);
    assert.deepEqual(on, [OWNER[name]], `${name}: 켜진 탭 ${on}`);
    const team = OWNER[name] === '팀';
    assert.deepEqual([ring.borderColor === color.accent, !!ring.boxShadow, (planet.opacity ?? 1) === 1], [team, team, team], `${name}: 고리·빛·행성은 팀일 때만 밝다`);
    const lit = tabs.filter((t) => t.findAll((n) => n.type === 'RadialGradient').length).map((t) => t.props.accessibilityLabel);
    assert.deepEqual(lit, [OWNER[name]], `${name}: 민트 빛 알약 ${lit}`);
    const mint = tabs.filter((t) => t.findAll((n) => n.type === 'Text' && flat(n.props.style).color === color.accent).length).map((t) => t.props.accessibilityLabel);
    assert.deepEqual(mint, [OWNER[name]], `${name}: 민트 글자 ${mint}`);
    for (const t of tabs) assert.ok(flat(t.props.style).minHeight >= 44, '터치 44 이상');
    await act(async () => r.unmount());
  }
}

// 누르면: 팀장은 팀 관리·비용, 팀원은 우리 팀·내 정산
for (const [role, want] of [['admin', ['Home', 'Discover', 'Club', 'Costs', 'Profile']], ['member', ['Home', 'Discover', 'Team', 'Settlement', 'Profile']]]) {
  const { r, tabs } = await open('Attendance', { role });
  went.length = 0;
  for (const t of tabs) t.props.onPress();
  assert.deepEqual(went, want);
  await act(async () => r.unmount());
}

// 배지: 숫자가 칸 안에 들어가고, 낭독기는 몇 건인지 읽는다
for (const [unpaid, shown, width] of [[3, '3', 17], [12, '12', 21], [120, '99+', 29]]) {
  const { r, tabs } = await open('Home', { unpaid });
  assert.equal(tabs[3].props.accessibilityLabel, `정산, 미납 ${unpaid}건`);
  const badge = tabs[3].findAll((n) => n.type === 'View' && flat(n.props.style).backgroundColor === color.danger)[0];
  assert.equal(flat(badge.props.style).width, width);
  assert.equal(String(badge.findByType('Text').props.children), shown);
  await act(async () => r.unmount());
}
// 글자를 치는 동안은 바를 치우고, 끝나면 돌아온다
{
  const { r } = await open('Team');
  const shown = () => r.root.findAll((n) => n.type === 'Pressable').length;
  await act(async () => keyboard.get('keyboardDidShow')());
  assert.equal(shown(), 0, '키보드가 올라오면 바가 없어야 함');
  await act(async () => keyboard.get('keyboardDidHide')());
  assert.equal(shown(), 5);
  await act(async () => r.unmount());
  assert.equal(keyboard.size, 0, '듣던 것을 지워야 함');
}
console.log('탭바: 9개 화면 × 팀장·팀원 켜진 탭 하나, 고리·빛은 팀일 때만, 이동·배지·낭독 이름·키보드');
