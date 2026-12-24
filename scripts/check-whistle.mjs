// 경기 휘슬 점검: node scripts/check-whistle.mjs
// 소리를 내지 않는다: 소리 패키지는 가짜이고, 재생·진동·예약 함수도 기록만 하는 것으로 바꾼 뒤에 부른다. 타이머도 시작하지 않는다(시각만 넘긴다).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { React, act, create, flush, nav, storage, texts } from './screen-harness.mjs';

globalThis.require = () => 1;
storage.set('kickday.whistle', 'off');
const W = await import('../src/features/timer/whistle.ts');
const { canSound, soundReady, useSound } = await import('../src/features/timer/sound.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');
const { freshClock, pauseClock } = await import('../src/features/timer/clock.ts');

// ── 먼저: 진짜 소리 모듈에 닿지 않는가 ──
assert.equal(W.device.player(), undefined, '소리 패키지가 가짜가 아님 — 더 진행하지 않는다');
const log = [];
Object.assign(W.device, {
  loud: async () => {},
  player: () => (log.push('파일'), { play: () => log.push('삑'), pause: () => log.push('멈춤'), seekTo() {} }),
  vibrate: () => log.push('진동'), stopVibrate: () => {},
  schedule: async (q, at) => void log.push(`예약${q}`), unschedule: async () => void log.push('예약취소'),
});
// 800ms 간격은 기다리지 않고 직접 넘긴다
let queue = [];
const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
const manual = (f) => { globalThis.setTimeout = (fn) => (queue.push(fn), fn); globalThis.clearTimeout = (fn) => void (queue = queue.filter((x) => x !== fn)); try { return f(); } finally { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; } };
const runOut = () => { const q = queue; queue = []; q.forEach((f) => f()); };
const heard = () => log.filter((x) => x === '삑').length;

const team = (id, role) => ({ team: { id, name: id }, membershipId: 'm1', role });
const as = (role, id = 'A') => { const m = role && team(id, role); useTeamStore.setState({ activeTeam: m, memberships: m ? [m] : [], loaded: !!m }); };
let now = 1_000_000;
/** 앞 경우와 겹치지 않게 시각을 멀리 옮기고 처음부터 */
const fresh = async (role, on) => { manual(() => as(null)); queue = []; now += 100_000; useSound.setState({ all: true, whistle: on }); as(role); await flush(); log.length = 0; };
const going = (more = {}) => ({ ...freshClock(1, 10), endAt: now + 60_000, ...more });
const EVENTS = {
  시작: [() => W.blow('A', 1, now), 1],
  '쿼터 시간 끝': [() => W.blowOver('A', now, now + 100), 3],
  '쿼터 교체·경기 종료(손으로)': [() => W.blowIfGoing('A', going(), 1, now), 3],
};

// ── 설정 ── 기기에 저장된 끔을 읽고, 켜면 저장한다
await soundReady;
assert.deepEqual([useSound.getState().whistle, useSound.getState().all], [false, true], '처음 값은 켜짐');
for (const on of [true, false, true]) useSound.getState().turn('whistle', on);
await flush(); await flush();
assert.equal(storage.get('kickday.whistle'), 'on');

// ── 누가 듣는가 ──
for (const [name, [fire, times]] of Object.entries(EVENTS)) {
  await fresh('admin', true);
  manual(fire); manual(runOut);
  assert.equal(heard(), times, `${name} — 팀장·켜짐`);
  assert.equal(log.includes('진동'), times === 3, name);
  for (const [who, role, on] of [['팀원', 'member', true], ['팀장이 끔', 'admin', false], ['설정을 아직 모름', 'admin', null], ['역할을 모름', null, true], ['역할 값이 없음', undefined, true]]) {
    await fresh(role, on);
    if (role === undefined) useTeamStore.setState({ activeTeam: team('A', undefined) });
    log.length = 0;
    W.prepareWhistle('A'); manual(fire); W.setAlarm('A', 1, Date.now() + 60_000); manual(runOut); await flush(); await flush();
    assert.deepEqual(log, [], `${name} — ${who}`);
  }
  await fresh('admin', true);
  as('admin', 'B'); log.length = 0; manual(fire); manual(runOut);
  assert.deepEqual(log, [], `${name} — 다른 팀을 보는 중`);
}

