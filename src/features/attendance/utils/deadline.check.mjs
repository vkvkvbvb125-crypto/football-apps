// 투표 마감 변환 검사 (H4). 실행: TZ=Asia/Seoul node src/features/attendance/utils/deadline.check.mjs
// Node 22.18+ / 24는 .ts를 바로 import한다(type stripping).
import assert from 'node:assert/strict';
import { deadlineIsoToLocalText, localTextToDeadlineIso } from './deadline.ts';

const iso = '2026-12-18T10:30:00.000Z';
// 열고 → 아무것도 안 바꾸고 저장해도 같은 시각이어야 한다 (어느 시간대든)
assert.equal(localTextToDeadlineIso(deadlineIsoToLocalText(iso)), iso);
if (process.env.TZ === 'Asia/Seoul') assert.equal(deadlineIsoToLocalText(iso), '2026-12-18 19:30');
assert.equal(deadlineIsoToLocalText(null), '');
assert.equal(localTextToDeadlineIso(''), null);
assert.equal(localTextToDeadlineIso('2026-12-18'), null);
console.log('deadline ok');
