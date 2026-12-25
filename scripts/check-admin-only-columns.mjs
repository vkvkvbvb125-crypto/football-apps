// 승인 요청안 04 점검: node scripts/check-admin-only-columns.mjs   (로컬 pglite. 운영 DB 미접속)
// 초대 코드·실력은 팀장만 읽고, 초대로 가입·팀 만들기·역할 변경 등 앱이 쓰는 길은 그대로 된다. 되돌리기·재실행 포함.
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
for (const u of ['팀장', '팀원', '새사람', '남팀장']) await addUser(u);
const everyone = ['팀장', '팀원', '새사람', '남팀장', '로그인안함'];
const team = (await as('팀장', `select (create_team('FC', 'futsal')).id`))[0].id;
const rival = (await as('남팀장', `select (create_team('남', 'futsal')).id`))[0].id;
const code = (await one(`select invite_code from teams where id = $1`, [team])).invite_code;
const join = (who, c = code) => as(who, `select * from join_team_by_invite('${c}')`);
await join('팀원');
const me = async (who) => (await one(`select id from team_members where user_id = $1 and team_id = $2`, [U[who], team])).id;
const M = { 팀장: await me('팀장'), 팀원: await me('팀원') };
await db.query(`update team_members set skill_tag = '하' where id = $1`, [M.팀원]);

// 지금: 팀원이 초대 코드와 남의 실력을 읽는다. 팀장이 멤버 행의 주인을 바꿀 수도 있다
assert.equal((await as('팀원', `select invite_code from teams`))[0].invite_code, code);
assert.equal(len(await as('팀원', `select skill_tag from team_members where skill_tag is not null`)), 1);

const owner = async () => (await one(`select user_id from team_members where id = $1`, [M.팀원])).user_id;
assert.equal(len(await as('팀장', `update team_members set user_id = '${U.새사람}' where id = '${M.팀원}' returning id`)), 1);
assert.equal(await owner(), U.새사람);
await db.query(`update team_members set user_id = $1 where id = $2`, [U.팀원, M.팀원]);

const sql = draft('04-admin-only-columns.sql');
await db.exec(sql);
await db.exec(sql);

// 칸을 직접 묻는 길은 팀장까지 모두 막히고(앱은 함수로 받는다), 우회 경로도 없다
for (const who of everyone) for (const q of [`select invite_code from teams`, `select * from teams`, `select skill_tag from team_members`, `select skill_level from team_members`, `select * from team_members`, `select t.invite_code from team_members m join teams t on t.id = m.team_id`, `update teams set name = name returning invite_code`, `select id from teams where invite_code like '${code[0]}%'`])
  assert.match(String(await as(who, q)), /permission denied/, `${who}: ${q}`);
const codes = async (who) => { const r = await as(who, `select * from team_invite_codes()`); return typeof r === 'string' ? r : r.map((x) => x.invite_code); };
const skills = async (who, t = team) => { const r = await as(who, `select * from team_member_skills('${t}')`); return typeof r === 'string' ? r : r.length; };
assert.deepEqual([await codes('팀장'), await codes('팀원'), await codes('새사람')], [[code], [], []]);
assert.deepEqual([await skills('팀장'), await skills('팀원'), await skills('새사람'), await skills('남팀장'), await skills('팀장', rival)], [2, 0, 0, 0, 0]);
for (const r of [await codes('로그인안함'), await skills('로그인안함')]) assert.match(r, /permission denied/);

