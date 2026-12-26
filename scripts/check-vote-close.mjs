// 승인 요청안 13(경기가 시작되면 투표 닫기) 점검: node scripts/check-vote-close.mjs   (로컬 pglite. 운영 DB 미접속)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { draft, openDb } from './approval-db.mjs';
import { VOTE_CLOSED } from '../src/features/attendance/utils/voteDeadline.ts';

const { db, one, users: U, addUser, as } = await openDb();
for (const u of ['팀장', '팀원', '남']) await addUser(u);
const [team] = await as('팀장', `select * from create_team('FC')`);
await as('팀원', `select join_team_by_invite('${team.invite_code}')`);
await as('남', `select * from create_team('OUT')`);
const member = async (who) => (await one(`select id from team_members where user_id = $1`, [U[who]])).id;
const M = { 팀장: await member('팀장'), 팀원: await member('팀원'), 남: await member('남') };
const match = (await one(`insert into matches (team_id, match_date, created_by) values ($1, now(), $2) returning id`, [team.id, M.팀장])).id;

const APPLY = draft('13-vote-close-at-start.sql'), UNDO = draft('13-vote-close-at-start-rollback.sql'), CANCEL = draft('02-vote-cancel.sql');
const policies = async () => (await db.query(`select policyname, permissive, roles::text, cmd, qual, with_check from pg_policies where schemaname = 'public' order by tablename, policyname`)).rows;

/** 한 트랜잭션에서 경기 시각을 맞추고 그 사람으로 해 본 뒤 모두 되돌린다. now() 가 멈춰 있어 '같은 순간'도 정확하다. 시각은 지금부터 초, null 은 마감 없음 */
async function can(op, { deadline, start, status = 'open' }, who = '팀원', whose = who) {
  await db.exec('begin');
  try {
    await db.query(`update matches set match_date = now() + make_interval(secs => $2), vote_deadline = now() + make_interval(secs => $3), status = $4 where id = $1`, [match, start, deadline, status]);
    if (op !== '새 투표') await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match, M[whose]]);
    await db.exec(`set local test.uid = '${U[who] ?? ''}'; set local role ${who === '로그인안함' ? 'anon' : 'authenticated'}`);
    const row = `match_id = '${match}' and team_member_id = '${M[whose]}'`;
    const { rows } = await db.query(op === '취소' ? `delete from attendance_votes where ${row} returning id`
      : op === '직접 고치기' ? `update attendance_votes set status = 'absent' where ${row} returning id`
      : `insert into attendance_votes (match_id, team_member_id, status) values ('${match}', '${M[whose]}', 'absent') on conflict (match_id, team_member_id) do update set status = excluded.status returning id`); // 앱의 upsert
    return rows.length === 1;
  } catch (e) {
    assert.equal(e.code, '42501', e.message);
    return false;
  } finally { await db.exec('rollback'); }
}
const OPS = ['새 투표', '바꾸기', '직접 고치기', '취소'];
let checked = 0;
async function matrix(open, cancel) {
  for (const deadline of [null, -3600, 0, 0.000001, 3600]) for (const start of [-7200, -3600, 0, 0.000001, 3600, 7200]) for (const status of ['open', 'locked', 'completed']) for (const op of OPS) {
    assert.equal(await can(op, { deadline, start, status }), status === 'open' && open(deadline, start) && (op !== '취소' || cancel), `${op} 마감 ${deadline} 시작 ${start} ${status}`);
    checked++;
  }
}
const before = (deadline) => deadline === null || deadline > 0;
const after = (deadline, start) => (deadline ?? start) > 0; // 앱 isVoteClosed 와 같이 시작 시각과 같은 순간부터 닫힌다. 마감이 있으면 전과 같다
const outsiders = async () => {
  for (const op of OPS) for (const [who, whose] of [['남', '팀원'], ['남', '남'], ['로그인안함', '팀원'], ['팀장', '팀원']]) assert.equal(await can(op, { deadline: null, start: 3600 }, who, whose), false, `${op} ${who}→${whose}`);
};

for (const cancel of [false, true]) {
  if (cancel) await db.exec(CANCEL);
  const was = await policies();
  await matrix(before, cancel);
  for (let i = 0; i < 2; i++) await db.exec(APPLY);
  const now = await policies();
  assert.deepEqual(now.filter((p, i) => JSON.stringify(p) !== JSON.stringify(was[i])).map((p) => p.policyname), [...(cancel ? ['votes_delete_own'] : []), 'votes_insert_own', 'votes_update_own']);
  await matrix(after, cancel);
  await outsiders();
  for (let i = 0; i < 2; i++) await db.exec(UNDO);
  assert.deepEqual(await policies(), was, '되돌리면 정책이 글자까지 같다');
  await db.exec(APPLY);
  assert.deepEqual(await policies(), now, '다시 적용해도 같다');
  if (!cancel) await db.exec(UNDO);
}

