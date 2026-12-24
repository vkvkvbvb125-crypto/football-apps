// 실력 레벨 화면·저장·권한 점검: node scripts/check-skill-app.mjs   (서버는 응답을 조절하는 가짜. 네트워크·소리·타이머 없음)
// 레벨 서버(docs/server-approval/12) 전·후 모두: 팀장은 고치고, 본인은 자기 것만, 다른 팀원은 요청도 화면도 없다. 저장 실패와 균형 나누기 포함.
import assert from 'node:assert/strict';
import { React, act, button, create, flush, nav, pending, real, render, shows, take, texts } from './screen-harness.mjs';

real.teamService = true;
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useAssignmentStore } = await import('../src/features/assignment/stores/assignmentStore.ts');
const { useRecordsStore } = await import('../src/features/profile/recordsStore.ts');
const { ProfileScreen } = await import('../src/features/profile/ProfileScreen.tsx');
const { MemberSheet } = await import('../src/features/team/components/MemberSheet.tsx');
const { TeamBoard } = await import('../src/features/assignment/components/TeamBoard.tsx');
const { gapOf, playerOf, teamAverages } = await import('../src/features/skill/skillLevel.ts');

const NONE = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
const DOWN = { data: null, error: { message: 'TypeError: Network request failed' } };
const ok = (data = null) => ({ data, error: null });
const settle = async () => { for (let i = 0; i < 8; i++) await flush(); };
const answer = async (kind, key, reply) => { const q = await take(kind, key); await act(async () => { q.resolve(reply); await settle(); }); return q; };
const press = (r, label) => act(async () => { void button(r, label)(); await settle(); });
const tab = (r, label) => r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'tab' && texts({ root: n }).includes(label)).at(-1);
const toggle = (r) => r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityLabel === '골키퍼를 맡아요').at(-1);
const all = (r) => texts(r).join(' ');
const calls = (re) => pending.filter((p) => re.test(`${p.kind} ${p.asked?.cols ?? ''}`)).length;
const close = (r) => act(async () => r.unmount());
const row = (id, role, more = {}) => ({ id, user_id: `u-${id}`, role, position: null, ...more });
const ROWS = [row('m1', 'admin'), row('m2', 'member', { position: '골레이로' }), row('m3', 'member')];
const enter = async (role, team = 'A') => {
  await act(async () => {
    useTeamStore.setState({ activeTeam: { team: { id: 'Z', name: 'Z팀' }, membershipId: 'm1', role }, members: [] });
    const mine = { team: { id: team, name: `${team}팀`, sport: 'futsal' }, membershipId: 'm1', role };
    useTeamStore.setState({ activeTeam: mine, memberships: [mine], members: [], loaded: true });
    useAttendanceStore.setState({ teamId: team, matches: [], loaded: true });
    useRecordsStore.setState({ data: null, failed: false, load: async () => {} });
    await settle();
  });
  pending.length = 0;
};
const rows = (role) => ROWS.map((r) => (r.id === 'm1' ? { ...r, role } : r));
/** 멤버 목록을 서버에서 읽는다. levels = 레벨 서버의 답, 없으면 함수가 없는 서버 */
const load = async (role, levels) => {
  void useTeamStore.getState().loadMembers();
  await settle();
  const list = await take('from:team_members', 'A');
  if (role === 'admin') {
    await answer('rpc:team_skills', undefined, levels ? ok(levels) : NONE);
    if (!levels) await answer('from:team_members', 'A', ok([{ id: 'm1', skill_tag: null }, { id: 'm2', skill_tag: '상' }, { id: 'm3', skill_tag: null }]));
  }
  assert.equal(calls(/skill/), 0, `${role}: 묻지 않아야 할 실력을 물었다`);
  await act(async () => { list.resolve(ok(rows(role))); await settle(); });
  await answer('from:profiles', 'u-m1,u-m2,u-m3', ok(rows(role).map((r) => ({ id: r.user_id, display_name: `이름${r.id}`, avatar_url: null }))));
  assert.equal(pending.length, 0);
};
const LEVELS = [{ team_member_id: 'm1', self_level: null, captain_level: null }, { team_member_id: 'm2', self_level: 2, captain_level: null }, { team_member_id: 'm3', self_level: 5, captain_level: 4 }];
const member = (id) => useTeamStore.getState().members.find((m) => m.id === id);
const sheet = async (id) => { let r; await act(async () => { r = create(React.createElement(MemberSheet, { id, onClose() {} })); await settle(); }); return r; };

