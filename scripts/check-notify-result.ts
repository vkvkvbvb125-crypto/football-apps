// 알림 발송 결과 문구 점검: node scripts/check-notify-result.ts
import assert from 'node:assert/strict';
import { allNotified, notifyMessage, toNotifyResult } from '../src/features/notifications/utils/notifyResult.ts';

const ok = { status: 'ok' };
const bad = { status: 'error' };
const say = (data: unknown, asked: number | null) => { const r = toNotifyResult(data, asked); return [notifyMessage(r), allNotified(r)]; };

assert.deepEqual(say({ sent: 0, recipients: 0 }, null), ['알림을 받을 팀원이 없어요', false]); // 0명
assert.deepEqual(say({ sent: 2, recipients: 2, result: { data: [ok, ok] } }, 2), ['2명에게 알림을 보냈어요', true]); // 성공
assert.deepEqual(say({ sent: 2, recipients: 5, result: { data: [ok, bad] } }, 5), ['5명 중 1명에게 푸시를 보냈어요. 나머지는 앱 알림함에서 볼 수 있어요', false]); // 일부
assert.deepEqual(say({ sent: 2, recipients: 2, result: { data: [bad, bad] } }, 2), ['푸시를 받은 팀원이 없어요. 2명의 앱 알림함에만 남겼어요', false]); // 전부 실패
assert.deepEqual(say({ error: '푸시 전송 실패', sentInApp: 3, result: null }, null), ['푸시를 받은 팀원이 없어요. 3명의 앱 알림함에만 남겼어요', false]); // 502
// 지금 배포된 서버는 recipients 를 주지 않는다
assert.deepEqual(say({ sent: 0 }, 4), ['푸시를 받은 팀원이 없어요. 4명의 앱 알림함에만 남겼어요', false]);
assert.deepEqual(say({ sent: 0 }, null), ['푸시를 받은 팀원이 없어요', false]);
assert.deepEqual(say({ sent: 3, result: { data: [ok, ok, ok] } }, null), ['3명에게 알림을 보냈어요', true]);
assert.deepEqual(say({ sent: 3, result: { errors: [{}] } }, 3), ['푸시를 받은 팀원이 없어요. 3명의 앱 알림함에만 남겼어요', false]);
console.log('notify result ok');
