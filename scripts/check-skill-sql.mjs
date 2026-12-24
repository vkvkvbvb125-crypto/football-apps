// 승인 요청안 12(실력 레벨) 점검: node scripts/check-skill-sql.mjs   (로컬 pglite. 운영 DB 미접속)
// 레벨은 본인·팀장만 보고 바꾼다. 옛 skill_tag 는 12 만으로는 막히지 않고 04 까지 있어야 막힌다. 탈퇴·내보내기 삭제와 되돌리기 포함.
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
const people = ['팀장', '팀원1', '팀원2', '팀원3'];
for (const u of [...people, '남팀장']) await addUser(u);
const team = (await as('팀장', `select (create_team('FC', 'futsal')).id`))[0].id;
await as('남팀장', `select (create_team('남', 'football')).id`);
const M = {};
for (const p of people.slice(1)) await db.query(`insert into team_members (team_id, user_id) values ($1, $2)`, [team, U[p]]);
for (const p of people) M[p] = (await one(`select id from team_members where team_id = $1 and user_id = $2`, [team, U[p]])).id;
await db.query(`update team_members set skill_tag = '상' where id = $1`, [M.팀원1]);

// 지금 서버: 팀원이 직접 물으면 남의 상·중·하가 나온다. 팀원은 자기 줄도 못 고친다(본인 신고를 저장할 길이 없다)
const leak = (who) => as(who, `select skill_tag from team_members where id = '${M.팀원1}'`);
assert.equal((await leak('팀원2'))[0].skill_tag, '상');
assert.equal(len(await as('팀원2', `update team_members set skill_tag = '중', position = '골레이로' where id = '${M.팀원2}' returning id`)), 0);
// 팀장은 지금 서버에서도 골키퍼를 적을 수 있고, 팀원 모두가 읽는다 (팀장 화면의 골키퍼 스위치)
assert.equal(len(await as('팀장', `update team_members set position = '골레이로' where id = '${M.팀원3}' returning id`)), 1);
assert.equal((await as('팀원2', `select position from team_members where id = '${M.팀원3}'`))[0].position, '골레이로');
await as('팀장', `update team_members set position = '피보' where id = '${M.팀원1}'`);

const sql = draft('12-skill-level.sql');
await db.exec(sql);
await db.exec(sql);

// 표는 누구도 직접 읽거나 쓰지 못하고 실시간에도 없다
for (const who of [...people, '남팀장', '로그인안함']) for (const q of [`select * from member_skills`, `delete from member_skills`, `insert into member_skills (team_member_id) values ('${M.팀원1}')`]) assert.match(String(await as(who, q)), /permission denied/, `${who} ${q}`);
assert.equal((await one(`select count(*)::int n from pg_publication_tables where tablename = 'member_skills'`)).n, 0);
for (const q of [`my_skill('${team}')`, `team_skills('${team}')`, `set_my_skill('${team}', 3, false)`, `set_member_skill('${M.팀원1}', 3)`]) assert.match(String(await as('로그인안함', `select * from ${q}`)), /permission denied/, q);

// 본인: 자기 것만 보고 고친다
const mine = async (who) => (await as(who, `select * from my_skill('${team}')`))[0];
assert.deepEqual(await mine('팀원2'), { self_level: null, captain_level: null, goalkeeper: false });
assert.ok(Array.isArray(await as('팀원2', `select set_my_skill('${team}', 2, true)`)));
assert.deepEqual(await mine('팀원2'), { self_level: 2, captain_level: null, goalkeeper: true });
assert.deepEqual(await mine('팀원1'), { self_level: null, captain_level: 4, goalkeeper: false }, '상은 4로 옮긴다');
for (const bad of [0, 6]) assert.match(String(await as('팀원2', `select set_my_skill('${team}', ${bad}, true)`)), /check/);
assert.match(await as('남팀장', `select set_my_skill('${team}', 5, true)`), /멤버가 아니에요/);
assert.equal(await mine('남팀장'), undefined);
// 골키퍼만 바꾸면 레벨은 그대로. 골키퍼를 끄거나 레벨만 저장해도 다른 포지션은 지우지 않는다
await as('팀원2', `select set_my_skill('${team}', null, false)`);
assert.deepEqual(await mine('팀원2'), { self_level: 2, captain_level: null, goalkeeper: false });
await as('팀원1', `select set_my_skill('${team}', 5, false)`);
assert.equal((await one(`select position from team_members where id = $1`, [M.팀원1])).position, '피보');
assert.deepEqual(await mine('팀원1'), { self_level: 5, captain_level: 4, goalkeeper: false }, '본인 신고가 팀장 결정을 덮지 않는다');