// ── 울리는 도중에 조건이 깨지면 바로 멈추고 예약도 지운다 ──
for (const [why, stop] of [['권한 상실', () => as('member')], ['끔', () => useSound.getState().turn('whistle', false)], ['전체 끔', () => useSound.getState().turn('all', false)], ['팀 전환', () => as('admin', 'B')], ['로그아웃', () => useTeamStore.getState().reset()]]) {
  await fresh('admin', true);
  await W.setAlarm('A', 1, Date.now() + 60_000);
  assert.deepEqual(log, ['예약1']);
  manual(() => W.blow('A', 3, now));
  assert.equal(heard(), 1);
  manual(stop); manual(runOut); await flush(); await flush();
  assert.deepEqual([heard(), log.includes('멈춤'), log.at(-1)], [1, true, '예약취소'], `${why} 뒤에도 울림 — ${log}`);
}
// 예약을 부른 직후 권한을 잃어도 예약이 남지 않는다
await fresh('admin', true);
W.setAlarm('A', 1, Date.now() + 60_000); as('member'); await flush(); await flush();
assert.deepEqual(log, ['예약취소']);

// ── 같은 순간 두 번 울리지 않는다 ──
await fresh('admin', true);
manual(() => { W.blowOver('A', now, now); W.blowOver('A', now, now + 250); W.blowIfGoing('A', going(), 1, now + 500); W.blow('A', 3, now + 2000); }); manual(runOut);
assert.equal(heard(), 3);
manual(() => W.blow('A', 1, now + 2400));
assert.equal(heard(), 4, '앞 휘슬이 끝난 뒤의 휘슬은 울려야 함');
// 앱이 잠든 사이 끝난 쿼터, 멈춘 타이머, 이미 끝난 쿼터, 지난 쿼터의 타이머, 타이머 없이 기록한 경기
await fresh('admin', true);
manual(() => { W.blowOver('A', now - 60_000, now); for (const c of [null, undefined, freshClock(1, 10), pauseClock(going(), now), going({ endAt: now }), going({ quarter: 2 })]) W.blowIfGoing('A', c, 1, now); });
assert.deepEqual(log, []);
await W.setAlarm('A', 1, Date.now() - 1);
assert.deepEqual(log, [], '지난 시각을 예약함');

// ── 소리·진동·예약은 whistle.ts 에서만 낸다 ──
const src = join(import.meta.dirname, '..', 'src');
const files = readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f));
const makes = files.filter((f) => /expo-audio|\bVibration\b|expo-haptics|scheduleNotificationAsync/.test(readFileSync(join(src, f), 'utf8'))).map((f) => f.replaceAll('\\', '/'));
assert.deepEqual(makes, ['features/timer/whistle.ts']);
// 앱을 보는 중에 온 쿼터 종료 알림은 소리 없이 (휘슬과 겹친다). 팀 알림은 그대로
const push = readFileSync(join(src, 'features/notifications/services/pushService.ts'), 'utf8');
assert.match(push, /shouldPlaySound: request\.identifier !== QUARTER_END/);

// ── 설정 화면 ── 팀장인 팀이 있을 때만 보이고, 누르면 바로 바뀐다
const { AppSettingsScreen } = await import('../src/features/account/AppSettingsScreen.tsx');
const settings = async () => { let r; await act(async () => { r = create(React.createElement(AppSettingsScreen, { navigation: nav })); await flush(); }); return r; };
await fresh('member', true);
let r = await settings();
assert.ok(!texts(r).some((t) => t.includes('휘슬')), '팀원에게 휘슬 설정이 보임');
await act(async () => r.unmount());
await fresh('admin', true);
useTeamStore.setState({ activeTeam: team('B', 'member'), memberships: [team('A', 'admin'), team('B', 'member')] });
r = await settings();
const row = () => r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityLabel === '경기 휘슬')[0].props;
assert.deepEqual([row().accessibilityRole, row()['aria-checked']], ['switch', true]);
await act(async () => row().onPress());
assert.deepEqual([row()['aria-checked'], canSound('A', 'whistle')], [false, false]);
await flush(); assert.equal(storage.get('kickday.whistle'), 'off');
await act(async () => r.unmount());
console.log('check-whistle OK');
process.exit(0);
