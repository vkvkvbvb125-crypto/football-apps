// 실시간 반영 점검: node scripts/check-realtime.mjs   (네트워크·DB 미접속)
// 표마다 채널이 따로인지(하나가 서버에 없어도 나머지는 산다), 바뀐 표만 다시 읽는지, 지워진 행, 다시 이어짐·앱 복귀, 팀 전환 때 정리.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { React, act, appState, channels, create, emit, flush } from './screen-harness.mjs';

const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { useAttendanceStore } = await import('../src/features/attendance/stores/attendanceStore.ts');
const { useAssignmentStore } = await import('../src/features/assignment/stores/assignmentStore.ts');
const { useSettlementStore } = await import('../src/features/settlement/stores/settlementStore.ts');
const { useBookingStore } = await import('../src/features/booking/bookingStore.ts');
const { useMatchdayStore } = await import('../src/features/matchday/stores/matchdayStore.ts');
const { useAnnouncementsStore } = await import('../src/features/announcements/stores/announcementsStore.ts');
const { usePollsStore } = await import('../src/features/polls/stores/pollsStore.ts');
const { useNotificationsStore } = await import('../src/features/notifications/stores/notificationsStore.ts');
const { useTeamRealtime } = await import('../src/lib/useTeamRealtime.ts');

const calls = new Set();
const spy = (name) => async () => { calls.add(name); };
const team = (id, role = 'admin') => ({ team: { id, name: id }, membershipId: `m-${id}`, role });
useTeamStore.setState({ activeTeam: team('A'), memberships: [team('A'), team('B')], members: [{ id: 'm2' }], loadMemberships: spy('나'), loadMembers: spy('멤버') });
useAttendanceStore.setState({ matches: [{ id: 'x' }], loadMatches: spy('경기') });
useAssignmentStore.setState({ loadAssignments: spy('편성') });
useSettlementStore.setState({ current: { id: 's', shares: [{ id: 'sh' }] }, load: spy('정산') });
useBookingStore.setState({ byMatch: { x: {} }, load: spy('예약') });
useMatchdayStore.setState({ matchId: 'x', load: spy('기록') });
useAnnouncementsStore.setState({ announcements: [{ id: 'a' }], loaded: true, loadAnnouncements: spy('공지') });
usePollsStore.setState({ polls: [{ id: 'p' }], loaded: true, loadPolls: spy('투표') });
useNotificationsStore.setState({ load: spy('알림') });

const Listen = () => { useTeamRealtime(); return null; };
let r;
await act(async () => { r = create(React.createElement(Listen)); await flush(); });
/** 한 뒤에 다시 읽은 것들 (400ms 묶음이 끝날 때까지) */
const after = async (go) => { calls.clear(); await act(async () => { await go(); await new Promise((ok) => setTimeout(ok, 420)); }); return [...calls].sort(); };
const sorted = (...a) => a.sort();

// ── 한 채널에 두 표가 없다. 채널 이름도 겹치지 않는다(같은 이름은 앞의 채널을 덮는다) ──
for (const c of channels) assert.equal(new Set(c.listens.map((l) => l.table)).size, 1, `${c.name}: 표 하나가 서버에 없으면 나머지도 오지 않는다`);
assert.equal(new Set(channels.map((c) => c.name)).size, channels.length);

// ── 구독하는 표는 모두 서버 준비(마이그레이션이나 승인 요청안)에 있다 ──
const dirs = ['../supabase/migrations/', '../docs/server-approval/'].map((d) => new URL(d, import.meta.url));
const publishing = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.sql') && !f.includes('rollback')).map((f) => readFileSync(new URL(f, d), 'utf8'))).filter((s) => /alter publication supabase_realtime add table/.test(s));
const listed = new Set(publishing.flatMap((s) => [...s.matchAll(/array\s*\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1])).concat([...s.matchAll(/add table public\.(\w+)/g)].map((m) => m[1]))));
for (const t of new Set(channels.flatMap((c) => c.listens.map((l) => l.table)))) assert.ok(listed.has(t), `${t}: 실시간에 넣는 SQL 이 없음`);

// ── 바뀐 표만 다시 읽는다 ──
const change = { attendance_votes: ['경기'], announcements: ['공지'], polls: ['투표'], poll_responses: ['투표'], notifications: ['알림'], team_assignments: ['편성'], match_goals: ['기록'] };
for (const [t, want] of Object.entries(change)) assert.deepEqual(await after(() => emit(t, 'INSERT')), want, t);
assert.deepEqual(await after(() => emit('team_members', 'INSERT')), sorted('경기', '멤버'), '새 멤버');

// ── 지워진 행: 지금 보는 자료일 때만. 조건 있는 구독은 삭제를 받지 못하므로 조건 없는 삭제 구독이 있어야 한다 ──
const gone = (table, old) => emit(table, 'DELETE', { old });
for (const [t, old, want] of [['matches', { id: 'x' }, ['경기', '정산']], ['announcements', { id: 'a' }, ['공지']], ['polls', { id: 'p' }, ['투표']], ['settlements', { id: 's' }, ['정산']], ['match_bookings', { match_id: 'x' }, ['예약', '정산']], ['match_checkins', { match_id: 'x' }, ['기록']]]) {
  assert.deepEqual(await after(() => gone(t, old)), sorted(...want), `${t} 삭제`);
  assert.deepEqual(await after(() => gone(t, { id: '남', match_id: '남' })), [], `${t}: 남의 팀 삭제에 다시 읽음`);
}

// ── 앱 복귀와 다시 이어짐: 전부. 처음 이어진 것은 화면이 이미 읽었다 ──
const all = sorted('나', '경기', '편성', '정산', '예약', '기록', '공지', '투표', '알림');
assert.deepEqual(await after(() => appState('background')), []);
assert.deepEqual(await after(() => appState('active')), all);
assert.deepEqual(await after(() => channels.forEach((c) => c.status('SUBSCRIBED'))), [], '처음 이어졌을 뿐인데 다시 읽음');
assert.deepEqual(await after(() => channels[0].status('CHANNEL_ERROR')), []);
assert.deepEqual(await after(() => channels[0].status('SUBSCRIBED')), all, '끊긴 사이 바뀐 것을 메우지 않음');
// 아직 안 본 공지·투표는 읽지 않는다
useAnnouncementsStore.setState({ loaded: false });
usePollsStore.setState({ loaded: false });
assert.ok(!(await after(() => appState('active'))).some((x) => x === '공지' || x === '투표'));

// ── 팀을 바꾸면 이전 팀 채널이 남지 않고, 화면을 떠나면 모두 닫힌다 ──
const count = channels.length;
await act(async () => { useTeamStore.setState({ activeTeam: team('B') }); await flush(); });
assert.equal(channels.length, count);
assert.ok(!channels.some((c) => /-A$/.test(c.name)), '이전 팀 구독이 남음');
// 팀원: 계좌가 실려 오는 정산 표는 듣지 않는다
await act(async () => { useTeamStore.setState({ activeTeam: team('B', 'member') }); await flush(); });
assert.ok(!channels.some((c) => c.listens.some((l) => l.table === 'settlements')));
await act(async () => r.unmount());
assert.equal(channels.length, 0);
console.log('check-realtime OK');
process.exit(0);