// 앱이 쓰는 길: 새 앱의 칸 목록, 이름·지역·실력·역할 저장, 뷰
const svc = (await import('node:fs')).readFileSync(new URL('../src/features/team/services/teamService.ts', import.meta.url), 'utf8');
for (const [name, table] of [['TEAM_COLUMNS', 'teams'], ['MEMBER_COLUMNS', 'team_members']]) {
  const cols = svc.match(new RegExp(`const ${name} = '([^']+)'`))[1];
  for (const who of ['팀장', '팀원']) assert.ok(len(await as(who, `select ${cols} from ${table}`)) >= 1, `${who}: ${table} 조회가 막힘`);
}
for (const q of [`update teams set name = 'FC2' where id = '${team}' returning id`, `update teams set home_place_name = '송파', home_address = 'x', home_latitude = 1, home_longitude = 2 where id = '${team}' returning id`, `update team_members set skill_tag = '상' where id = '${M.팀원}' returning id`]) {
  assert.equal(len(await as('팀장', q)), 1, q);
  assert.equal(len(await as('팀원', q)), 0, q);
}
for (const v of ['team_member_stats', 'team_member_records']) assert.equal(len(await as('팀원', `select * from ${v}`)), 2, `${v} 가 막힘`);
// 바꾸면 안 되는 칸: 멤버 행의 주인·팀, 초대 코드, 만든 사람
for (const q of [`update team_members set user_id = '${U.새사람}' where id = '${M.팀원}'`, `update team_members set team_id = '${rival}' where id = '${M.팀원}'`, `update teams set invite_code = 'mine'`, `update teams set created_by = null`]) assert.match(String(await as('팀장', q)), /permission denied/, q);

// 초대 코드로 가입: 새 사람, 이미 가입한 사람(실력은 빼고 돌려준다), 틀린 코드, 로그인 안 함
assert.equal((await join('새사람'))[0].role, 'member');
const again = (await join('팀원'))[0];
assert.deepEqual([again.id, again.skill_tag, again.skill_level], [M.팀원, null, null]);
assert.equal((await one(`select skill_tag from team_members where id = $1`, [M.팀원])).skill_tag, '상', '돌려주는 값만 비워야 함');
assert.equal((await join('남팀장', 'nope'))[0].id, null);
assert.match(String(await join('로그인안함')), /permission denied/);
// 내보낸 사람이 같은 코드로 다시 들어오는 것은 막지 않는다 (코드 재발급은 따로 요청)

// 역할이 바뀌면 바로 반영된다
assert.equal(len(await as('팀장', `update team_members set role = 'admin' where id = '${M.팀원}' returning id`)), 1);
assert.deepEqual([await codes('팀원'), await skills('팀원')], [[code], 3]);
await as('팀장', `update team_members set role = 'member' where id = '${M.팀원}' returning id`);
assert.deepEqual([await codes('팀원'), await skills('팀원')], [[], 0]);
await as('팀장', `delete from team_members where id = '${M.팀원}' returning id`);
assert.equal(len(await as('팀원', `select id from teams`)), 0);

// 실시간: team_members 가 실리고, 실시간이 확인하는 칸 권한에 실력이 없다
const published = async () => (await one(`select count(*)::int as n from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'team_members'`)).n;
const canRead = async (t, c) => (await one(`select has_column_privilege('authenticated', $1, $2, 'select') as x`, [t, c])).x;
assert.deepEqual([await published(), await canRead('team_members', 'skill_tag'), await canRead('teams', 'invite_code'), await canRead('team_members', 'role')], [1, false, false, true]);

// 되돌리기 두 번 → 예전처럼 읽힌다 → 다시 적용
const back = draft('04-admin-only-columns-rollback.sql');
await db.exec(back);
await db.exec(back);
assert.equal((await as('새사람', `select invite_code from teams`))[0].invite_code, code);
assert.equal(await published(), 0);
await db.exec(sql);
assert.match(String(await as('새사람', `select invite_code from teams`)), /permission denied/);

// 네 안을 함께, 어느 순서로 올려도 된다
await db.exec(draft('03-member-removal.sql'));
await db.exec(draft('02-vote-cancel.sql'));
await db.exec(draft('01-settlement-privacy.sql'));
// 로그인 안 한 역할의 정산 납부 행 조회는 오류가 아니라 0행이어야 한다 — 오류면 실시간 서버의 권한 확인이 멈춰 모두의 실시간이 끊길 수 있다
assert.deepEqual(await as('로그인안함', 'select id from settlement_shares'), []);
await db.exec(sql);
assert.deepEqual(await codes('팀장'), [code]);
console.log('check-admin-only-columns OK — 역할별 조회·저장, 가입, 역할 변경, 실시간 칸 권한, 되돌리기·재실행, 01~03 과 함께');
