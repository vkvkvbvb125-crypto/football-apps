// 승격 알림 수거·발송·확정. Deno/Node 어디서나 돈다(외부 import 없음) → scripts/check-promotion-deliver.mjs 가 실제로 실행해 본다.
// 상태 규칙은 20261220000700, 소유권(claim_id)은 20261220000800 주석 참고.
type Claimed = { id: string; claim_id: string; team_id: string; push_token: string | null; push: boolean; title: string; body: string };
type Ticket = { status?: string; details?: { error?: string } };
type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const PUSH_URL = 'https://exp.host/--/api/v2/push/send';

// DB 일시 오류로 실패분 되돌리기가 빠지지 않게 몇 번 다시 부른다
async function rpcRetry(rpc: Rpc, fn: string, args: Record<string, unknown>, tries = 3) {
  let error: { message: string } | null = null;
  for (let i = 0; i < tries; i++) {
    ({ error } = await rpc(fn, args));
    if (!error) return null;
  }
  return error;
}

export async function deliverPromotions(rpc: Rpc, teamId: string | null, fetchFn: typeof fetch = fetch) {
  const { data: claimed, error: claimError } = await rpc('claim_waitlist_promotions', { p_team_id: teamId });
  if (claimError) return { status: 500, body: { error: claimError.message } };
  const rows = (claimed ?? []) as Claimed[];
  // 호출당 claim_id 하나. start·finish 는 이걸 가진 행만 처리 → 5분 넘겨 다른 실행이 다시 가져간 건은 보내지도 확정하지도 않는다
  const claimId = rows[0]?.claim_id ?? null;

  // 토큰 없음·push=false → 푸시 없이 알림함만 확정
  const done = rows.filter((r) => !(r.push && r.push_token)).map((r) => r.id);
  const pushes = rows.filter((r) => r.push && r.push_token);
  let sent = 0;
  let retried = 0;
  let releaseFailed = false;
  for (let i = 0; i < pushes.length; i += 100) {
    let chunk = pushes.slice(i, i + 100); // Expo 요청당 최대 100건
    const retry: string[] = [];
    // 요청 직전 표시. 실패하면 이 묶음은 보내지 않는다(표시 없이 남은 행은 다음 실행이 다시 푸시)
    const { data: started, error: startError } = await rpc('start_waitlist_push', { p_claim_id: claimId, p_ids: chunk.map((r) => r.id) });
    if (startError) {
      console.error('notify-promotion start', startError);
      retry.push(...chunk.map((r) => r.id));
    } else {
      // 소유권을 잃은 행(다른 실행이 다시 수거)은 빼고 보낸다
      const owned = new Set(((started ?? []) as { id: string }[]).map((r) => r.id));
      chunk = chunk.filter((r) => owned.has(r.id));
    }
    if (!startError && chunk.length > 0) {
      try {
        const res = await fetchFn(PUSH_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(
            chunk.map((r) => ({ to: r.push_token, title: r.title, body: r.body, sound: 'default', channelId: 'default', priority: 'high', data: { teamId: r.team_id, screen: 'Attendance' } }))
          ),
        });
        if (!res.ok) throw new Error(`push ${res.status}`);
        const tickets = (await res.json())?.data as Ticket[] | undefined;
        if (!Array.isArray(tickets)) throw new Error('push 응답에 티켓 없음');
        chunk.forEach((r, j) => {
          const t = tickets[j];
          if (t?.status === 'ok') {
            done.push(r.id);
            sent++;
          } else if (t?.details?.error === 'DeviceNotRegistered') {
            done.push(r.id); // 앱 삭제 등으로 다시 보내도 안 감 → 알림함만
          } else {
            retry.push(r.id);
          }
        });
      } catch (err) {
        console.error('notify-promotion push', err);
        retry.push(...chunk.map((r) => r.id));
      }
    }
    // 실패분은 성공분 확정과 따로, 바로 되돌린다 → 뒤의 확정이 실패해도 재시도가 남는다
    if (retry.length > 0) {
      retried += retry.length;
      const err = await rpcRetry(rpc, 'finish_waitlist_promotions', { p_claim_id: claimId, p_done: [], p_retry: retry });
      if (err) {
        console.error('notify-promotion release', err);
        releaseFailed = true;
      }
    }
  }

  // 실패하면 행은 claimed_at 이 남아 5분 뒤 다시 수거된다: 푸시가 나간 건 push=false(알림함만), 안 나간 건 다시 푸시
  if (done.length > 0) {
    const { error: finishError } = await rpc('finish_waitlist_promotions', { p_claim_id: claimId, p_done: done, p_retry: [] });
    if (finishError) {
      console.error('notify-promotion finish', finishError);
      return { status: 500, body: { error: finishError.message, sent, retry: retried } };
    }
  }
  const status = releaseFailed ? 500 : retried > 0 ? 502 : 200;
  return { status, body: { sent, retry: retried } };
}
