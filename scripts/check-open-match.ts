// 공개 경기 상태·거르기 계산 점검: node scripts/check-open-match.ts
import assert from 'node:assert/strict';
import { actionOf, choices, isOpen, matches, NO_FILTER, ticketOf, won } from '../src/features/discover/openMatch.ts';
import type { OpenMatch } from '../src/features/discover/openMatchService.ts';

const now = Date.parse('2026-12-24T10:00:00+09:00');
const hour = (n: number) => new Date(now + n * 3600_000).toISOString();
const m = (o: Partial<OpenMatch> = {}): OpenMatch => ({ id: 'a', title: '저녁 풋살', start: hour(9), place: '잠실 A구장', region: '서울', size: 5, count: 8, capacity: 10, fee: 10000, meetBefore: 10, note: null, approval: false, status: 'open', hostName: 'FC 서울', hostSeats: 5, mine: 'none', hostTeamId: null, waitPosition: 0, liked: false, ...o });
const see = (o: Partial<OpenMatch>) => { const a = actionOf(m(o), now); return [ticketOf(m(o), now).label, a.do, a.label, isOpen(m(o), now)]; };

assert.deepEqual(see({}), ['모집중', 'join', '참석하기', true]);
assert.deepEqual(see({ approval: true }), ['모집중', 'join', '참석 신청하기', true]);
assert.deepEqual(see({ count: 10 }), ['정원 마감', 'join', '대기 신청하기', false]);
assert.deepEqual(see({ count: 10, approval: true }).slice(1, 3), ['join', '대기 신청하기']);
assert.deepEqual(see({ status: 'closed' }), ['마감', null, '모집이 마감되었어요.', false]);
// 이미 신청한 사람은 마감돼도 취소할 수 있다
assert.deepEqual(see({ status: 'closed', mine: 'joined' }).slice(0, 3), ['참석 예정', 'leave', '참석 취소']);
assert.deepEqual(see({ count: 10, mine: 'waiting', waitPosition: 2 }).slice(0, 3), ['대기 2번', 'leave', '대기 취소']);
assert.deepEqual(see({ mine: 'requested' }).slice(0, 3), ['확인 기다리는 중', 'leave', '신청 취소']);
assert.equal(see({ mine: 'host' })[1], 'manage');
// 취소·시작·끝남은 내 상태보다 먼저 — 누구도 누를 것이 없다
for (const mine of ['none', 'requested', 'waiting', 'joined', 'host'] as const) {
  assert.deepEqual(see({ mine, status: 'cancelled' }).slice(0, 2), ['취소됨', null], mine);
  assert.deepEqual(see({ mine, start: hour(0) }), ['경기 중', null, '이미 시작한 경기예요.', false], mine);
  assert.deepEqual(see({ mine, start: hour(-30) }).slice(0, 2), ['지난 경기', null], mine);
}

const list = [m(), m({ id: 'b', region: '경기', size: 6, start: hour(33) }), m({ id: 'c', size: 11, start: hour(33) })];
const ids = (f: Partial<typeof NO_FILTER>, q = '') => list.filter((x) => matches(x, { ...NO_FILTER, ...f }, q)).map((x) => x.id).join('');
assert.deepEqual([ids({}), ids({ region: '서울' }), ids({ size: 6 }), ids({ region: '서울', size: 6 }), ids({ region: '서울', size: 11 })], ['abc', 'ac', 'b', '', 'c']);
assert.deepEqual([ids({}, ' 잠실  fc '), ids({}, '경기'), ids({}, '없는 구장')], ['abc', 'b', '']);
assert.deepEqual([choices(list).regions, choices(list).sizes, choices(list).days.length], [['경기', '서울'], [5, 6, 11], 2]);
for (const day of choices(list).days) assert.ok(ids({ day }));
assert.deepEqual([won(0), won(10000)], ['무료', '10,000원']);
console.log('공개 경기 계산 점검 통과');
