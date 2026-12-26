// 홈 안내(처음 한 번) — 언제 뜨고 어디까지 봤는지. 그리는 것은 HomeTour, 시작 조건은 useHomeTour. 점검: node scripts/check-home-tour.mjs
// 팀이 없던 사람이 방금 팀을 만들거나 들어왔을 때만 볼 차례가 된다. 이미 팀이 있는 채로 열린 계정은 본 것으로 적는다.
// 단계마다 보여 준 순간 적으므로, 도중에 앱이 꺼지면 다음에는 남은 단계만 보인다. 기록은 계정별로 이 기기에만 있다.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createRef } from 'react';
import type { ScrollView, View } from 'react-native';
import { create } from 'zustand';
import { useAuthStore } from '../auth/stores/authStore';
import { useTeamStore } from '../team/stores/teamStore';

export type Step = 'attend' | 'split' | 'settle' | 'schedule';
export const STEPS: Step[] = ['attend', 'split', 'settle', 'schedule'];
/** 홈의 모습: 경기 카드가 있다 · 있지만 투표가 마감됐다 · 잡힌 경기가 없다 */
export type Scene = 'match' | 'closed' | 'empty';

/** 짚을 버튼 — 홈이 ref 로 붙인다. 화면에 없으면 그 단계는 건너뛴다 */
export const targets: Record<Step, React.RefObject<View | null>> = { attend: createRef(), split: createRef(), settle: createRef(), schedule: createRef() };
export const homeScroll = createRef<ScrollView>();

interface Run {
  scene: Scene;
  steps: Step[];
  i: number;
  /** 이 앞에 이미 본 단계 수와 전체 수 — '2/4' */
  from: number;
  total: number;
}
interface TourState {
  /** 이 계정이 본 단계. null 이면 아직 모른다 */
  seen: Step[] | null;
  run: Run | null;
  start: (scene: Scene) => void;
  next: () => void;
  /** 건너뛰기·뒤로 가기 — 남은 단계도 다시 띄우지 않는다 */
  skip: () => void;
  /** 화면을 떠나는 등 볼 수 없게 됐다 — 남은 단계는 홈에 돌아오면 이어서 */
  stop: () => void;
  /** 설정의 '홈 안내 다시 보기' */
  replay: () => void;
}

const PREFIX = 'kickday.tour.';
export const tourKey = (userId: string) => PREFIX + userId;
/** 로그아웃하면 지운다 — 이름에 계정 번호가 들어 있다. 다시 로그인하면 이미 본 계정으로 여긴다. 그때 지우지 못했으면 다음에 켜거나 로그인할 때(mine 만 남기고) 다시 지운다 */
export const forgetTours = async (mine?: string) => {
  for (const key of await AsyncStorage.getAllKeys().catch(() => [])) if (key.startsWith(PREFIX) && (!mine || key !== tourKey(mine))) await AsyncStorage.removeItem(key).catch(() => {});
};
const me = () => useAuthStore.getState().session?.user.id;
// 저장하지 못해도 안내는 진행한다. 기록이 없으면 다음에 열 때 이미 본 계정으로 여긴다
const save = (seen: Step[]) => { const id = me(); if (id) void AsyncStorage.setItem(tourKey(id), JSON.stringify(seen)).catch(() => {}); };

export const useTour = create<TourState>((set, get) => {
  const see = (steps: Step[]) => {
    const seen = STEPS.filter((s) => steps.includes(s) || get().seen?.includes(s));
    set({ seen });
    save(seen);
  };
  return {
    seen: null,
    run: null,
    start: (scene) => {
      const { seen, run } = get();
      if (!seen || run) return;
      // 경기가 없으면 참석 버튼이 놓일 자리만 설명하고, 나머지는 버튼이 생긴 뒤에 이어 간다
      const left = (scene === 'empty' ? STEPS.slice(0, 1) : STEPS).filter((s) => !seen.includes(s));
      if (left.length === 0) return;
      const steps = left.filter((s) => targets[s].current);
      if (steps.length === 0) return see(left);
      set({ run: { scene, steps, i: 0, from: seen.length, total: scene === 'empty' ? STEPS.length : seen.length + steps.length } });
      see([steps[0]]);
    },
    next: () => {
      const { run } = get();
      if (!run) return;
      const step = run.steps[run.i + 1];
      set({ run: step ? { ...run, i: run.i + 1 } : null });
      see(step ? [step] : run.scene === 'empty' ? [] : STEPS);
    },
    skip: () => {
      if (!get().run) return;
      set({ run: null });
      see(STEPS);
    },
    stop: () => { if (get().run) set({ run: null }); },
    replay: () => { set({ seen: [], run: null }); save([]); },
  };
});

