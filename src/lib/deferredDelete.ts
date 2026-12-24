// 밀어서 지우기의 '되돌리기' — 화면이 아니라 앱이 들고 있어서, 안내한 시간 동안은 무엇을 해도 되돌릴 수 있다.
//  · 화면 이동, 다시 그림, 실시간 갱신, 다른 안내 문구, 팀 전환 → 그대로 유지. 지우기 요청은 항목 번호로만 하므로 어느 팀을 보고 있든 같다.
//  · 연달아 지움 → 앞서 지운 것도 시간을 처음부터 다시 센다. 안내에 적힌 개수 = 되돌릴 수 있는 개수.
//  · 앱이 뒤로 감 → 바로 지운다. 뒤에서는 타이머가 멈추거나 앱이 꺼질 수 있어, 미루면 '삭제했어요'가 거짓이 된다.
//  · 로그아웃 → 로그아웃하기 전에 바로 지운다. 로그인이 먼저 사라졌으면(만료·탈퇴) 보낼 수 없으니 지우지 않고 버린다 — 다른 계정으로 보내지 않게.
//  · 지우지 못하면 숨김을 풀어 목록에 되돌리고 알린다.
// 점검: node scripts/check-team-screens.mjs
import { AppState } from 'react-native';
import { create } from 'zustand';
import { hideUndo, showUndo, tell } from '../components/Toast';
import { errorText } from './useLock';

export const UNDO_MS = 4000;
type Job = { commit: () => Promise<unknown>; noun: string };

let waiting = new Map<string, Job>();
let timer: ReturnType<typeof setTimeout> | undefined;
/** 지운 것으로 보여 줄 id — 되돌리기를 기다리거나 지우는 중 */
export const useHidden = create<{ ids: string[] }>(() => ({ ids: [] }));
const unhide = (ids: string[]) => useHidden.setState((s) => ({ ids: s.ids.filter((x) => !ids.includes(x)) }));

const takeAll = () => {
  clearTimeout(timer);
  hideUndo();
  const jobs = [...waiting];
  waiting = new Map();
  return jobs;
};
/** 기다리던 것을 지금 모두 지운다 */
export const commitDeletes = () =>
  Promise.all(takeAll().map(([id, { commit, noun }]) => commit()
    .catch((e) => tell(errorText(e, `${noun}를 삭제하지 못했어요. 지워지지 않고 그대로 있어요`)))
    .finally(() => unhide([id]))));
/** 지우지 않고 모두 되살린다 */
export const undoDeletes = () => unhide(takeAll().map(([id]) => id));

export function deferDelete(id: string, commit: () => Promise<unknown>, noun: string) {
  if (useHidden.getState().ids.includes(id)) return;
  waiting.set(id, { commit, noun });
  useHidden.setState((s) => ({ ids: [...s.ids, id] }));
  clearTimeout(timer);
  timer = setTimeout(() => void commitDeletes(), UNDO_MS);
  const n = waiting.size;
  showUndo({ message: n > 1 ? `${noun} ${n}개를 삭제했어요` : `${noun}를 삭제했어요`, actionLabel: n > 1 ? '모두 되돌리기' : '되돌리기', onAction: undoDeletes });
}

AppState.addEventListener('change', (s) => { if (s === 'background') void commitDeletes(); });
