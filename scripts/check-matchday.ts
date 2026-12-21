// 매치데이 단계 판정·득점 기록 점검: node scripts/check-matchday.ts  (Node 22.6+ 타입 스트리핑)
import assert from 'node:assert/strict';
import {
  applyTap,
  currentQuarter,
  goalSides,
  isMatchOver,
  matchdayPhase,
  mvpWinners,
  nextAction,
  pickMatchdayMatch,
  scoreBySide,
  splitMatches,
  OPP,
  US,
  type NextActionInput,
} from '../src/features/matchday/utils/matchday.ts';

// 2026-12-20 20:00 KST = 11:00Z
const kst = (d: number, h: number, mi = 0) => Date.UTC(2026, 11, d, h - 9, mi);
const at = (t: number) => new Date(t).toISOString();
const m = (id: string, t: number, status: 'open' | 'locked' | 'completed' = 'open') => ({ id, match_date: at(t), status });

// ── 단계 판정 ──
const game = m('g', kst(20, 20));
assert.equal(matchdayPhase(game, kst(19, 23, 59)), 'pre'); // 전날 밤
assert.equal(matchdayPhase(game, kst(20, 0, 0)), 'day'); // 당일 자정 (KST) — UTC 로는 전날
assert.equal(matchdayPhase(game, kst(20, 19)), 'day');
assert.equal(matchdayPhase(game, kst(20, 23, 59)), 'day'); // 시작 후 4시간 안
assert.equal(matchdayPhase(game, kst(21, 0, 1)), 'post'); // 4시간 지나면 자동 종료 후
assert.equal(matchdayPhase({ ...game, status: 'completed' }, kst(20, 21)), 'post'); // 총무가 종료
assert.equal(matchdayPhase({ ...game, status: 'locked' }, kst(20, 21)), 'day'); // 마감(locked)은 종료가 아님
// 밤 11시 시작 경기는 자정을 넘겨도 당일
const late = m('late', kst(20, 23));
assert.equal(matchdayPhase(late, kst(21, 0, 30)), 'day');

// ── 보여 줄 경기 고르기 ──
const prev = m('prev', kst(18, 20), 'completed');
const next = m('next', kst(23, 20));
assert.equal(pickMatchdayMatch([next, prev], kst(19, 12))?.id, 'prev'); // 어제 끝난 경기 → 종료 후 단계 유지
assert.equal(pickMatchdayMatch([next, prev], kst(21, 12))?.id, 'next'); // 36시간 지나면 다음 경기
assert.equal(pickMatchdayMatch([prev, game, next], kst(20, 9))?.id, 'g'); // 당일 경기가 최우선
assert.equal(pickMatchdayMatch([prev, { ...game, status: 'completed' as const }, next], kst(20, 22))?.id, 'g'); // 오늘 끝난 경기
assert.equal(pickMatchdayMatch([], kst(20, 9)), null);
assert.equal(pickMatchdayMatch([prev], kst(25, 9)), null); // 오래 전에 끝난 경기만 있으면 없음

// ── 다른 경기 팀 나누기 ──
{
  const yes = { votes: [{ status: 'attend' }] };
  const list = [
    { ...m('later', kst(27, 20)), ...yes }, { ...next, ...yes }, { ...game, ...yes }, { ...prev, ...yes },
    { ...m('ext', kst(24, 20)), ...yes, match_type: 'external' as const }, { ...m('none', kst(25, 20)), votes: [{ status: 'absent' }] },
  ];
  assert.deepEqual(splitMatches(list, 'g', kst(20, 9)).map((x) => x.id), ['next', 'later']);
}