useTeamStore.subscribe((s, prev) => {
  if (!s.activeTeam) { // 로그아웃·계정 전환·팀에서 나감
    if (prev.activeTeam) useTour.setState({ seen: null, run: null });
    return;
  }
  const id = me();
  if (prev.activeTeam || !id) return;
  void forgetTours(id);
  const joined = prev.loaded && !prev.membershipsFailed; // 팀이 없는 것을 확인한 뒤에 생겼다
  void AsyncStorage.getItem(tourKey(id)).catch(() => null).then((raw) => {
    if (me() !== id || !useTeamStore.getState().activeTeam || useTour.getState().seen) return;
    let seen = joined ? [] : STEPS;
    try { if (raw) seen = STEPS.filter((x) => (JSON.parse(raw) as string[]).includes(x)); } catch { /* 깨진 기록은 없는 것으로 */ }
    useTour.setState({ seen });
    if (!raw) save(seen);
  });
});

/** 말풍선 문구 — 제목은 무엇을 하는 버튼인지, 설명은 누르면 어떻게 되는지 */
export function tourText(step: Step, scene: Scene, isAdmin: boolean): { title: string; body: string } {
  switch (step) {
    case 'attend':
      if (scene === 'empty') {
        return isAdmin
          ? { title: '경기를 만들면 참석을 받아요', body: "누르면 날짜와 시간을 정하는 화면이 열려요. 경기를 만들면 이 자리에 '참석' 버튼이 생기고, 나머지 버튼도 그때 알려 드려요." }
          : { title: '참석 버튼은 여기에 생겨요', body: "팀장이 경기를 만들면 이 자리에 '참석' 버튼이 생겨요. 나머지 버튼도 그때 알려 드려요." };
      }
      return scene === 'closed'
        ? { title: '참석은 여기서 알려요', body: "이번 경기는 투표가 마감돼 내 응답만 보여요. 다음 경기부터 이 자리에 '참석' 버튼이 생기고, 누르면 참석 인원에 바로 더해져요." }
        : { title: '참석은 여기서 알려요', body: '누르면 이번 경기 참석 인원에 바로 더해져요. 정원이 찼으면 대기로 들어가고, 자리가 나면 참석으로 바뀌어요.' };
    case 'split':
      return isAdmin
        ? { title: '팀은 매치데이에서 나눠요', body: "자체전 전날부터 누르면 편성 화면이 열려요. 거기서 '팀\u00A0나누기'를 누르면 참석한 사람을 팀별로 나눠 줘요." }
        : { title: '내 팀은 매치데이에서 봐요', body: '자체전 전날부터 누르면 팀장이 나눈 팀이 보여요. 내가 어느 팀인지 여기서 확인해요.' };
    case 'settle':
      return isAdmin
        ? { title: '구장비는 정산에서 나눠요', body: '누르면 이번 경기 비용이 열려요. 구장비를 적으면 한 사람이 낼 금액이 나오고, 경기가 시작된 뒤 정산을 만들 수 있어요.' }
        : { title: '낼 돈은 정산에서 봐요', body: '팀장이 정산을 만들면 여기서 내가 낼 금액과 계좌가 보여요. 보낸 뒤에는 송금했다고 알릴 수 있어요.' };
    case 'schedule':
      return isAdmin
        ? { title: '한 달 경기는 일정에서 봐요', body: '누르면 달력이 열리고, 날짜를 고르면 그날 경기가 보여요. 새 경기도 여기서 만들 수 있어요.' }
        : { title: '한 달 경기는 일정에서 봐요', body: '누르면 달력이 열려요. 날짜를 고르면 그날 경기가 보여요.' };
  }
}
