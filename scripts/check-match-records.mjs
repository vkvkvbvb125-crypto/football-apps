// 스코어·경기 기록 SQL 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: (pglite 가 설치된 폴더에서) node check-match-records.mjs [저장소 경로]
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
const users = [];
for (let i = 0; i < 6; i++) users.push((await one(`insert into auth.users default values returning id`)).id);
const team = (await one(`insert into teams (name, created_by) values ('FC', $1) returning id`, [users[0]])).id;
const m = [];
for (const [i, u] of users.entries()) m.push((await one(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) returning id`, [team, u, i === 0 ? 'admin' : 'member'])).id);

// 자체전 3팀: A=m0,m1 / B=m2,m3 / C=m4,m5
const match = (await one(`insert into matches (team_id, match_date, created_by, team_count, status) values ($1, now(), $2, 3, 'completed') returning id`, [team, m[0]])).id;
for (const [i, label] of ['A', 'A', 'B', 'B', 'C', 'C'].entries()) {
  await db.query(`insert into team_assignments (match_id, team_member_id, group_label) values ($1, $2, $3)`, [match, m[i], label]);
  await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match, m[i]]);
}
const game = async (no, scores) => {
  const g = (await one(`insert into match_games (match_id, game_no) values ($1, $2) returning id`, [match, no])).id;
  for (const [label, score] of Object.entries(scores)) await db.query(`insert into match_game_scores values ($1, $2, $3)`, [g, label, score]);
  return g;
};
const g1 = await game(1, { A: 2, B: 1 });       // A 승, B 패
await game(2, { B: 0, C: 0 });                  // B·C 무
await game(3, { A: 1, B: 1, C: 3 });            // 3팀 동시: C 승, A·B 패
await game(4, { A: 1, B: 1, C: 0 });            // 3팀 공동 1위: A·B 무, C 패

await db.query(`insert into match_goals (game_id, group_label, scorer_member_id, assist_member_id) values ($1, 'A', $2, $3)`, [g1, m[0], m[1]]);
await db.query(`insert into match_goals (game_id, group_label, scorer_member_id) values ($1, 'A', $2)`, [g1, m[0]]);
// 자책골: B의 m2가 넣어 A 점수 → m2 득점으로 세지 않음
await db.query(`insert into match_goals (game_id, group_label, scorer_member_id, is_own_goal) values ($1, 'A', $2, true)`, [g1, m[2]]);

const rec = async (i) => one(`select goals, assists, wins, draws, losses, attend_count from team_member_records where team_member_id = $1`, [m[i]]);
assert.deepEqual(await rec(0), { goals: 2, assists: 0, wins: 1, draws: 1, losses: 1, attend_count: 1 });
assert.deepEqual(await rec(1), { goals: 0, assists: 1, wins: 1, draws: 1, losses: 1, attend_count: 1 });
assert.deepEqual(await rec(2), { goals: 0, assists: 0, wins: 0, draws: 2, losses: 2, attend_count: 1 });
assert.deepEqual(await rec(4), { goals: 0, assists: 0, wins: 1, draws: 1, losses: 1, attend_count: 1 });

// 다른 팀 멤버를 득점자로 넣으면 거부
const other = (await one(`insert into auth.users default values returning id`)).id;
const team2 = (await one(`insert into teams (name, created_by) values ('X', $1) returning id`, [other])).id;
const outsider = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [team2, other])).id;
await assert.rejects(db.query(`insert into match_goals (game_id, group_label, scorer_member_id) values ($1, 'A', $2)`, [g1, outsider]), /이 팀 멤버가 아닙니다/);

// 대외전: 참석 투표자 = US
const ext = (await one(`insert into matches (team_id, match_date, created_by, match_type, opponent_name, status) values ($1, now(), $2, 'external', '상대FC', 'completed') returning id`, [team, m[0]])).id;
await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [ext, m[5]]);
const ge = (await one(`insert into match_games (match_id, game_no) values ($1, 1) returning id`, [ext])).id;
await db.query(`insert into match_game_scores values ($1, 'US', 3), ($1, 'OPP', 2)`, [ge]);
assert.deepEqual(await rec(5), { goals: 0, assists: 0, wins: 2, draws: 1, losses: 1, attend_count: 2 });

// 같은 판 같은 조 점수 중복 불가, 음수 불가
await assert.rejects(db.query(`insert into match_game_scores values ($1, 'US', 1)`, [ge]));
await assert.rejects(db.query(`insert into match_game_scores values ($1, 'X', -1)`, [ge]));
console.log('check-match-records OK');
