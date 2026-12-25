import { create } from 'zustand';

// 홈 안내와 개별 카드가 전체 화면 전환과 동시에 움직이지 않게 한다.
export const useHandoff = create(() => ({ active: false }));

// 저장된 세션과 이메일 링크는 사용자가 직접 요청한 로그인이 아니다.
let pending = 0;
export const loginAsked = () => pending > 0;

export async function askingLogin<T>(job: () => Promise<T>): Promise<T> {
  pending++;
  try {
    return await job();
  } finally {
    pending--;
  }
}
