// 득점 기록이 이미 있는 DB(매치데이 이전 = master)에 매치데이 마이그레이션만 더해도 되는지 + 합친 득점 구조 점검
// (로컬 WASM Postgres, 운영 DB 미접속) 실행: node scripts/check-matchday-upgrade.mjs [저장소 경로]
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();
const dir = `${REPO}/supabase/migrations`;
const NEW = '20261221000200_matchday_records.sql';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
assert.ok(files.includes(NEW));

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
for (const f of files.filter((f) => f !== NEW)) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));

const rows = async (q, p) => (await db.query(q, p)).rows;
const one = async (q, p) => (await rows(q, p))[0];
const count = async (table) => (await one(`select count(*)::int n from ${table}`)).n;
const as = (uid) => db.exec(`set test.uid = '${uid}'`);
const makeTeam = async (name) => {
  const users = [];
  for (let i = 0; i < 4; i++) users.push((await one(`insert into auth.users default values returning id`)).id);
  const team = (await one(`insert into teams (name, created_by) values ($1, $2) returning id`, [name, users[0]])).id;
  const m = [];
  for (const [i, u] of users.entries()) m.push((await one(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) returning id`, [team, u, i === 0 ? 'admin' : 'member'])).id);
  const match = (await one(`insert into matches (team_id, match_date, created_by, status) values ($1, now() - interval '1 day', $2, 'completed') returning id`, [team, m[0]])).id;
  for (const [i, label] of ['A', 'A', 'B', 'B'].entries()) {
    await db.query(`insert into team_assignments (match_id, team_member_id, group_label) values ($1, $2, $3)`, [match, m[i], label]);
    await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match, m[i]]);
  }
  return { users, team, m, match };
};

// ── master 상태에서 쌓인 기록: 점수 3:1, 득점자를 적은 골은 A 2개(도움 1)·게스트 1개뿐 ──
const a = await makeTeam('FC');
const g1 = (await one(`insert into match_games (match_id, game_no, created_at) values ($1, 1, '2026-12-01T00:00:00Z') returning id`, [a.match])).id;
await db.query(`insert into match_game_scores values ($1, 'A', 3), ($1, 'B', 1)`, [g1]);
await db.query(`insert into match_goals (game_id, group_label, scorer_member_id, assist_member_id) values ($1, 'A', $2, $3)`, [g1, a.m[0], a.m[1]]);
await db.query(`insert into match_goals (game_id, group_label, scorer_member_id) values ($1, 'A', $2)`, [g1, a.m[0]]);
await db.query(`insert into match_goals (game_id, group_label, scorer_guest_name) values ($1, 'B', '용병')`, [g1]);
const OLD_COLS = 'team_member_id, team_id, goals, assists, wins, draws, losses, attend_count';
const snapshot = async () => ({
  games: await rows(`select id, match_id, game_no, created_by, created_at from match_games order by id`),
  scores: await rows(`select * from match_game_scores order by game_id, group_label`),
  goals: await rows(`select * from match_goals order by id`),
  records: await rows(`select ${OLD_COLS} from team_member_records order by team_member_id`),
});
const before = await snapshot();

// ── 새 마이그레이션만 적용 (두 번 적용해도 같은 결과) ──
const sql = fs.readFileSync(`${dir}/${NEW}`, 'utf8');
await db.exec(sql);
assert.deepEqual(await snapshot(), before, '기존 득점·점수·누적 기록이 그대로');
assert.ok((await rows(`select ended_at = created_at same from match_games`)).every((r) => r.same), '기존 판은 끝난 판');

// ── 매치데이 기록도 같은 표·같은 누적으로 들어간다 ──
await as(a.users[0]);
const record = (id, match, q, side, scorer, assist) => db.query(`select record_match_goal($1, $2, $3, $4, $5, $6)`, [id, match, q, side, scorer, assist]);
const newGoal = crypto.randomUUID();
await record(newGoal, a.match, 2, 'B', a.m[2], a.m[3]);
await record(newGoal, a.match, 2, 'B', a.m[2], a.m[3]); // 다시 올리기
const rec = async (id) => one(`select goals, assists, wins, losses, checkins, mvps from team_member_records where team_member_id = $1`, [id]);
assert.deepEqual(await rec(a.m[0]), { goals: 2, assists: 0, wins: 1, losses: 1, checkins: 0, mvps: 0 });
assert.deepEqual(await rec(a.m[2]), { goals: 1, assists: 0, wins: 1, losses: 1, checkins: 0, mvps: 0 });
assert.equal((await rec(a.m[3])).assists, 1);
await db.exec(`update match_games set ended_at = null where game_no = 2`);
await db.exec(sql);
assert.equal((await one(`select ended_at from match_games where game_no = 2`)).ended_at, null, '다시 적용해도 진행 중인 쿼터를 끝내지 않는다');
assert.equal((await rec(a.m[2])).goals, 1);
// 득점·누적을 담는 표·뷰는 하나씩뿐
const names = (await rows(`select table_name n from information_schema.tables where table_schema = 'public'`)).map((r) => r.n);
const scorerTables = await rows(`select table_name n from information_schema.columns where table_schema = 'public' and column_name like 'scorer%id'`);
assert.deepEqual(scorerTables.map((r) => r.n), ['match_goals']);
assert.deepEqual(names.filter((n) => /member.*record/.test(n)), ['team_member_records']);

// ── 멤버 삭제: 골·점수는 남고 이름만 빠진다. 체크인·MVP 표는 함께 지워진다 ──
await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [a.match, a.team, a.m[2]]);
await db.query(`insert into match_mvp_votes (match_id, team_id, voter_id, candidate_id) values ($1, $2, $3, $4), ($1, $2, $4, $3)`, [a.match, a.team, a.m[2], a.m[3]]);
assert.deepEqual(await rec(a.m[2]), { goals: 1, assists: 0, wins: 1, losses: 1, checkins: 1, mvps: 1 });
await db.query(`delete from auth.users where id = $1`, [a.users[2]]); // 계정 삭제 cascade 와 같은 경로
const kept = await one(`select scorer_member_id, assist_member_id from match_goals where id = $1`, [newGoal]);
assert.deepEqual(kept, { scorer_member_id: null, assist_member_id: a.m[3] });
assert.equal(await count('match_goals'), 4);
assert.equal((await one(`select score from match_game_scores s join match_games g on g.id = s.game_id where g.game_no = 2 and s.group_label = 'B'`)).score, 1);
assert.equal(await count('match_checkins'), 0);
assert.equal(await count('match_mvp_votes'), 0);

// ── 팀 삭제: 득점자·도움이 모두 있는 골이 있어도 막히지 않고 전부 지워진다. 다른 팀 기록은 그대로 ──
const b = await makeTeam('B');
await as(b.users[0]);
await record(crypto.randomUUID(), b.match, 1, 'A', b.m[0], b.m[1]);
await record(crypto.randomUUID(), b.match, 1, 'A', b.m[1], b.m[0]);
await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [b.match, b.team, b.m[1]]);
await db.query(`select remove_match_goal(id, $1) from match_goals where scorer_member_id = $2`, [b.match, b.m[1]]);
assert.equal(await count('match_goal_removals'), 1);
await db.query(`delete from teams where id = $1`, [b.team]);
assert.deepEqual([await count('match_games'), await count('match_goals'), await count('match_checkins')], [2, 4, 0]);
await db.query(`delete from teams where id = $1`, [a.team]);
for (const table of ['match_games', 'match_game_scores', 'match_goals', 'match_goal_removals', 'match_checkins', 'match_mvp_votes']) assert.equal(await count(table), 0, table);
console.log('check-matchday-upgrade OK');
