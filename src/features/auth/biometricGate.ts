// 생체인증 잠금 판단 — RN 없이 도는 순수 함수라 scripts/check-biometric-gate.ts가 직접 부른다.
// open: 그냥 연다 / prompt: 생체인증을 한 번 띄운다 / signOut: 이 기기 세션을 지우고 로그인 화면으로
export type Gate = 'open' | 'prompt' | 'signOut';

/** 앱을 열 때: 저장된 세션이 있고 잠금이 켜져 있을 때만 막는다. 켜 뒀는데 기기가 이제 못 하면(생체 삭제 등) 열어주지 않는다 */
export function gateOnLaunch(hasSession: boolean, enabled: boolean, available: boolean): Gate {
  if (!hasSession || !enabled) return 'open';
  return available ? 'prompt' : 'signOut';
}

/** 생체인증 결과: 성공만 연다. 실패·취소·오류는 다시 묻지 않고 로그인 화면으로(무한 재시도 없음) */
export function gateAfterPrompt(success: boolean): Gate {
  return success ? 'open' : 'signOut';
}
