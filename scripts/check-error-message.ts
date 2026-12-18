// node scripts/check-error-message.ts
import assert from 'node:assert';
import { toUserMessage } from '../src/lib/errorMessage.ts';

const fb = '실패했어요';
assert.equal(toUserMessage(new TypeError('Failed to fetch'), fb), '인터넷 연결을 확인한 뒤 다시 시도해주세요');
assert.equal(toUserMessage({ code: '42501', message: 'new row violates row-level security policy' }, fb), '권한이 없어요. 총무에게 확인해주세요');
assert.equal(toUserMessage({ code: 'PGRST301', message: 'JWT expired' }, fb), '로그인이 만료됐어요. 다시 로그인해주세요');
assert.equal(toUserMessage(new Error('총무만 정산을 만들 수 있습니다'), fb), '총무만 정산을 만들 수 있습니다');
assert.equal(toUserMessage(new Error('column x does not exist'), fb), fb);
assert.equal(toUserMessage(null, fb), fb);
assert.equal(toUserMessage('boom', fb), fb);
console.log('PASS errorMessage');
