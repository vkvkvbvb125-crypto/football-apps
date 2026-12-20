// 계정 삭제 SQL 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: (pglite 가 설치된 폴더에서) node check-account-deletion.mjs [저장소 경로]
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`);
await db.exec(fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
const dir = `${REPO}/supabase/migrations`;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));

const one = async (q, p) => (await db.query(q, p)).rows[0];
const count = async (q, p) => Number((await one(q, p)).n);
const as = (uid) => db.exec(`set test.uid = '${uid}'`);
const user = async () => (await one(`insert into auth.users default values returning id`)).id;
const [ADMIN, MEMBER, SOLO] = [await user(), await user(), await user()];

const team = (await one(`insert into teams (name, created_by) values ('FC', $1) returning id`, [ADMIN])).id;
const adminM = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [team, ADMIN])).id;
const memberM = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [team, MEMBER])).id;
const match = (await one(`insert into matches (team_id, match_date, created_by) values ($1, now(), $2) returning id`, [team, adminM])).id;
await db.query(`insert into announcements (team_id, author_id, title, body) values ($1, $2, '공지', '내용')`, [team, adminM]);
await db.query(`insert into polls (team_id, author_id, question, options) values ($1, $2, '투표', '["a","b"]'::jsonb)`, [team, memberM]);
await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match, memberM]);

// 1) 일반 멤버 삭제: 본인 행·투표는 사라지고, 본인이 쓴 투표(poll)는 작성자만 비워져 남는다
await as(MEMBER);
await db.query(`select delete_my_account()`);
assert.equal(await count(`select count(*) n from auth.users where id = $1`, [MEMBER]), 0);
assert.equal(await count(`select count(*) n from profiles where id = $1`, [MEMBER]), 0);
assert.equal(await count(`select count(*) n from team_members where id = $1`, [memberM]), 0);
assert.equal(await count(`select count(*) n from attendance_votes where team_member_id = $1`, [memberM]), 0);
assert.equal(await count(`select count(*) n from polls where team_id = $1 and author_id is null`, [team]), 1);

// 2) 유일한 총무 + 다른 멤버 있음 → 차단 (임시 가드)
const OTHER = await user();
await db.query(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member')`, [team, OTHER]);
await as(ADMIN);
await assert.rejects(db.query(`select delete_my_account()`), /LAST_ADMIN:FC/);
assert.equal(await count(`select count(*) n from auth.users where id = $1`, [ADMIN]), 1);

// 3) 다른 총무가 있으면 삭제 가능. 경기·공지·팀은 남고 작성자만 비워진다
await db.query(`update team_members set role = 'admin' where user_id = $1`, [OTHER]);
await db.query(`select delete_my_account()`);
assert.equal(await count(`select count(*) n from auth.users where id = $1`, [ADMIN]), 0);
assert.equal(await count(`select count(*) n from matches where id = $1 and created_by is null`, [match]), 1);
assert.equal(await count(`select count(*) n from announcements where team_id = $1 and author_id is null`, [team]), 1);
assert.equal(await count(`select count(*) n from teams where id = $1 and created_by is null`, [team]), 1);

// 4) 혼자인 팀의 총무 → 팀째 삭제
const soloTeam = (await one(`insert into teams (name, created_by) values ('SOLO', $1) returning id`, [SOLO])).id;
const soloM = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [soloTeam, SOLO])).id;
await db.query(`insert into matches (team_id, match_date, created_by) values ($1, now(), $2)`, [soloTeam, soloM]);
await as(SOLO);
await db.query(`select delete_my_account()`);
assert.equal(await count(`select count(*) n from teams where id = $1`, [soloTeam]), 0);
assert.equal(await count(`select count(*) n from matches where team_id = $1`, [soloTeam]), 0);

// 5) 내보내기·총무 해제 경로도 DB 가 막는다 (20261220000900 트리거)
const [A1, A2, M1] = [await user(), await user(), await user()];
const t2 = (await one(`insert into teams (name, created_by) values ('FC2', $1) returning id`, [A1])).id;
const a1 = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t2, A1])).id;
const a2 = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t2, A2])).id;
await db.query(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member')`, [t2, M1]);
await db.query(`delete from team_members where id = $1`, [a2]);                 // 총무 둘 중 하나는 빠질 수 있다
await assert.rejects(db.query(`delete from team_members where id = $1`, [a1]), /LAST_ADMIN:FC2/);
await assert.rejects(db.query(`update team_members set role = 'member' where id = $1`, [a1]), /LAST_ADMIN:FC2/);
await db.query(`update team_members set skill_tag = skill_tag where id = $1`, [a1]); // 역할 외 수정은 그대로
await db.query(`delete from teams where id = $1`, [t2]);                         // 팀째 삭제는 막지 않는다
assert.equal(await count(`select count(*) n from team_members where team_id = $1`, [t2]), 0);
const t3 = (await one(`insert into teams (name, created_by) values ('ALONE', $1) returning id`, [M1])).id;
const m3 = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t3, M1])).id;
await assert.rejects(db.query(`update team_members set role = 'member' where id = $1`, [m3]), /LAST_ADMIN:ALONE/); // 혼자여도 스스로 강등은 막는다
await db.query(`delete from team_members where id = $1`, [m3]);                 // 남는 멤버가 없으면 마지막 총무도 빠질 수 있다
// 빈 팀에 초대로 들어온 첫 사람은 총무가 된다. 그 뒤 들어온 사람은 일반 멤버
const [J1, J2] = [await user(), await user()];
const code = (await one(`select invite_code from teams where id = $1`, [t3])).invite_code;
await as(J1);
assert.equal((await one(`select role from join_team_by_invite($1)`, [code])).role, 'admin');
await as(J2);
assert.equal((await one(`select role from join_team_by_invite($1)`, [code])).role, 'member');

// 6) 로그인 안 한 호출은 거부
await db.exec(`reset test.uid`);
await assert.rejects(db.query(`select delete_my_account()`), /not authenticated/);
console.log('check-account-deletion OK');
