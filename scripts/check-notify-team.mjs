// notify-team 의 푸시 보내기 점검: node scripts/check-notify-team.mjs   (푸시 서버는 가짜. 실제로 보내지 않는다)
import assert from 'node:assert/strict';
import { sendPushes } from '../supabase/functions/notify-team/push.ts';
import { notifyMessage, toNotifyResult } from '../src/features/notifications/utils/notifyResult.ts';

console.error = () => {};
const to = (n) => Array.from({ length: n }, (_, i) => ({ to: `t${i}` }));
const okAll = async (_u, { body }) => Response.json({ data: JSON.parse(body).map(() => ({ status: 'ok' })) });
const sizes = [];
let r = await sendPushes(to(250), async (u, o) => (sizes.push(JSON.parse(o.body).length), okAll(u, o)));
assert.deepEqual([sizes, r.ok, r.data.length, r.dead], [[100, 100, 50], true, 250, []], 'Expo 는 한 번에 100건까지만 받는다');
// 앱을 지운 기기만 골라낸다. 다른 오류의 토큰은 남긴다
r = await sendPushes(to(3), async () => Response.json({ data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'error', details: { error: 'InvalidCredentials' } }] }));
assert.deepEqual([r.ok, r.dead], [true, ['t1']]);
// 한 묶음만 실패: 나머지 결과가 제자리에 있다
let n = 0;
r = await sendPushes(to(150), async (u, o) => { if (n++ === 0) throw new TypeError('fetch failed'); return okAll(u, o); });
assert.deepEqual([r.ok, r.data[0].status, r.data[99].status, r.data[100].status, r.dead], [true, 'error', 'error', 'ok', []]);
assert.match(notifyMessage(toNotifyResult({ recipients: 150, sent: 150, result: r }, 150)), /^150명 중 50명에게/);
// 전부 실패
for (const bad of [async () => { throw new TypeError('x'); }, async () => new Response('busy', { status: 503 }), async () => Response.json({ errors: [{ code: 'X' }] }, { status: 400 })]) {
  r = await sendPushes(to(2), bad);
  assert.deepEqual([r.ok, r.data.map((t) => t.status), r.dead], [false, ['error', 'error'], []]);
}
console.log('check-notify-team OK');
