import { useEffect, useReducer, useRef } from 'react';

/**
 * 저장 중 두 번 누름 막기 — 화면이 다시 그려지기 전에 눌린 두 번째도 막도록 ref 로 잡는다.
 * key 가 다르면 동시에 진행할 수 있다 (여러 사람의 입금 확인을 이어서 누를 때).
 */
export function useLock() {
  const held = useRef(new Set<string>()).current;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  return {
    /** 화면(시트)이 아직 떠 있는가 — 응답이 오기 전에 닫았으면 안에 적은 오류를 아무도 못 본다 */
    alive: () => alive.current,
    busy: (key: string) => held.has(key),
    run: async (key: string, job: () => Promise<void>) => {
      if (held.has(key)) return;
      held.add(key);
      redraw();
      try {
        await job();
      } finally {
        held.delete(key);
        redraw();
      }
    },
  };
}

/** 우리가 쓴 한국어 안내면 그대로, 서버의 영어 오류면 대신할 문구 */
export const errorText = (e: unknown, fallback: string) => {
  const message = ((e as { message?: string } | null)?.message ?? '').replace(/^\w*Error: /, ''); // supabase 는 연결 오류 앞에 이름을 붙인다
  return /[가-힣]/.test(message) ? message.replace(/총무/g, '팀장') : fallback; // 서버 함수 안내는 아직 옛 이름을 쓴다
};
