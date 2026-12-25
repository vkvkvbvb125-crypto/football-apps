import { create } from 'zustand';

// 홈 안내와 개별 카드가 전체 화면 전환과 동시에 움직이지 않게 한다.
// asking: 답을 기다리는 로그인·가입(제공사 이름, 'email', 'join', 비밀번호 재설정은 'recovery'). 화면을 나갔다 와도 남아 있어 두 로그인이 겹치지 않는다.
export const useHandoff = create(() => ({ active: false, asking: null as string | null }));

// 저장된 세션과 이메일 링크는 사용자가 직접 요청한 로그인이 아니다.
export const loginAsked = () => !!useHandoff.getState().asking;

let turn = 0;
/** 로그인·가입·비밀번호 재설정은 한 번에 하나 — 모두 세션을 세우거나 지금 세션의 계정을 바꾼다. 성공하면 전환이 끝날 때까지 진행 표시를 남긴다(LoginHandoff 가 푼다) */
export async function askingLogin<T>(who: string, job: () => Promise<T>): Promise<T> {
  if (loginAsked()) throw new Error('다른 로그인을 확인하고 있어요. 잠시만 기다려 주세요');
  const mine = ++turn;
  useHandoff.setState({ asking: who });
  try {
    return await job();
  } finally {
    if (mine === turn && !useHandoff.getState().active) useHandoff.setState({ asking: null });
  }
}
