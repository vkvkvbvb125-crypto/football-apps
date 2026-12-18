// src/features/attendance/utils/deadline.ts
// 투표 마감 입력값("YYYY-MM-DD HH:mm", 기기 로컬 시간) <-> DB ISO(UTC) 변환.
// 편집 화면에서 UTC 문자열을 넣고 저장 때 로컬로 다시 읽으면 KST에서 9시간씩 당겨진다(H4).
// 순수 함수라 deadline.check.mjs로 검사한다.

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO(UTC) → DeadlinePicker 값 "YYYY-MM-DD HH:mm" (로컬 시간) */
export function deadlineIsoToLocalText(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** DeadlinePicker 값 "YYYY-MM-DD HH:mm" (로컬 시간) → ISO(UTC). 비었거나 형식이 틀리면 null */
export function localTextToDeadlineIso(text: string): string | null {
  const m = text.trim().match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  return new Date(y, mo - 1, d, h, mi, 0, 0).toISOString();
}
