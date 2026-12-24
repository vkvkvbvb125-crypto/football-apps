// 매치데이 음성 안내 점검: node scripts/check-voice.mjs
// 소리를 내지 않는다: 말하기·휘슬·진동·예약을 기록만 하는 함수로 바꾼 뒤에 부르고, 타이머를 시작하지 않으며 시각도 직접 넘긴다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { React, act, create, flush, nav, storage, texts } from './screen-harness.mjs';

globalThis.require = () => { throw new Error('소리 파일이나 음성 패키지를 불러옴'); };
const W = await import('../src/features/timer/whistle.ts');
const V = await import('../src/features/timer/voice.ts');
const L = await import('../src/features/timer/voiceLines.ts');
const { canSound, soundReady, useSound } = await import('../src/features/timer/sound.ts');
const { useTeamStore } = await import('../src/features/team/stores/teamStore.ts');

// ── 먼저: 진짜 소리에 닿지 않는가 ── 모듈이 없는 옛 빌드와 같은 상태에서는 음성 패키지를 부르지도 않고 '없음'이 된다
await soundReady;
await V.findVoice();
assert.equal(V.useVoice.getState().korean, false);
const log = [];
let done, active = true;
Object.assign(W.device, { loud: async () => {}, player: () => ({ play: () => log.push('삑'), pause() {}, seekTo() {} }), vibrate() {}, stopVibrate() {}, schedule: async () => {}, unschedule: async () => {} });
Object.assign(V.device, { active: () => active, korean: async () => (log.push('음성 확인'), true), speak: (text, end) => { log.push(text); done = end; }, stop: () => log.push('끊음'), awake: async (on) => void log.push(on ? '화면 켜 둠' : '화면 놓음') });

// 시계와 대기를 손으로 넘긴다
const real = { now: Date.now, set: globalThis.setTimeout, clear: globalThis.clearTimeout };
let now = 1_000_000, jobs = [];
const go = (ms) => {
  const end = now + ms;
  for (;;) {
    const j = jobs.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!j) break;
    jobs = jobs.filter((x) => x !== j); now = Math.max(now, j.at); j.fn();
  }
  now = end;
};
const byHand = () => { Date.now = () => now; globalThis.setTimeout = (fn, ms = 0) => { const j = { fn, at: now + ms }; jobs.push(j); return j; }; globalThis.clearTimeout = (j) => { jobs = jobs.filter((x) => x !== j); }; };
const byClock = () => { Date.now = real.now; globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; };
const ended = () => { const f = done; done = undefined; f?.(); };
const said = () => { const l = log.filter((x) => x !== '삑' && !x.startsWith('화면') && x !== '음성 확인'); log.length = 0; return l; };

const team = (id, role) => ({ team: { id, name: id }, membershipId: 'm1', role });
const as = (role, id = 'A') => { const m = role && team(id, role); useTeamStore.setState({ activeTeam: m, memberships: m ? [m] : [], loaded: !!m }); };
const ON = { all: true, whistle: true, time: true, score: true, result: true };
const fresh = (role = 'admin', more = {}, korean = true) => { as(null); jobs = []; done = undefined; now += 100_000; active = true; useSound.setState({ ...ON, ...more }); V.useVoice.setState({ korean }); as(role); log.length = 0; };

