// 주 버튼 상태 계산 (순수 함수 — scripts/check-button-state.ts 로 점검)
export function buttonState(p: { label: string; disabled?: boolean; loading?: boolean; loadingLabel?: string; done?: boolean }) {
  const loading = !!p.loading;
  const done = !!p.done && !loading;
  return {
    /** 진행 중·완료면 다시 못 누른다 (중복 요청 막기) */
    blocked: !!p.disabled || loading || done,
    /** 흐리게는 '아직 누를 수 없음'일 때만 — 진행 중·완료는 또렷하게 */
    dimmed: !!p.disabled && !loading && !done,
    text: loading ? (p.loadingLabel ?? p.label) : p.label,
    busy: loading,
    done,
  };
}
