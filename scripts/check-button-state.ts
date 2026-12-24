// 주 버튼 상태 점검: node scripts/check-button-state.ts
import assert from 'node:assert/strict';
import { buttonState } from '../src/components/buttonState.ts';

const idle = buttonState({ label: '로그인' });
assert.deepEqual([idle.blocked, idle.dimmed, idle.text, idle.busy, idle.done], [false, false, '로그인', false, false]);
// 진행 중: 눌림 막힘·낭독기 busy·진행 문구, 흐리지 않음 (disabled가 같이 와도)
const busy = buttonState({ label: '로그인', loading: true, loadingLabel: '로그인 중…', disabled: true });
assert.deepEqual([busy.blocked, busy.dimmed, busy.text, busy.busy], [true, false, '로그인 중…', true]);
// 문구가 없으면 원래 문구
assert.equal(buttonState({ label: '저장', loading: true }).text, '저장');
// 완료: 막힘·체크, 진행 중이면 완료보다 진행 중이 우선
assert.deepEqual([buttonState({ label: 'x', done: true }).blocked, buttonState({ label: 'x', done: true }).done], [true, true]);
assert.equal(buttonState({ label: 'x', done: true, loading: true }).done, false);
// 입력이 덜 됨: 막힘 + 흐림
assert.deepEqual([buttonState({ label: 'x', disabled: true }).blocked, buttonState({ label: 'x', disabled: true }).dimmed], [true, true]);
console.log('button-state ok');
