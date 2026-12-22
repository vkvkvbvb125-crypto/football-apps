// 생체인증 잠금 판단 점검: node scripts/check-biometric-gate.ts
import assert from 'node:assert/strict';
import { gateAfterPrompt, gateOnLaunch } from '../src/features/auth/biometricGate.ts';

// 세션 없음 → 잠글 게 없다 (설정·기기와 무관)
for (const enabled of [true, false]) for (const available of [true, false]) assert.equal(gateOnLaunch(false, enabled, available), 'open');
// 세션 있음 + 꺼짐 → 그냥 연다
assert.equal(gateOnLaunch(true, false, true), 'open');
assert.equal(gateOnLaunch(true, false, false), 'open');
// 세션 있음 + 켜짐 + 지원 → 한 번 묻는다
assert.equal(gateOnLaunch(true, true, true), 'prompt');
// 세션 있음 + 켜짐 + 미지원(웹·생체 삭제) → 로그인 화면
assert.equal(gateOnLaunch(true, true, false), 'signOut');
// 인증 성공/실패·취소
assert.equal(gateAfterPrompt(true), 'open');
assert.equal(gateAfterPrompt(false), 'signOut');
console.log('biometric-gate ok');