// ── 1. 팀장 · 레벨 서버 있음: 다섯 단계, 바로 저장, 실패하면 되돌리고 시트 안에 알린다 ──
await enter('admin');
await load('admin', LEVELS);
assert.deepEqual(['m1', 'm2', 'm3'].map((id) => member(id).level), [{ self: null, captain: null }, { self: 2, captain: null }, { self: 5, captain: 4 }]);
let r = await sheet('m2');
assert.ok(shows(r, '본인은 2 적응으로 골랐어요') && tab(r, '5') && !tab(r, '상') && tab(r, '미지정').props['aria-selected']);
await act(async () => { void tab(r, '4').props.onPress(); void tab(r, '5').props.onPress(); await settle(); });
assert.equal(calls(/set_member_skill/), 1, '두 번 눌러도 한 번만 보낸다');
await answer('rpc:set_member_skill', undefined, DOWN);
assert.ok(shows(r, '레벨을 저장하지 못했어요') && tab(r, '미지정').props['aria-selected'] && member('m2').level.captain === null);
await act(async () => { void tab(r, '4').props.onPress(); await settle(); });
await answer('rpc:set_member_skill', undefined, ok());
assert.ok(!shows(r, '저장하지 못했어요') && shows(r, '4 주도') && member('m2').level.captain === 4);
// 골키퍼: 이미 있는 포지션 칸. 권한이 없어 0줄이면 실패로 알린다
assert.equal(toggle(r).props['aria-checked'], true);
await act(async () => { void toggle(r).props.onPress(); await settle(); });
assert.deepEqual((await answer('update:team_members', 'm2', ok([]))).row, { position: null });
assert.ok(shows(r, '바꿀 권한이 없거나') && toggle(r).props['aria-checked'] === true && member('m2').position === '골레이로');
await close(r);
r = await sheet('m3');
await act(async () => { void toggle(r).props.onPress(); await settle(); });
assert.deepEqual((await answer('update:team_members', 'm3', ok([{ id: 'm3' }]))).row, { position: '골레이로' });
assert.equal(member('m3').position, '골레이로');
// 저장하는 사이 팀원이 되면 레벨이 되살아나지 않는다
await act(async () => { void tab(r, '1').props.onPress(); await settle(); useTeamStore.setState((s) => ({ activeTeam: { ...s.activeTeam, role: 'member' } })); });
assert.ok(useTeamStore.getState().members.every((m) => !m.level && !m.skillTag), '팀원이 되는 순간 지운다');
await answer('rpc:set_member_skill', undefined, ok());
assert.ok(!member('m3').level && !shows(r, '레벨') && !toggle(r));
await close(r);
// 함수는 있는데 끊긴 것을 '없는 서버'로 여기지 않는다
await enter('admin');
void useTeamStore.getState().loadMembers();
await answer('rpc:team_skills', undefined, DOWN);
assert.ok(useTeamStore.getState().membersFailed && calls(/skill_tag/) === 0);

// ── 2. 팀장 · 지금 서버: 상·중·하 그대로 고치고, 골키퍼도 저장된다 ──
await enter('admin');
await load('admin');
r = await sheet('m2');
assert.ok(shows(r, '실력') && !shows(r, '레벨') && tab(r, '상').props['aria-selected'] && !tab(r, '5'));
await act(async () => { void tab(r, '하').props.onPress(); await settle(); });
assert.deepEqual((await answer('update:team_members', 'm2', DOWN)).row, { skill_tag: '하' });
assert.ok(shows(r, '실력을 저장하지 못했어요') && member('m2').skillTag === '상');
await close(r);

// ── 3. 다른 팀원: 남의 레벨을 묻지도, 보지도, 고치지도 못한다 (서버 권한은 check-skill-sql.mjs) ──
await enter('member');
await load('member');
r = await sheet('m2');
assert.doesNotMatch(all(r), /실력|레벨|골키퍼를/);
assert.ok(shows(r, '골레이로'), '포지션은 모두에게 보인다');
await close(r);

// ── 4. 본인 ──
const profile = async (role, reply) => { const s = await render(ProfileScreen); await act(settle); await answer('rpc:my_skill', undefined, reply); pending.length = 0; return s; };
for (const role of ['admin', 'member']) for (const reply of [NONE, DOWN]) { // 레벨 서버가 없거나 못 읽으면 줄 자체가 없고 오류도 없다
  await enter(role);
  r = await profile(role, reply);
  assert.doesNotMatch(all(r), /레벨|준비|불러오지 못/);
  assert.ok(shows(r, '참여 경기'));
  await close(r);
}
await enter('member');
r = await profile('member', ok([{ self_level: null, captain_level: null, goalkeeper: false }]));
assert.ok(shows(r, '내 레벨') && shows(r, '고르기'));
await press(r, '내 레벨');
const save = () => r.root.findAll((n) => n.type === 'Pressable' && texts({ root: n }).includes('저장')).at(-1);
assert.ok(save().props.disabled, '고르기 전에는 저장할 것이 없다');
await press(r, '적응');
await act(async () => { void toggle(r).props.onPress(); await settle(); });
await act(async () => { const go = save().props.onPress; void go(); void go(); await settle(); });
assert.equal(calls(/set_my_skill/), 1);
await answer('rpc:set_my_skill', undefined, DOWN);
assert.ok(shows(r, '내 레벨을 저장하지 못했어요') && toggle(r).props['aria-checked'], '실패해도 고른 것이 남는다');
await press(r, '저장');
await answer('rpc:set_my_skill', undefined, ok());
assert.ok(shows(r, '2 적응') && !shows(r, '골키퍼를 맡아요'), '닫히고 새 값이 보인다');
await close(r);
// 팀장이 정한 뒤: 그 레벨만 보이고 다시 고를 수 없다. 골키퍼만 바꾸면 레벨은 보내지 않는다
await enter('member');
r = await profile('member', ok([{ self_level: 2, captain_level: 4, goalkeeper: false }]));
assert.ok(shows(r, '4 주도'));
await press(r, '내 레벨');
assert.ok(shows(r, '팀장이 정한 레벨이에요') && !shows(r, '적응') && r.root.findAll((n) => n.props.role === 'radio').length === 0);
await act(async () => { void toggle(r).props.onPress(); await settle(); });
const { rpcCalls } = await import('./screen-harness.mjs');
await press(r, '저장');
assert.deepEqual(rpcCalls.at(-1), { name: 'set_my_skill', args: { p_team_id: 'A', p_level: null, p_goalkeeper: true } });
// 저장이 늦는 사이 팀을 바꾸면 새 팀 화면에 이전 팀 레벨이 나오지 않는다
const late = await take('rpc:set_my_skill', undefined);
await act(async () => { const b = { team: { id: 'B', name: 'B팀' }, membershipId: 'm1', role: 'member' }; useTeamStore.setState((s) => ({ memberships: [...s.memberships, b], activeTeam: b })); await settle(); });
await act(async () => { late.resolve(ok()); await settle(); });
assert.doesNotMatch(all(r), /레벨|주도/);
await close(r);

