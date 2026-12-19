// 매치데이 기록(체크인·득점·쿼터·MVP) RLS 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: (pglite 가 설치된 폴더에서) node check-matchday-sql.mjs [저장소 경로]
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create publication supabase_realtime;
  create table teams (id uuid primary key default gen_random_uuid(), name text);
  create table team_members (id uuid primary key default gen_random_uuid(), team_id uuid references teams(id), user_id uuid, role text);
  create table matches (id uuid primary key default gen_random_uuid(), team_id uuid references teams(id), status text default 'open', match_date timestamptz not null default now() + interval '1 day');
  create function is_team_member(p_team_id uuid) returns boolean language sql security definer stable as $$
    select exists (select 1 from team_members where team_id = p_team_id and user_id = auth.uid()) $$;
  create function is_team_admin(p_team_id uuid) returns boolean language sql security definer stable as $$
    select exists (select 1 from team_members where team_id = p_team_id and user_id = auth.uid() and role = 'admin') $$;
`);
await db.exec(fs.readFileSync(`${REPO}/supabase/migrations/20261220000100_matchday_records.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${REPO}/supabase/migrations/20261220000200_matchday_match_over.sql`, 'utf8'));
const { isMatchOver } = await import(new URL(`file:///${REPO.replace(/\\/g, '/')}/src/features/matchday/utils/matchday.ts`).href);
await db.exec(`
  grant usage on schema public, auth to authenticated;
  grant select on teams, team_members, matches to authenticated;
  grant select, insert, update, delete on match_checkins, match_goals, match_quarters, match_mvp_votes to authenticated;
  grant select on member_match_records to authenticated;
  grant execute on all functions in schema auth to authenticated;
`);

const ADMIN = '00000000-0000-0000-0000-0000000000a1', MEMBER = '00000000-0000-0000-0000-0000000000b2', OUTSIDER = '00000000-0000-0000-0000-0000000000c3';
const one = async (q, p) => (await db.query(q, p)).rows[0];
const t = await one(`insert into teams (name) values ('FC') returning id`);
const t2 = await one(`insert into teams (name) values ('Other') returning id`);
const am = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t.id, ADMIN]);
const mm = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [t.id, MEMBER]);
const om = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t2.id, OUTSIDER]);
const g = await one(`insert into matches (team_id) values ($1) returning id`, [t.id]);
const og = await one(`insert into matches (team_id) values ($1) returning id`, [t2.id]);

const as = async (uid) => db.exec(`reset role; set test.uid = '${uid}'; set role authenticated;`);
const root = async () => db.exec(`reset role;`);
const rls = /row-level security/;
const goal = (side, scorer, assist, team = t.id, match = g.id) =>
  db.query(`insert into match_goals (match_id, team_id, quarter, side, scorer_id, assist_id) values ($1, $2, 1, $3, $4, $5)`, [match, team, side, scorer, assist]);

// 1. 득점: 총무만, 우리 팀 멤버만, 다른 팀 경기에 우리 team_id 붙이기 불가
await as(MEMBER);
await assert.rejects(() => goal('A', mm.id, null), rls);
await as(ADMIN);
await goal('A', mm.id, am.id);
await goal('OPP', null, null);
await assert.rejects(() => goal('A', om.id, null), rls); // 다른 팀 선수
await assert.rejects(() => goal('A', mm.id, null, t.id, og.id), rls); // 다른 팀 경기
await assert.rejects(() => goal('A', mm.id, mm.id), /check/); // 자기 도움
await assert.rejects(() => goal('OPP', mm.id, null), /check/); // 상대 득점에 우리 선수

// 2. 다른 팀은 못 본다
await as(OUTSIDER);
assert.equal((await one(`select count(*)::int c from match_goals`)).c, 0);
await as(MEMBER);
assert.equal((await one(`select count(*)::int c from match_goals`)).c, 2);

// 3. 체크인: 본인은 되고 남 대신은 총무만
await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g.id, t.id, mm.id]);
await assert.rejects(() => db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g.id, t.id, am.id]), rls);
await as(ADMIN);
await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g.id, t.id, am.id]);

// 4. 쿼터 종료: 총무만
await db.query(`insert into match_quarters (match_id, team_id, quarter, scores) values ($1, $2, 1, '{"A":1,"OPP":1}')`, [g.id, t.id]);
await as(MEMBER);
await assert.rejects(() => db.query(`insert into match_quarters (match_id, team_id, quarter) values ($1, $2, 2)`, [g.id, t.id]), rls);

// 5. MVP: 종료 전 불가 → 종료 후 1인 1표, 자기 자신 불가, 남의 표 위조 불가
const mvp = (voter, cand) => db.query(`insert into match_mvp_votes (match_id, team_id, voter_id, candidate_id) values ($1, $2, $3, $4)`, [g.id, t.id, voter, cand]);
await assert.rejects(() => mvp(mm.id, am.id), rls);
await root();
await db.exec(`update matches set status = 'completed' where id = '${g.id}'`);
await as(MEMBER);
await mvp(mm.id, am.id);
await assert.rejects(() => mvp(am.id, mm.id), rls); // 총무 표를 대신
await assert.rejects(() => mvp(mm.id, am.id), /duplicate|unique/); // 두 표
await db.query(`update match_mvp_votes set candidate_id = $1 where voter_id = $2`, [am.id, mm.id]); // 바꾸기 (같은 후보여도 OK)
await as(ADMIN);
await assert.rejects(() => mvp(am.id, am.id), /check/);
await mvp(am.id, mm.id);

// 5b. 시간이 지나 자동으로 '종료 후'가 된 경기(status 그대로 open)도 MVP 투표 가능 — 앱 단계 판정과 같은 기준
await root();
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const tm = await one(`insert into matches (team_id, match_date) values ($1, $2) returning id`, [t.id, ago(4.1)]);
const tn = await one(`insert into matches (team_id, match_date) values ($1, $2) returning id`, [t.id, ago(3.9)]);
const vote = (match) => db.query(`insert into match_mvp_votes (match_id, team_id, voter_id, candidate_id) values ($1, $2, $3, $4)`, [match, t.id, mm.id, am.id]);
for (const [m, h] of [[tm, 4.1], [tn, 3.9]]) {
  const sqlOver = (await one(`select match_is_over($1) v`, [m.id])).v;
  assert.equal(sqlOver, isMatchOver({ id: m.id, status: 'open', match_date: ago(h) }, Date.now()), `서버·앱 판정 불일치 (${h}시간 전)`);
}
await as(MEMBER);
await vote(tm.id); // 4시간 지남 → 종료 처리 없이도 투표
await assert.rejects(() => vote(tn.id), rls); // 아직 4시간 전 → 거부

// 6. 누적 기록 뷰
await as(MEMBER);
const rec = Object.fromEntries((await db.query(`select * from member_match_records`)).rows.map((r) => [r.team_member_id, r]));
assert.equal(rec[mm.id].goals, 1);
assert.equal(rec[am.id].assists, 1);
assert.equal(rec[mm.id].checkins, 1);
assert.equal(rec[am.id].mvps, 2); // 1:1 동표 → 둘 다 MVP + 5b 경기 단독 MVP
assert.equal(rec[mm.id].mvps, 1);
assert.equal(rec[om.id], undefined); // 다른 팀 멤버는 안 보임

console.log('matchday records SQL ok (7 groups)');
