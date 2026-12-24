// Expo 푸시 보내기. Deno/Node 어디서나 돈다(외부 import 없음) → scripts/check-notify-team.mjs 가 실제로 실행해 본다.
type Ticket = { status: string; message?: string; details?: { error?: string } };

const PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** 메시지 순서대로 기기별 결과를 돌려준다. dead = 앱을 지워 더는 받을 수 없는 토큰. ok = 한 묶음이라도 푸시 서버가 받았다 */
export async function sendPushes(messages: { to: string }[], fetchFn: typeof fetch = fetch) {
  const data: Ticket[] = [];
  let ok = false;
  for (let i = 0; i < messages.length; i += 100) { // Expo 요청당 최대 100건
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetchFn(PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(chunk),
      });
      const tickets = (await res.json())?.data;
      if (!res.ok || !Array.isArray(tickets)) throw new Error(`push ${res.status}`);
      data.push(...chunk.map((_, j) => tickets[j] ?? { status: 'error' }));
      ok = true;
    } catch (err) {
      console.error('notify-team push', err);
      data.push(...chunk.map(() => ({ status: 'error' }))); // 이 묶음만 실패로 센다
    }
  }
  const dead = messages.filter((_, i) => data[i].details?.error === 'DeviceNotRegistered').map((m) => m.to);
  return { ok, data, dead };
}