// ── 문장 ──
const S = (...n) => n.map((score, i) => ({ label: `${'ABC'[i]}팀`, score }));
const at = (left, more = {}) => ({ quarter: 1, minutes: 10, left, running: true, sides: S(2, 1), ...more });
const between = (a, b) => L.lineBetween(a, b)?.text ?? null;
assert.equal(between(at(301), at(300)), '남은 시간, 5분입니다.');
assert.equal(between(at(61), at(60)), '남은 시간, 1분입니다.');
assert.equal(between(at(31), at(30)), '남은 시간, 30초입니다.');
assert.equal(between(at(60), at(60)), null, '같은 순간을 두 번');
assert.equal(between(at(60, { running: false }), at(60)), null, '1분 전에 멈췄다 다시 시작');
assert.equal(between(at(200), at(20)), null, '앱이 잠든 사이 지난 안내');
assert.equal(between(at(200), at(0, { running: false })), null, '앱이 잠든 사이 끝난 쿼터');
assert.equal(between(at(301, { minutes: 8 }), at(300, { minutes: 8 })), null, '짧은 쿼터에서 이른 안내');
assert.equal(between(at(1), at(0, { running: false })), '1쿼터 종료, A팀 2점, B팀 1점입니다.');
assert.equal(between(at(400), at(600, { quarter: 2, running: false })), '1쿼터 종료, A팀 2점, B팀 1점입니다.');
assert.equal(between(at(0, { running: false }), at(600, { quarter: 2, running: false })), null, '이미 끝을 알린 쿼터');
assert.equal(between(at(400), at(400, { running: false })), null, '일시 정지');
assert.equal(L.scoreLine(S(0, 0), S(1, 0)).text, '현재 스코어, A팀 1점, B팀 0점입니다.');
assert.equal(L.scoreLine(S(2, 1), S(1, 1)).text, '스코어 정정, A팀 1점, B팀 1점입니다.');
assert.equal(L.scoreLine(S(1, 1), S(1, 1)), null);
assert.equal(L.resultLine(S(3, 2)).text, '경기 종료, A팀 3점, B팀 2점. A팀 승리입니다.');
assert.equal(L.resultLine(S(2, 2)).text, '경기 종료, A팀 2점, B팀 2점. 무승부입니다.');
assert.equal(L.resultLine(S(3, 2, 1)).text, '경기 종료, A팀 3점, B팀 2점, C팀 1점. 최다 득점은 A팀입니다.');
assert.equal(L.resultLine(S(2, 2, 1)).text, '경기 종료, A팀 2점, B팀 2점, C팀 1점. 최다 득점은 동점입니다.');
assert.deepEqual(['🔥번개 FC🔥', '번개 2', '★★', '2002', '아주아주아주긴이름의축구클럽', '우리 팀'].map(L.sayable), ['번개 FC', '번개 2 팀', '상대 팀', '상대 팀', '상대 팀', '우리 팀']);

// ── 누가 듣는가 ──
const time = { item: 'time', text: '시간' }, score = { item: 'score', text: '점수' }, over = { item: 'score', text: '쿼터 끝', end: true }, result = { item: 'result', text: '결과', end: true };
byHand();
for (const line of [time, score, over, result]) {
  fresh(); V.say('A', line);
  assert.deepEqual(said(), [line.text]);
  for (const [who, ...set] of [['팀원', 'member'], ['역할을 모름', null], ['역할 값이 없음', undefined], ['전체 끔', 'admin', { all: false }], ['항목 끔', 'admin', { [line.item]: false }], ['설정을 아직 모름', 'admin', { all: null }], ['한국어 음성이 없음', 'admin', {}, false], ['음성을 아직 모름', 'admin', {}, null]]) {
    fresh(...set);
    if (who === '역할 값이 없음') useTeamStore.setState({ activeTeam: team('A', undefined) });
    V.say('A', line); go(20_000);
    assert.deepEqual(log, [], `${line.text} — ${who}`);
  }
  fresh(); as('admin', 'B'); V.say('A', line); go(20_000);
  assert.deepEqual(said(), [], '다른 팀을 보는 중');
}

// ── 말하는 도중, 그리고 기다리는 동안 조건이 깨지면 바로 멈추고 남은 것도 버린다 ──
for (const [why, stop] of [['권한 상실', () => as('member')], ['전체 끔', () => useSound.getState().turn('all', false)], ['항목 끔', () => useSound.getState().turn('score', false)], ['팀 전환', () => as('admin', 'B')], ['로그아웃', () => useTeamStore.getState().reset()]]) {
  fresh(); V.say('A', score); V.say('A', { ...score, text: '다음 점수' });
  stop(); ended(); go(20_000);
  assert.deepEqual(said(), ['점수', '끊음'], why);
}

