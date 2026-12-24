// 푸시 탭 → 화면 이동 대상 점검: node scripts/check-push-target.ts  (Node 22.6+ 타입 스트리핑)
import assert from 'node:assert/strict';
import { pushTarget } from '../src/features/notifications/utils/pushTarget.ts';

assert.equal(pushTarget({ teamId: 't1', screen: 'Settlement' }, 't1'), 'Settlement');
assert.equal(pushTarget({ screen: 'Attendance' }, 't1'), 'Attendance');          // teamId 없는 옛 알림
assert.equal(pushTarget({ teamId: 't2', screen: 'Settlement' }, 't1'), 'Home');   // 다른 팀 알림 → 홈
assert.equal(pushTarget({ teamId: 't1', screen: 'Login' }, 't1'), null);          // 모르는 화면
assert.equal(pushTarget({ teamId: 't1' }, 't1'), null);
assert.equal(pushTarget(null, 't1'), null);
assert.equal(pushTarget('Settlement', 't1'), null);
assert.equal(pushTarget({ teamId: 't1', screen: 'Matchday' }, 't1'), 'Matchday');
assert.equal(pushTarget({ teamId: 't1', screen: 'Assignment' }, 't1'), 'Matchday'); // 경기운영 탭 시절 알림
assert.equal(pushTarget({ teamId: 't1', screen: 'Team' }, 't1'), 'Announcements');       // 새 공지
assert.equal(pushTarget({ teamId: 't1', screen: 'Attendance', title: '킥데이 FC 경기 취소' }, 't1'), 'Notifications'); // 취소된 경기는 알림함에만 남는다
assert.equal(pushTarget({ teamId: 't2', screen: 'Attendance', title: '남의 팀 경기 취소' }, 't1'), 'Home');
console.log('check-push-target OK');
