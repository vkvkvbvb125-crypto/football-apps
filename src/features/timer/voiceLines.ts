// 음성 안내 문장 — 값을 받아 문장만 돌려준다(소리·화면·저장 없음). 언제 말할지와 이유: docs/voice-referee/design.md
import type { SoundItem } from './sound';

export interface Line {
  item: Exclude<SoundItem, 'all' | 'whistle'>;
  text: string;
  /** 쿼터·경기 종료 — 기다리던 다른 안내를 대신한다 */
  end?: boolean;
}
export interface SideScore { label: string; score: number }
/** 기록 화면의 한 순간 */
export interface Moment { quarter: number; minutes: number; left: number; running: boolean; sides: SideScore[] }

const MARKS: [seconds: number, text: string][] = [[300, '5분'], [60, '1분'], [30, '30초']];
/** 이보다 늦게 알아챘으면(앱이 잠들었다 돌아옴) 말하지 않는다(초) */
const LATE = 2;

/** 상대 팀 이름은 사람이 적은 것 — 기호를 빼고, 읽을 것이 없거나 너무 길면 '상대 팀'. 숫자로 끝나면 점수와 붙지 않게 '팀' */
export function sayable(label: string) {
  const name = label.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!/\p{L}/u.test(name) || name.length > 12) return '상대 팀';
  return /\p{N}$/u.test(name) ? `${name} 팀` : name;
}
const scores = (sides: SideScore[]) => sides.map((s) => `${sayable(s.label)} ${s.score}점`).join(', ');

/** 앞 순간과 지금 사이에 말할 것 — 남은 시간이 표시를 지났거나, 가던 쿼터가 끝났다 */
export function lineBetween(was: Moment, now: Moment): Line | null {
  if (!was.running) return null;
  const over = now.quarter === was.quarter ? now.left === 0 && was.left > 0 && was.left <= LATE : now.quarter > was.quarter;
  if (over) return { item: 'score', end: true, text: `${was.quarter}쿼터 종료, ${scores(now.sides)}입니다.` };
  if (!now.running || now.quarter !== was.quarter) return null;
  const mark = MARKS.find(([s]) => was.left > s && now.left <= s && now.left > s - LATE && s * 2 <= now.minutes * 60);
  return mark ? { item: 'time', text: `남은 시간, ${mark[1]}입니다.` } : null;
}

/** 마지막으로 말한 점수에서 달라졌을 때. 넣었다 바로 취소해 그대로면 없다 */
export function scoreLine(told: SideScore[], now: SideScore[]): Line | null {
  if (now.every((s, i) => s.score === told[i]?.score)) return null;
  const down = now.some((s, i) => s.score < (told[i]?.score ?? 0));
  return { item: 'score', text: `${down ? '스코어 정정' : '현재 스코어'}, ${scores(now)}입니다.` };
}

export function resultLine(sides: SideScore[]): Line {
  const top = Math.max(...sides.map((s) => s.score));
  const best = sides.filter((s) => s.score === top);
  const won = best.length === 1 && sayable(best[0].label);
  const how = sides.length === 2 ? (won ? `${won} 승리입니다.` : '무승부입니다.') : `최다 득점은 ${won ? `${won}입니다.` : '동점입니다.'}`;
  return { item: 'result', end: true, text: `경기 종료, ${scores(sides)}. ${how}` };
}