// ── 5. 나누기: 정원 안 참석자만, 골키퍼가 갈리고, 평균이 맞고, 저장이 실패하면 알린다. 균형 숫자는 팀장 편성에만 ──
const people = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, userId: `u${i}`, displayName: `선수${i}`, role: 'member', skillTag: null, avatarUrl: null, position: i === 3 || i === 6 ? '골레이로' : null, level: { self: i === 1 ? null : 1 + ((i * 3) % 5), captain: null } }));
const match = { id: 'g', team_id: 'A', team_count: 2, capacity: 10, votes: people.map((p, i) => ({ team_member_id: p.id, status: 'attend', updated_at: `2026-12-20T00:00:${10 + i}Z` })) };
const ids = people.slice(0, 10).map((p) => p.id);
await enter('admin');
await act(async () => { useTeamStore.setState({ members: people }); useAttendanceStore.setState({ matches: [match] }); useAssignmentStore.setState({ assignments: [], loaded: true, error: null }); });
void useAssignmentStore.getState().randomize('g');
await settle();
let sent = await take('upsert:team_assignments', '?');
const placed = sent.row.map((a) => ({ teamMemberId: a.team_member_id, groupLabel: a.group_label }));
assert.deepEqual(placed.map((p) => p.teamMemberId).sort(), ids, '대기자는 넣지 않는다');
assert.ok(gapOf(teamAverages(ids.map((id) => playerOf(id, people)), placed, ['A', 'B'])) <= 0.2 + 1e-9);
assert.equal(new Set(placed.filter((p) => ['p3', 'p6'].includes(p.teamMemberId)).map((p) => p.groupLabel)).size, 2);
await act(async () => { sent.resolve(DOWN); await settle(); });
assert.equal(useAssignmentStore.getState().error, '팀을 나누지 못했어요. 다시 시도해 주세요.');
assert.deepEqual(useAssignmentStore.getState().assignments, []);

const board = async (edit, more = {}) => {
  await act(async () => { useTeamStore.setState({ members: people }); useAssignmentStore.setState({ error: null, assignments: placed.map((p) => ({ match_id: 'g', team_member_id: p.teamMemberId, group_label: p.groupLabel })), ...more }); });
  let b;
  await act(async () => { b = create(React.createElement(TeamBoard, { match, confirmed: ids, edit })); await settle(); });
  return b;
};
r = await board(true);
assert.ok(shows(r, '팀 균형') && shows(r, '비슷해요') && shows(r, '팀마다 골키퍼가 있어요') && shows(r, '레벨이 없는 1명은 3으로 봤어요'));
// 골키퍼가 두 팀 모두 골대 앞에 그려진다
const spot = (id) => r.root.findAll((n) => n.type === 'Pressable' && new RegExp(`팀 선수${id}$`).test(n.props.accessibilityLabel ?? '')).at(-1);
assert.deepEqual([spot(3), spot(6)].map((n) => [n.props.style].flat(9).find((s) => s?.left)).map((s) => `${s.left} ${s.top}`).sort(), ['50% 15%', '50% 83%']);
// 아무 레벨도 없으면 균형을 아는 척하지 않는다. 한 팀에만 골키퍼가 있으면 알려 준다
await act(async () => useTeamStore.setState({ members: people.map((p) => ({ ...p, level: { self: null, captain: null } })) }));
assert.ok(!shows(r, '팀 균형'));
await act(async () => useTeamStore.setState({ members: people.map((p) => (p.id === 'p3' ? { ...p, position: null } : p)) }));
assert.ok(shows(r, '팀에는 골키퍼가 없어요'));
await close(r);
r = await board(false);
assert.doesNotMatch(all(r), /균형|평균|레벨|실력/, '팀원 편성에는 숫자가 없다');
await close(r);
console.log('check-skill-app OK');