// ── 휘슬 먼저, 한 번에 하나, 늦으면 버린다 ──
fresh(); V.say('A', score); W.blow('A', 3); V.say('A', over);
assert.deepEqual(log, ['점수', '끊음', '삑'], '휘슬이 말을 끊지 않음');
go(5100); assert.ok(!log.includes('쿼터 끝'), '휘슬과 겹쳐 말함');
go(200); assert.deepEqual(said(), ['점수', '끊음', '쿼터 끝']);
fresh(); V.say('A', score); V.say('A', { ...score, text: '점수2' }); V.say('A', { ...score, text: '점수3' }); V.say('A', time); ended(); ended(); ended();
assert.deepEqual(said(), ['점수', '시간', '점수3'], '밀리면 시간 먼저, 점수는 마지막 것만');
fresh(); V.say('A', score); V.say('A', time); go(4000); ended();
assert.deepEqual(said(), ['점수'], '3초 넘게 밀린 남은 시간');
fresh(); V.say('A', time); V.say('A', score); V.say('A', result); ended(); go(20_000);
assert.deepEqual(said(), ['시간', '끊음', '결과'], '종료가 나오면 기다리던 것은 버린다');
fresh(); V.say('A', score); V.say('A', { ...over }); const old = done; go(100); old(); go(20_000);
assert.deepEqual(said().length, 3);
// 끝났다는 소식이 안 오거나, 말하기가 던져도 다음 안내가 막히지 않는다
fresh(); V.say('A', score); go(12_000); V.say('A', time);
assert.deepEqual(said(), ['점수', '시간']);
fresh(); const speak = V.device.speak; V.device.speak = () => { throw new Error('음성 오류'); }; V.say('A', score); V.device.speak = speak; V.say('A', time);
assert.deepEqual(said(), ['시간']);
// 앱이 뒤에 있을 때는 말하지 않고, 돌아와도 밀린 것을 말하지 않는다
fresh(); active = false; for (const l of [time, score, over]) V.say('A', l); active = true; go(30_000);
assert.deepEqual(said(), []);
fresh(); W.blow('A', 3); V.say('A', over); now += 60_000; go(0); // 앱이 잠든 채 1분이 지난 뒤 대기가 깨어남
assert.deepEqual(said(), []);
byClock();

// ── 기록 화면에서 이어 보기 ── 값만 바꿔 다시 그린다(타이머를 시작하지 않는다)
const Probe = ({ m, ours = true, known = true }) => { V.useAnnouncer('A', m, ours, known); return null; };
const day = async (role, first, ours, known) => {
  fresh(role, {}, role === 'admin' || null);
  let r; const draw = (m, o = ours, k = known) => act(async () => { const el = React.createElement(Probe, { m, ours: o, known: k }); if (r) r.update(el); else r = create(el); });
  await draw(first); await flush(); byHand(); return { draw, end: async () => { await act(async () => r.unmount()); byClock(); } };
};
let d = await day('admin', at(500, { sides: S(0, 0) }));
await d.draw(at(499, { sides: S(1, 0) })); go(1000); await d.draw(at(498, { sides: S(2, 0) })); go(1900);
assert.deepEqual(said(), [], '연속 득점을 묶지 않음');
go(200); assert.deepEqual(said(), ['현재 스코어, A팀 2점, B팀 0점입니다.']); ended();
await d.draw(at(490, { sides: S(3, 0) })); go(500); await d.draw(at(489, { sides: S(2, 0) })); go(9000);
assert.deepEqual(said(), [], '넣자마자 취소했는데 말함');
await d.draw(at(480, { sides: S(1, 0) })); go(2100);
assert.deepEqual(said(), ['스코어 정정, A팀 1점, B팀 0점입니다.']); ended();
// 끝나기 직전에 넣은 골은 쿼터 종료 문장에 한 번만
await d.draw(at(1, { sides: S(2, 0) })); await d.draw(at(0, { running: false, sides: S(2, 0) })); ended(); go(20_000);
assert.deepEqual(said(), ['1쿼터 종료, A팀 2점, B팀 0점입니다.']);
await d.end();
// 처음 읽은 점수, 이 기기에서 타이머를 쓰지 않은 경기, 팀원, 화면을 떠남
d = await day('admin', at(500, { sides: S(0, 0) }), true, false);
await d.draw(at(499, { sides: S(3, 2) }), true, true); go(9000); assert.deepEqual(said(), [], '처음 읽은 점수를 말함');
await d.draw(at(498, { sides: S(4, 2) }), true, true); await d.end(); byHand(); go(9000); assert.deepEqual(said(), [], '화면을 떠난 뒤 말함'); byClock();
for (const [role, ours] of [['admin', false], ['member', true]]) {
  d = await day(role, at(61, { sides: S(0, 0) }), ours); if (role === 'member') assert.deepEqual(log, [], '팀원 기기에서 음성을 준비함');
  await d.draw(at(60, { sides: S(1, 0) })); go(9000); await d.draw(at(1)); await d.draw(at(0, { running: false })); go(9000); assert.deepEqual(said(), [], role); await d.end();
}

