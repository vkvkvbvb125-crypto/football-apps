// 매치데이 음성 안내 — 말하는 것은 앱에서 여기만 한다. 정해진 문장(voiceLines.ts)을 읽을 뿐 판정은 하지 않는다.
// 휘슬이 먼저, 안내는 한 번에 하나, 늦으면 버린다. 점검: node scripts/check-voice.mjs (소리 없이)
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { create } from 'zustand';
import { canSound, onSoundChange, useSound } from './sound';
import { lineBetween, scoreLine, type Line, type Moment } from './voiceLines';
import { device as whistleDevice, quietAt, whistling } from './whistle';

// 불러오는 순간 기기 모듈을 찾아 없으면 던진다 — 모듈이 있을 때만, 쓸 때 불러온다
const speech = () => require('expo-speech') as typeof import('expo-speech');
/** 기기 호출만 모은 곳 — 점검과 미리보기가 바꿔 끼운다 */
export const device = {
  /** 한국어 음성이 있는가. 없는데 말하게 하면 다른 언어 음성이 읽는다 */
  korean: async () => !!requireOptionalNativeModule('ExpoSpeech') && (await speech().getAvailableVoicesAsync()).some((v) => /^ko/i.test(v.language)),
  speak: (text: string, done: () => void) => speech().speak(text, { language: 'ko-KR', onDone: done, onStopped: done, onError: done }),
  stop: () => { void speech().stop(); },
  active: () => AppState.currentState === 'active',
  /** 화면이 저절로 꺼지면 타이머도 안내도 멈춘다. expo 에 들어 있는 모듈이라 패키지를 더하지 않는다 */
  awake: async (on: boolean) => {
    const m = requireOptionalNativeModule<{ activate: (tag: string) => Promise<unknown>; deactivate: (tag: string) => Promise<unknown> }>('ExpoKeepAwake');
    await (on ? m?.activate('matchday') : m?.deactivate('matchday'));
  },
};

/** 한국어 음성이 있는가. null = 아직 모름(말하지 않는다) */
export const useVoice = create<{ korean: boolean | null }>(() => ({ korean: null }));
/** 팀장 기기에서만 부른다. 말하지 않고 음성이 있는지만 본다. 없었으면 부를 때마다 다시 본다(그사이 내려받았을 수 있다) */
export async function findVoice() {
  if (useVoice.getState().korean) return;
  const korean = await Promise.resolve().then(device.korean).catch(() => false);
  useVoice.setState({ korean });
}

/** 이만큼 기다려도 차례가 안 오면 버린다 */
const WAIT = { time: 3000, score: 8000, end: 12_000 };
/** 끝났다는 소식이 안 와도 다음 안내를 막지 않게 */
const LONGEST = 12_000;
const kind = (l: Line) => (l.end ? 'end' : l.item === 'time' ? 'time' : 'score');
type Waiting = Line & { teamId: string; until: number };
let waiting: Waiting[] = [];
let talking: { teamId: string; item: Line['item']; until: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function hush() {
  if (!talking) return;
  talking = null;
  try { device.stop(); } catch { /* 멈출 것이 없다 */ }
}
function next(now = Date.now()) {
  clearTimeout(timer);
  waiting = waiting.filter((l) => l.until >= now && canSound(l.teamId, l.item));
  const line = (['end', 'time', 'score'] as const).map((k) => waiting.find((l) => kind(l) === k)).find(Boolean);
  if (!line) return;
  const free = Math.max(quietAt(), talking?.until ?? 0);
  if (free > now) { timer = setTimeout(next, free - now); return; }
  waiting = waiting.filter((l) => l !== line);
  if (!device.active()) return next(now); // 다른 앱이나 통화 화면을 보는 중 — 버린다
  const mine = { teamId: line.teamId, item: line.item, until: now + LONGEST };
  talking = mine;
  const done = () => { if (talking === mine) { talking = null; next(); } };
  try { device.speak(line.text, done); } catch { done(); }
}

export function say(teamId: string, line: Line, now = Date.now()) {
  if (!canSound(teamId, line.item) || !useVoice.getState().korean) return;
  if (line.end) { waiting = []; hush(); }
  waiting = [...waiting.filter((l) => kind(l) !== kind(line)), { ...line, teamId, until: now + WAIT[kind(line)] }];
  next(now);
}

whistling.start = () => { hush(); next(); };
onSoundChange(() => {
  if (talking && !canSound(talking.teamId, talking.item)) hush();
  next();
});

/** 마지막 입력 뒤 이만큼 조용하면 점수를 말한다 — 이어진 득점과 취소를 묶는다 */
const SETTLE = 2000;
/** 팀장 기록 화면에서 쓴다. ours = 이 기기에서 이 경기 타이머를 썼다, known = 이전 기록을 읽었다 */
export function useAnnouncer(teamId: string, now: Moment, ours: boolean, known: boolean) {
  const on = useSound((s) => s.all === true && (s.time === true || s.score === true || s.result === true));
  useEffect(() => {
    if (!on || !canSound(teamId, 'all')) return;
    void Promise.resolve(whistleDevice.loud()).catch(() => {});
    void findVoice();
  }, [teamId, on]);

  const was = useRef(now);
  const told = useRef(now.sides);
  const following = useRef(false);
  useEffect(() => {
    const line = lineBetween(was.current, now);
    was.current = now;
    if (!line || !ours || (line.end && !known)) return;
    if (line.end) told.current = now.sides;
    say(teamId, line);
  });
  const total = now.sides.map((s) => s.score).join();
  useEffect(() => {
    const first = !following.current;
    following.current = ours && known;
    if (first || !following.current) { told.current = now.sides; return; } // 처음 읽은 점수는 새 득점이 아니다
    const id = setTimeout(() => {
      const line = scoreLine(told.current, now.sides);
      told.current = now.sides;
      if (line) say(teamId, line);
    }, SETTLE);
    return () => clearTimeout(id);
  }, [total, ours, known]);

  const awake = now.running && on;
  useEffect(() => {
    if (!awake || !canSound(teamId, 'all')) return;
    void device.awake(true).catch(() => {});
    return () => void device.awake(false).catch(() => {});
  }, [teamId, awake]);
}