// ── 편 / 점수 / 쿼터 ──
assert.deepEqual(goalSides({ team_count: 2 }), ['A', 'B']);
assert.deepEqual(goalSides({ team_count: 3, match_type: 'intra' }), ['A', 'B', 'C']);
assert.deepEqual(goalSides({ team_count: 2, match_type: 'external' }), [US, OPP]);
assert.deepEqual(scoreBySide([{ side: 'A', quarter: 1 }, { side: 'B', quarter: 1 }, { side: 'A', quarter: 2 }], ['A', 'B']), { A: 2, B: 1 });
assert.deepEqual(scoreBySide([], [US, OPP]), { US: 0, OPP: 0 });
assert.deepEqual(scoreBySide([{ side: US, quarter: 1 }], [US, OPP], { US: 2, OPP: 1 }), { US: 3, OPP: 1 }); // 득점자 없이 점수만 있는 만큼 더한다
assert.equal(currentQuarter([]), 1);
assert.equal(currentQuarter([{ quarter: 2 }, { quarter: 1 }]), 3);

// ── 두 번 탭 득점 ──
let s = applyTap(null, { memberId: 'kim', side: 'A' });
assert.deepEqual(s, { draft: { scorerId: 'kim', side: 'A' } }); // 첫 탭: 득점자만
let done = applyTap(s.draft, { memberId: 'lee', side: 'A' });
assert.deepEqual(done, { draft: null, goal: { side: 'A', scorerId: 'kim', assistId: 'lee' } }); // 두 번째 탭: 도움
done = applyTap(s.draft, { memberId: 'kim', side: 'A' });
assert.deepEqual(done.goal, { side: 'A', scorerId: 'kim', assistId: null }); // 같은 선수 두 번 = 단독 골
s = applyTap(s.draft, { memberId: 'park', side: 'B' });
assert.deepEqual(s, { draft: { scorerId: 'park', side: 'B' } }); // 다른 편을 누르면 득점자 교체, 골 아님

// ── MVP ──
assert.deepEqual(mvpWinners([]), []);
assert.deepEqual(mvpWinners([{ candidate_id: 'a' }, { candidate_id: 'b' }, { candidate_id: 'a' }]), ['a']);
assert.deepEqual(mvpWinners([{ candidate_id: 'a' }, { candidate_id: 'b' }]).sort(), ['a', 'b']);

// ── 지금 할 일 ──
const base: NextActionInput = {
  phase: 'pre', isAdmin: false, myVote: null, voteClosed: false, hasAssignments: false,
  checkedIn: false, amConfirmed: false, myMvpVoted: false, hasSettlement: false,
};
assert.equal(nextAction(base), 'vote');
assert.equal(nextAction({ ...base, voteClosed: true }), 'wait');
assert.equal(nextAction({ ...base, myVote: 'attend', isAdmin: true }), 'split');
assert.equal(nextAction({ ...base, phase: 'day', amConfirmed: true }), 'checkin');
assert.equal(nextAction({ ...base, phase: 'day', amConfirmed: true, checkedIn: true, isAdmin: true }), 'split');
assert.equal(nextAction({ ...base, phase: 'day', hasAssignments: true }), 'record');
assert.equal(nextAction({ ...base, phase: 'post' }), 'mvp');
assert.equal(nextAction({ ...base, phase: 'post', myMvpVoted: true, isAdmin: true }), 'settle');
assert.equal(nextAction({ ...base, phase: 'post', myMvpVoted: true }), 'report');

// 단계 'post' 와 "경기 끝남"(MVP 투표·종료 처리 허용) 은 같은 판정 — 시간 경과만으로도 끝남
{
  const open = m('o', kst(20, 20));
  assert.equal(isMatchOver(open, kst(20, 23, 59)), false);
  assert.equal(isMatchOver(open, kst(21, 0)), true, '시작 4시간 뒤엔 status 가 open 이어도 끝남');
  for (const t of [kst(20, 19), kst(20, 23, 59), kst(21, 0), kst(22, 0)])
    assert.equal(matchdayPhase(open, t) === 'post', isMatchOver(open, t));
}

console.log('matchday phase/score ok');
