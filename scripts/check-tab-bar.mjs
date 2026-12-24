// 하단 탭바 점검: node scripts/check-tab-bar.mjs   (네트워크·DB 미접속)
// 어느 화면에서든 켜진 탭은 하나뿐이고, 유리 물방울은 그 탭 뒤에 하나만 있으며, 다섯 탭은 같은 모양이고, 낭독기에도 같은 상태가 간다.
import assert from 'node:assert/strict';
import { React, act, create, keyboard } from './screen-harness.mjs';

const { KickdayTabBar } = await import('../src/navigation/MainTabNavigator.tsx');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { color } = await import('../src/kickday/tokens.ts');

const NAMES = ['Home', 'Discover', 'Attendance', 'Team', 'Settlement', 'Profile', 'Matchday', 'Club', 'Costs'];
const OWNER = { Home: '홈', Discover: '경기', Attendance: '경기', Team: '팀', Club: '팀', Matchday: '팀', Settlement: '정산', Costs: '정산', Profile: '내 정보' };
const LABELS = ['홈', '경기', '팀', '정산', '내 정보'];
const flat = (s) => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));
const WIDTH = 354, ITEM = (WIDTH - 12) / 5; // 390폭 화면의 바, 칸 하나
const went = [];
// 물방울(탭 밖에서 옆으로 옮겨 다니는 유리)의 가운데가 몇 번째 탭인가
const bubbles = (r) => r.root.findAll((n) => n.type === 'Animated.View' && flat(n.props.style).transform?.[0].translateX)
  .map((n) => flat(n.props.style)).map((s) => (s.transform[0].translateX.value + s.width / 2 - 6) / ITEM - 0.5);
const scaleOf = (tab) => flat(tab.findByType('Animated.View').props.style).transform[0].scale.value;
const navigation = { emit: () => ({ defaultPrevented: false }), navigate: (name) => went.push(name) };

async function open(name, { role = 'admin', unpaid = 0 } = {}) {
  await act(async () => {
    useTeamStore.setState({ activeTeam: { team: { id: 'A', name: 'A팀' }, membershipId: 'm1', role } });
    useSettlementStore.setState({ current: unpaid ? { status: 'open', shares: Array.from({ length: unpaid }, (_, i) => ({ id: `s${i}`, amount: 1000, paid: false, markedPaid: false, exempt: false, isMe: i === 0 })) } : null, others: [] });
  });
  let r;
  await act(async () => { r = create(React.createElement(KickdayTabBar, { navigation, state: { index: NAMES.indexOf(name), routes: NAMES.map((n) => ({ key: n, name: n })) } })); });
  const tabs = r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'tab');
  await act(async () => r.root.findByProps({ accessibilityRole: 'tablist' }).props.onLayout({ nativeEvent: { layout: { width: WIDTH } } }));
  return { r, tabs };
}

for (const role of ['admin', 'member']) {
  for (const name of NAMES) {
    const { r, tabs } = await open(name, { role });
    assert.deepEqual(tabs.map((t) => t.props.accessibilityLabel), LABELS);
    const on = tabs.filter((t) => t.props['aria-selected'] === true).map((t) => t.props.accessibilityLabel);
    assert.deepEqual(on, [OWNER[name]], `${name}: 켜진 탭 ${on}`);
    const at = bubbles(r);
    assert.equal(at.length, 1, `${name}: 물방울 ${at.length}개`);
    assert.ok(Math.abs(at[0] - LABELS.indexOf(OWNER[name])) < 0.001, `${name}: 물방울 자리 ${at}`);
    assert.deepEqual(tabs.map(scaleOf), LABELS.map((l) => (l === OWNER[name] ? 1.12 : 1)), `${name}: 선택된 그림만 커진다`);
    // 가운데 '팀'도 다른 탭과 같은 모양 — 선택되지 않았을 때 따로 튀는 원·그림이 없다
    assert.equal(r.root.findAll((n) => n.type === 'Image').length, 0, '탭바에 그림 파일 없음');
    assert.equal(new Set(tabs.map((t) => JSON.stringify([flat(t.props.style), t.findAll((n) => n.type === 'View' || n.type === 'Animated.View').map((n) => { const { transform, ...s } = flat(n.props.style); return s; })]))).size, 1, `${name}: 다섯 탭의 모양이 다르다`);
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

// 화면을 옮기면 물방울도 옮겨 간다
{
  const { r } = await open('Home');
  await act(async () => r.update(React.createElement(KickdayTabBar, { navigation, state: { index: NAMES.indexOf('Costs'), routes: NAMES.map((n) => ({ key: n, name: n })) } })));
  assert.ok(Math.abs(bubbles(r)[0] - 3) < 0.001, `홈 → 비용: ${bubbles(r)}`);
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
console.log('탭바: 9개 화면 × 팀장·팀원 켜진 탭 하나, 물방울 하나가 그 탭 뒤에, 다섯 탭 같은 모양, 이동·배지·낭독 이름·키보드');
