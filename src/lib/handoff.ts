// 로그인 → 홈 전환이 도는 동안의 상태. 전환을 그리는 것은 features/auth/LoginHandoff 하나다.
import { createRef } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

/** flying: 전환이 도는 중 — 홈은 떠오르는 움직임 없이 제자리에 붙는다. landing: 공이 카드로 내려앉는 중 — 카드의 공은 닿을 때까지 숨는다 */
export const useHandoff = create(() => ({ flying: false, landing: false }));

/** 공이 내려앉을 곳 — 홈 경기 카드의 공 */
export const landing = createRef<View>();

let asking: 'form' | 'ball' | null = null;
/** 로그인 버튼을 눌러 기다리는 중인가. 앱을 켤 때의 자동 로그인, 메일 링크, 재설정은 여기에 걸리지 않는다 */
export const loginAsked = () => asking;

/** 로그인 요청을 감싼다. 실패하거나 취소하면 아무 일도 없다. from: 지금 화면에 공이 이미 있는가(간편 로그인) */
export async function askingLogin<T>(from: 'form' | 'ball', job: () => Promise<T>): Promise<T> {
  asking = from;
  try {
    return await job();
  } finally {
    asking = null;
  }
}