// 팀장: 팀 전체를 보고 정한다. 다른 팀원·다른 팀 팀장은 볼 수도 바꿀 수도 없다
const skills = (who) => as(who, `select * from team_skills('${team}')`);
assert.deepEqual([len(await skills('팀장')), len(await skills('팀원1')), len(await skills('남팀장'))], [4, 0, 0]);
const row = async (p) => { const { self_level, captain_level } = (await skills('팀장')).find((r) => r.team_member_id === M[p]); return [self_level, captain_level]; };
for (const who of ['팀원1', '팀원2', '남팀장']) assert.match(await as(who, `select set_member_skill('${M.팀원2}', 5)`), /팀장만/, who);
assert.deepEqual(await row('팀원2'), [2, null]);
await as('팀장', `select set_member_skill('${M.팀원2}', 3)`);
assert.deepEqual([await row('팀원2'), (await mine('팀원2')).captain_level], [[2, 3], 3]);
await as('팀장', `select set_member_skill('${M.팀원2}', null)`);
assert.deepEqual(await row('팀원2'), [2, null], '팀장 결정을 지우면 본인이 고른 것으로');
assert.match(String(await as('팀장', `select set_member_skill('${M.팀원2}', 6)`)), /check/);
await db.query(`update team_members set role = 'admin' where id = $1`, [M.팀원3]);
assert.equal(len(await skills('팀원3')), 4);
await db.query(`update team_members set role = 'member' where id = $1`, [M.팀원3]);
assert.equal(len(await skills('팀원3')), 0, '팀장에서 내려오면 바로 못 본다');

// 12 만으로는 옛 상·중·하가 그대로 읽힌다. 04 까지 있어야 막히고, 그 뒤에도 12 는 그대로 된다
assert.equal((await leak('팀원2'))[0].skill_tag, '상');
await db.exec(draft('04-admin-only-columns.sql'));
assert.match(await leak('팀원2'), /permission denied/);
assert.deepEqual([len(await skills('팀장')), (await mine('팀원1')).captain_level], [4, 4]);
await as('팀원2', `select set_my_skill('${team}', 4, true)`);
assert.deepEqual(await mine('팀원2'), { self_level: 4, captain_level: null, goalkeeper: true });

// 내보내기·탈퇴하면 레벨도 지워진다
await as('팀장', `delete from team_members where id = '${M.팀원2}'`);
await db.query(`delete from auth.users where id = $1`, [U.팀원1]);
assert.equal((await one(`select count(*)::int n from member_skills where team_member_id = any($1)`, [[M.팀원1, M.팀원2]])).n, 0);

await db.query(`update team_members set skill_tag = '하' where id = $1`, [M.팀원3]);
await db.exec(draft('12-skill-level-rollback.sql'));
await db.exec(draft('12-skill-level-rollback.sql'));
assert.deepEqual(await one(`select skill_tag, position from team_members where id = $1`, [M.팀원3]), { skill_tag: '하', position: '골레이로' });
await db.exec(sql);
assert.deepEqual(await row('팀원3'), [null, 2]);
console.log('skill sql ok');
