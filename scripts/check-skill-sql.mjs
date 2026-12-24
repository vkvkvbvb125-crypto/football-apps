// 승인 요청안 10(실력 레벨 초안) 점검: node scripts/check-skill-sql.mjs   (로컬 pglite. 운영 DB 미접속)
// 개별 답은 팀장도 못 읽고, 레벨은 본인·팀장만 보며, 5명이 모이기 전에는 아무것도 나오지 않는다. 탈퇴·내보내기 삭제와 되돌리기 포함.
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
const people = Array.from({ length: 10 }, (_, i) => (i ? `팀원${i}` : '팀장'));
for (const u of [...people, '남팀장']) await addUser(u);
const team = (await as('팀장', `select (create_team('FC', 'futsal')).id`))[0].id;
await as('남팀장', `select (create_team('남', 'futsal')).id`);
const M = {};
for (const p of people.slice(1)) await db.query(`insert into team_members (team_id, user_id) values ($1, $2)`, [team, U[p]]);
for (const p of people) M[p] = (await one(`select id from team_members where team_id = $1 and user_id = $2`, [team, U[p]])).id;
await db.query(`update team_members set skill_tag = '상' where id = $1`, [M.팀원1]);
const sql = draft('10-skill-level.sql');
await db.exec(sql);
await db.exec(sql);

// 표는 누구도 직접 읽거나 쓰지 못하고 실시간에도 없다
for (const who of ['팀장', '팀원1', '남팀장', '로그인안함']) for (const t of ['member_skills', 'skill_ratings', 'skill_peer_results']) for (const q of [`select * from ${t}`, `delete from ${t}`]) assert.match(String(await as(who, q)), /permission denied/, `${who} ${q}`);
assert.equal((await one(`select count(*)::int n from pg_publication_tables where tablename in ('member_skills', 'skill_ratings', 'skill_peer_results')`)).n, 0);
assert.match(await as('팀장', `select refresh_skill_peers()`), /permission denied/);

// 레벨: 본인은 자기 것만, 팀장은 팀 전체, 다른 팀원·다른 팀은 못 본다
assert.ok(Array.isArray(await as('팀원2', `select set_my_skill('${team}', 2, true)`)));
assert.equal(typeof (await as('팀원2', `select set_my_skill('${team}', 6, true)`)), 'string');
const skills = async (who) => await as(who, `select * from team_skills('${team}')`);
assert.deepEqual([len(await skills('팀장')), len(await skills('팀원1')), len(await skills('남팀장'))], [10, 0, 0]);
const row = async (p) => (await skills('팀장')).find((r) => r.team_member_id === M[p]);
assert.deepEqual([(await row('팀원1')).captain_level, (await row('팀원2')).self_level, (await row('팀원2')).goalkeeper], [4, 2, true]);
const mine = async (who) => (await as(who, `select * from my_skill('${team}')`))[0];
assert.deepEqual([Number((await mine('팀원2')).score), (await mine('팀원2')).confirmed], [2, false]);
assert.match(await as('팀원1', `select set_member_skill('${M.팀원2}', 5, null, false)`), /팀장만/);
await as('팀장', `select set_member_skill('${M.팀원2}', 3, null, true)`);
await as('팀장', `select set_member_skill('${M.팀원2}', null, 3.3, true)`);
assert.deepEqual([(await row('팀원2')).captain_level, Number((await row('팀원2')).score), (await row('팀원2')).locked, (await mine('팀원2')).confirmed], [3, 3.3, true, true]);

