// 알림 발송 결과를 사실대로 — 대상 0명 / 푸시 0명 / 일부 / 전부. 점검: node scripts/check-notify-result.ts
// 푸시를 못 받은 사람에게도 앱 알림함에는 남는다 (notify-team 이 푸시보다 먼저 저장한다).

export interface NotifyResult {
  /** 알림 대상 수. 옛 서버는 팀 전체 발송의 대상 수를 알려 주지 않아 null */
  total: number | null;
  /** 푸시 서버가 받아 준 수 */
  pushed: number;
}

/** notify-team 응답 → 결과. asked = 앱이 지정한 대상 수 (팀 전체면 null) */
export function toNotifyResult(data: unknown, asked: number | null): NotifyResult {
  const d = (data ?? {}) as { recipients?: number; sentInApp?: number; sent?: number; result?: { data?: { status?: string }[]; errors?: unknown[] } | null };
  // sent 는 보내려 한 수다. 사람마다의 성공 여부는 푸시 서버 응답(result.data)에 있다
  const tickets = d.result?.data;
  const pushed = Array.isArray(tickets) ? tickets.filter((t) => t.status === 'ok').length : d.result?.errors ? 0 : d.sent ?? 0;
  return { total: d.recipients ?? d.sentInApp ?? asked, pushed };
}

/** 전부 받았으면 true */
export const allNotified = ({ total, pushed }: NotifyResult) => pushed > 0 && (total === null || pushed >= total);

export function notifyMessage(r: NotifyResult): string {
  const { total, pushed } = r;
  if (total === 0) return '알림을 받을 팀원이 없어요';
  if (allNotified(r)) return `${pushed}명에게 알림을 보냈어요`;
  if (pushed > 0) return `${total}명 중 ${pushed}명에게 푸시를 보냈어요. 나머지는 앱 알림함에서 볼 수 있어요`;
  return total === null ? '푸시를 받은 팀원이 없어요' : `푸시를 받은 팀원이 없어요. ${total}명의 앱 알림함에만 남겼어요`;
}
