// 알림함 점검 (시안 68): node scripts/check-notice.ts
// 앱이 실제로 보내는 알림 제목이 모두 알맞은 아이콘·화면으로 이어지는지, 다른 팀 알림은 이동하지 않는지, 오늘/이번 주 묶음.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describeNotice, groupNotices, noticeTime } from '../src/features/notifications/utils/notice.ts';
import { PUSH_SCREENS } from '../src/features/notifications/utils/pushTarget.ts';

process.env.TZ = 'Asia/Seoul';
const team = { id: 't1', name: '킥데이 정산' }; // 팀 이름에 알림 종류와 같은 말이 들어 있어도
const notice = (title: string, team_id = 't1') => ({ title, team_id, created_at: '2026-12-24T00:00:00Z' });

// ── 코드가 보내는 제목을 모두 찾아 확인한다 — 새 알림을 만들고 여기 이어 주지 않으면 실패한다 ──
const src = join(import.meta.dirname, '..');
const files = [...(readdirSync(join(src, 'src'), { recursive: true }) as string[]).map((f) => join('src', f)), ...(readdirSync(join(src, 'supabase/functions'), { recursive: true }) as string[]).map((f) => join('supabase/functions', f))].filter((f) => /\.tsx?$/.test(f));
const titles = new Set<string>();
for (const f of files) for (const m of readFileSync(join(src, f), 'utf8').matchAll(/`\$\{[^}`]*(?:\.name|teamName|team_name|name)\} ([^`]*)`/g)) if (/공지사항|정산|독촉|확정|안내|변경|취소|새 경기/.test(m[1])) titles.add(m[1].replace(/\$\{[^}]*\}/g, '3'));
assert.ok(titles.has('경기 취소') && titles.size >= 8, `보내는 알림 제목을 찾지 못함: ${[...titles]}`);
for (const t of titles) {
  const d = describeNotice(notice(`${team.name} ${t}`), team);
  assert.ok((d.screen || t === '경기 취소') && d.icon !== 'bell', `'${t}' 알림을 눌러도 갈 곳이 없음`);
  assert.equal(d.title, t, '보고 있는 팀 이름을 되풀이함');
}
const go = (t: string) => describeNotice(notice(`${team.name} ${t}`), team).screen;
assert.deepEqual([go('공지사항'), go('정산 요청'), go('참석 투표 독촉'), go('새 경기 4건')], ['Announcements', 'Settlement', 'Attendance', 'Attendance']);
assert.ok((['Settlement', 'Attendance'] as const).every((s) => PUSH_SCREENS.includes(s)), '푸시가 여는 탭과 다름');

// 다른 팀·팀을 모름·모르는 알림: 제목은 그대로, 이동하지 않는다
for (const [n, t] of [[notice('왕십리 정산 요청', 't2'), team], [notice('킥데이 정산 정산 요청'), undefined], [notice('점검 안내'), team]] as const) assert.deepEqual([describeNotice(n, t).screen, describeNotice(n, t).title], [null, n.title]);

// ── 묶음과 시각. 12월 24일은 목요일, 이번 주는 20일(일)부터 ──
const now = new Date('2026-12-24T10:00:00+09:00');
const at = (s: string) => ({ ...notice('x'), created_at: new Date(`${s}+09:00`).toISOString() });
const list = ['2026-12-24T00:00:00', '2026-12-23T23:59:00', '2026-12-20T00:00:00', '2026-12-19T23:59:00'].map(at);
assert.deepEqual(groupNotices(list, now).map((g) => [g.title, g.items.length]), [['오늘', 1], ['이번 주', 2], ['이전', 1]]);
assert.deepEqual(groupNotices([list[1]], new Date('2026-12-27T10:00:00+09:00')).map((g) => g.title), ['이전'], '일요일에는 지난주 토요일까지가 이전');
assert.deepEqual(groupNotices([], now), []);
assert.deepEqual(['2026-12-24T09:59:40', '2026-12-24T09:50:00', '2026-12-24T08:10:00', '2026-12-23T23:00:00'].map((s) => noticeTime(at(s).created_at, now)), ['방금', '10분 전', '1시간 전', '12월 23일']);
console.log(`check-notice OK (보내는 알림 ${titles.size}종)`);