// 평가: 끝난 경기에 뛴 사람만, 서버가 고른 세 명만, 자기 자신은 안 된다
const played = async (who = people, ago = '5 hours') => {
  const id = (await one(`insert into matches (team_id, match_date, created_by, capacity) values ($1, now() - $2::interval, $3, 10) returning id`, [team, ago, M.팀장])).id;
  for (const p of who) await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [id, M[p]]);
  return id;
};
const targets = async (who, m) => (await as(who, `select * from skill_rating_targets('${m}')`)).map((r) => r.team_member_id);
const m1 = await played();
const t1 = await targets('팀원1', m1);
assert.ok(t1.length === 3 && !t1.includes(M.팀원1));
assert.deepEqual(await targets('팀원1', m1), t1, '다시 열어도 같은 세 명');
const other = Object.values(M).find((id) => id !== M.팀원1 && !t1.includes(id));
assert.match(await as('팀원1', `select rate_skill('${m1}', '${other}', 1)`), /평가할 수 있는/);
assert.match(await as('팀원1', `select rate_skill('${m1}', '${M.팀원1}', 5)`), /평가할 수 있는/);
assert.equal((await targets('남팀장', m1)).length, 0);
assert.equal((await targets('팀원1', await played(people.slice(0, 7)))).length, 0, '7명 경기는 묻지 않는다');
assert.equal((await targets('팀원1', await played(people, '3 days'))).length, 0, '이틀이 지나면 묻지 않는다');
assert.equal((await targets('팀원1', await played(people, '1 hour'))).length, 0, '진행 중에는 묻지 않는다');

// 다섯 명이 모이기 전에는 팀장에게 아무것도 보이지 않는다. 그 뒤에도 새 답 셋이 쌓여야 바뀐다
const refresh = () => db.exec(`select refresh_skill_peers()`);
const put = (from, value) => db.query(`insert into skill_ratings (rater_id, target_id, value) values ($1, $2, $3) on conflict (rater_id, target_id) do update set value = excluded.value, counted = false`, [M[from], M.팀장, value]);
const seen = async () => { const r = await row('팀장'); return r.peer_middle === null ? r.peer_answers : [Number(r.peer_middle), r.peer_answers]; };
for (const [p, v] of [['팀원1', 1], ['팀원2', 1], ['팀원3', 4], ['팀원4', 4]]) await put(p, v);
await refresh();
assert.equal(await seen(), null);
await put('팀원5', 4);
assert.equal(await seen(), null, '합치기 전에는 그대로');
await refresh();
assert.deepEqual(await seen(), [4, 5]);
await put('팀원6', 1); await put('팀원7', 1); await refresh();
assert.deepEqual(await seen(), [4, 5], '새 답 둘로는 바뀌지 않는다');
await put('팀원8', 1); await refresh();
assert.deepEqual(await seen(), [1, 8]);

// 실제 길로 낸 답, 다시 내면 하나로
await as('팀원1', `select rate_skill('${m1}', '${t1[0]}', 2)`);
await as('팀원1', `select rate_skill('${m1}', '${t1[0]}', 5)`);
assert.deepEqual((await db.query(`select value from skill_ratings where rater_id = $1 and target_id = $2`, [M.팀원1, t1[0]])).rows, [{ value: 5 }]);

// 180일 지난 답, 내보내기·탈퇴: 쓴 답과 받은 답이 함께 지워진다
await db.query(`update skill_ratings set rated_on = current_date - 181 where rater_id = $1`, [M.팀원8]);
await refresh();
const about = async (p) => (await one(`select count(*)::int n from skill_ratings where rater_id = $1 or target_id = $1`, [M[p]])).n;
assert.equal(await about('팀원8'), 0);
await as('팀장', `delete from team_members where id = '${M.팀원2}'`);
await db.query(`delete from auth.users where id = $1`, [U.팀원3]);
assert.deepEqual([await about('팀원2'), await about('팀원3'), (await one(`select count(*)::int n from member_skills where team_member_id = $1`, [M.팀원2])).n], [0, 0, 0]);
await db.query(`delete from team_members where id = $1`, [M.팀원4]);
await refresh();
assert.equal(await seen(), null, '다섯 명 아래로 줄면 결과도 지운다');

await db.exec(draft('10-skill-level-rollback.sql'));
await db.exec(draft('10-skill-level-rollback.sql'));
assert.equal((await one(`select skill_tag from team_members where id = $1`, [M.팀원1])).skill_tag, '상');
await db.exec(sql);
console.log('skill sql ok');
