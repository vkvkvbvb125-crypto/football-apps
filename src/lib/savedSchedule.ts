// 오프라인에서 볼 마지막 일정 (시안 72). 기기에는 경기 시각·장소·상대와 '내' 참석 응답만 둔다.
// 계좌번호, 다른 사람의 투표·납부 상태는 넣지 않는다 — 넣을 칸을 여기서 골라 담는다(toSaved).
// 누구의 어느 팀 것인지 함께 적고, 화면은 지금 로그인한 사람·소속과 맞을 때만 보여 준다(features/offline/useMySchedule).
// 로그아웃·계정 삭제·계정 전환·팀에서 나감 → 지운다. 점검: node scripts/check-offline.mjs
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AttendanceStatus } from '../types/database';

const KEY = 'kickday.schedule';
const GRACE_MS = 3 * 3600_000; // 홈과 같이 시작하고 3시간까지는 다음 경기로 본다
const MAX = 20;
const FORMAT = 2; // 주인을 끝까지 확인할 수 없는 예전 형식(1)은 읽지 않고 지운다

export interface SavedMatch {
  id: string;
  match_date: string;
  location: string | null;
  opponent_name: string | null;
  myVote: AttendanceStatus | null;
}
export interface SavedSchedule {
  format: typeof FORMAT;
  userId: string;
  teamId: string;
  membershipId: string;
  teamName: string;
  savedAt: string;
  matches: SavedMatch[];
}
type Source = Omit<SavedMatch, 'myVote' | 'opponent_name'> & { opponent_name?: string | null; location_pending: boolean; votes: { team_member_id: string; status: AttendanceStatus }[] };

/** undefined = 아직 기기에서 읽지 않음, null = 저장된 일정 없음 */
export const useSavedSchedule = create<{ saved: SavedSchedule | null | undefined }>(() => ({ saved: undefined }));

export const upcoming = <M extends { match_date: string }>(matches: M[], now = Date.now()) =>
  matches.filter((m) => Date.parse(m.match_date) >= now - GRACE_MS).sort((a, b) => Date.parse(a.match_date) - Date.parse(b.match_date));

export function toSaved(who: { userId: string; teamId: string; teamName: string; membershipId: string }, matches: Source[], now = Date.now()): SavedSchedule {
  return {
    format: FORMAT,
    userId: who.userId,
    teamId: who.teamId,
    membershipId: who.membershipId,
    teamName: who.teamName,
    savedAt: new Date(now).toISOString(),
    matches: upcoming(matches, now).slice(0, MAX).map((m) => ({
      id: m.id,
      match_date: m.match_date,
      location: m.location_pending ? null : m.location,
      opponent_name: m.opponent_name ?? null,
      myVote: m.votes.find((v) => v.team_member_id === who.membershipId)?.status ?? null,
    })),
  };
}

// 저장·지우기는 부른 순서대로 — 로그아웃으로 지운 뒤에 먼저 떠난 저장이 끝나 되살아나지 않게
let queue: Promise<unknown> = Promise.resolve();
const inOrder = (job: () => Promise<unknown>) => (queue = queue.then(job).catch(() => {}));

export function saveSchedule(saved: SavedSchedule) {
  useSavedSchedule.setState({ saved });
  return inOrder(() => AsyncStorage.setItem(KEY, JSON.stringify(saved)));
}
export function clearSchedule() {
  useSavedSchedule.setState({ saved: null });
  return inOrder(() => AsyncStorage.removeItem(KEY));
}
/** 우리가 적은 모양 그대로일 때만 읽는다 */
function parse(raw: string | null): SavedSchedule | null {
  try {
    const s = JSON.parse(raw ?? 'null') as SavedSchedule | null;
    const text = (x: unknown) => typeof x === 'string' && x.length > 0;
    const ok = s?.format === FORMAT && [s.userId, s.teamId, s.membershipId, s.teamName].every(text) && !Number.isNaN(Date.parse(s.savedAt))
      && Array.isArray(s.matches) && s.matches.every((m) => text(m?.id) && !Number.isNaN(Date.parse(m.match_date)));
    return ok ? s : null;
  } catch {
    return null;
  }
}
export async function loadSchedule(): Promise<SavedSchedule | null> {
  if (useSavedSchedule.getState().saved === undefined) {
    const raw = await AsyncStorage.getItem(KEY).catch(() => null);
    const disk = parse(raw);
    if (useSavedSchedule.getState().saved === undefined) { // 읽는 사이 새로 저장했으면 그것이 최신
      if (raw && !disk) await clearSchedule(); // 예전 형식·깨진 값
      else useSavedSchedule.setState({ saved: disk });
    }
  }
  return useSavedSchedule.getState().saved ?? null;
}
/** 조건에 맞지 않으면 지운다 — 다른 계정의 것, 이제 내 팀이 아닌 것 */
export async function keepScheduleIf(ok: (s: SavedSchedule) => boolean) {
  const saved = await loadSchedule();
  if (saved && !ok(saved)) await clearSchedule();
}

/** '오전 9시 40분' · '어제 오후 8시' · '12월 22일 오후 8시 5분' */
export function savedAtLabel(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ago = Math.round((day(now) - day(d)) / 86_400_000);
  const h = d.getHours();
  const time = `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${d.getMinutes() ? ` ${d.getMinutes()}분` : ''}`;
  return ago === 0 ? time : ago === 1 ? `어제 ${time}` : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
}