// 02 를 나중에(또는 다시) 적용하면 취소만 예전 조건이다 → 13 을 한 번 더 실행하면 맞는다
await db.exec(CANCEL);
assert.equal(await can('취소', { deadline: null, start: -60 }), true);
await db.exec(APPLY);
assert.equal(await can('취소', { deadline: null, start: -60 }), false);

// 서버가 스스로 지우는 길(내보내기·경기 삭제)은 시작 뒤에도 된다. 확정자가 나가면 대기자 승격도 남는다
const later = (await one(`insert into matches (team_id, match_date, created_by, capacity) values ($1, now() - interval '1 hour', $2, 1) returning id`, [team.id, M.팀장])).id;
for (const who of ['팀원', '팀장']) await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [later, M[who]]);
assert.equal((await as('팀장', `delete from team_members where id = '${M.팀원}' returning id`)).length, 1);
const left = (await db.query(`select team_member_id from attendance_votes where match_id = $1`, [later])).rows.map((r) => r.team_member_id);
assert.deepEqual([left, (await one(`select count(*)::int n from waitlist_promotions where match_id = $1 and team_member_id = $2`, [later, M.팀장])).n], [[M.팀장], 1]);
assert.equal((await as('팀장', `delete from matches where id = '${later}' returning id`)).length, 1);

// 예상과 다른 정책이면 적용도 되돌리기도 멈추고 아무것도 바뀌지 않는다
const odd = {
  '조건이 다름': `alter policy "votes_update_own" on attendance_votes using (true)`,
  '받는 역할이 다름': `alter policy "votes_insert_own" on attendance_votes to authenticated`,
  '모르는 쓰기 정책': `create policy "extra" on attendance_votes for all using (true)`,
  '정책이 없음': `drop policy "votes_insert_own" on attendance_votes`,
  'RLS 꺼짐': `alter table attendance_votes disable row level security`,
  '시작 시각이 비어 있을 수 있음': `alter table matches alter column match_date drop not null`,
};
for (const [name, change] of Object.entries(odd)) for (const sql of [APPLY, UNDO]) {
  const fresh = await policies();
  await db.exec(change);
  const was = await policies();
  await assert.rejects(db.exec(sql), /멈춤/, name);
  await db.exec('rollback');
  assert.deepEqual(await policies(), was, name);
  await db.exec(`alter table attendance_votes enable row level security; alter table matches alter column match_date set not null;
    drop policy if exists "extra" on attendance_votes; drop policy if exists "votes_insert_own" on attendance_votes; drop policy if exists "votes_update_own" on attendance_votes;`);
  const cond = `(exists (select 1 from matches m join team_members tm on tm.team_id = m.team_id where m.id = attendance_votes.match_id and tm.id = attendance_votes.team_member_id
    and tm.user_id = auth.uid() and m.status = 'open' and coalesce(m.vote_deadline, m.match_date) > now()))`;
  await db.exec(`create policy "votes_insert_own" on attendance_votes for insert with check ${cond}; create policy "votes_update_own" on attendance_votes for update using ${cond} with check ${cond};`);
  assert.deepEqual(await policies(), fresh);
}

// 앱: 서버가 거절(403)하면 마감 안내로 바꾸고, 다른 오류는 그대로 둔다
registerHooks({
  resolve(spec, ctx, next) {
    if (/\/lib\/supabase$/.test(spec)) return { url: 'data:text/javascript,export const supabase = { from: () => ({ upsert: async () => globalThis.__reply }) };', shortCircuit: true };
    return next(spec.startsWith('.') && !/\.[cm]?[jt]s$/.test(spec) ? `${spec}.ts` : spec, ctx);
  },
});
const { castVote } = await import('../src/features/attendance/services/attendanceService.ts');
const denied = { code: '42501', message: 'new row violates row-level security policy for table "attendance_votes"' };
globalThis.__reply = { error: denied, status: 403 };
await assert.rejects(castVote('g', 'm', 'attend'), { message: VOTE_CLOSED });
globalThis.__reply = { error: denied, status: 401 }; // 로그인이 풀린 것은 마감이 아니다
await assert.rejects(castVote('g', 'm', 'attend'), (e) => e === denied);
globalThis.__reply = { error: null, status: 201 };
await castVote('g', 'm', 'attend');
console.log(`check-vote-close OK — 마감·시작·상태·동작 조합 ${checked}개, 권한, 시작 뒤 내보내기·경기 삭제·승격, 되돌리기, 예상과 다른 정책에서 멈춤`);