// ── 음성은 voice.ts 에서만, 판단은 sound.ts 에서만 ──
const src = join(import.meta.dirname, '..', 'src');
const has = (re) => readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && re.test(readFileSync(join(src, f), 'utf8'))).map((f) => f.replaceAll('\\', '/'));
assert.deepEqual(has(/expo-speech|ExpoSpeech/), ['features/timer/voice.ts']);
assert.ok(!/^import[^;]*expo-speech/m.test(readFileSync(join(src, 'features/timer/voice.ts'), 'utf8')), '옛 빌드에서 앱이 켜지자마자 죽는다');

// ── 설정·매치데이 스위치 ──
const { AppSettingsScreen } = await import('../src/features/account/AppSettingsScreen.tsx');
const { SoundSwitch } = await import('../src/features/matchday/components/RecordPanel.tsx');
const show = async (el) => { let r; await act(async () => { r = create(el); await flush(); }); return r; };
const names = (r) => r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'switch').map((n) => n.props.accessibilityLabel);
const press = (r, name) => act(async () => r.root.findAll((n) => n.type === 'Pressable' && n.props.accessibilityLabel === name)[0].props.onPress());
const settings = () => show(React.createElement(AppSettingsScreen, { navigation: nav }));
fresh('admin');
let r = await settings();
assert.deepEqual(names(r), ['소리 안내', '경기 휘슬', '남은 시간', '스코어', '경기 결과']);
await press(r, '스코어'); assert.deepEqual([canSound('A', 'score'), canSound('A', 'time')], [false, true]);
await press(r, '소리 안내'); assert.deepEqual([names(r), canSound('A', 'time'), canSound('A', 'whistle')], [['소리 안내'], false, false]);
await flush(); assert.deepEqual([storage.get('kickday.sound'), storage.get('kickday.voice.score')], ['off', 'off']);
await act(async () => r.unmount());
fresh('admin', {}, false); V.device.korean = async () => false;
r = await settings();
assert.deepEqual(names(r), ['소리 안내', '경기 휘슬']); assert.ok(texts(r).some((t) => t.includes('휘슬만 울려요')));
await act(async () => r.unmount());
fresh('member', {}, null); r = await settings();
assert.deepEqual([names(r), log], [[], []], '팀원에게 보이거나 음성을 준비함');
await act(async () => r.unmount());
fresh('admin'); r = await show(React.createElement(SoundSwitch));
V.say('A', score); await press(r, '소리 안내');
assert.deepEqual(said(), ['점수', '끊음'], '매치데이에서 껐는데 계속 말함');
console.log('check-voice OK');
process.exit(0);
