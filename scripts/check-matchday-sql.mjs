// 매치데이 기록(체크인·득점·쿼터·MVP) RLS·득점 구조 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// schema.sql + 전체 마이그레이션을 실제 순서대로 적용한 DB 에서 authenticated 역할로 확인한다.
// 실행: (pglite 가 설치된 폴더에서) node check-matchday-sql.mjs [저장소 경로]
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create publication supabase_realtime;
`);
await db.exec(fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
// 기본 표 권한만 준다. 경기 기록·매치데이 표의 권한은 마이그레이션 안의 GRANT 만으로 충분해야 한다
await db.exec(`
  grant usage on schema public, auth to authenticated, anon;
  grant select, insert, update, delete on all tables in schema public to authenticated;
  grant execute on all functions in schema auth to authenticated, anon;
`);
const dir = `${REPO}/supabase/migrations`;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));
const { isMatchOver } = await import(new URL(`file:///${REPO.replace(/\\/g, '/')}/src/features/matchday/utils/matchday.ts`).href);

const ADMIN = '00000000-0000-0000-0000-0000000000a1', MEMBER = '00000000-0000-0000-0000-0000000000b2', OUTSIDER = '00000000-0000-0000-0000-0000000000c3';
const one = async (q, p) => (await db.query(q, p)).rows[0];
await db.query(`insert into auth.users (id) values ($1), ($2), ($3)`, [ADMIN, MEMBER, OUTSIDER]);
const t = await one(`insert into teams (name) values ('FC') returning id`);
const t2 = await one(`insert into teams (name) values ('Other') returning id`);
const am = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t.id, ADMIN]);
const mm = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [t.id, MEMBER]);
const om = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t2.id, OUTSIDER]);
const g = await one(`insert into matches (team_id, match_type, opponent_name, match_date, created_by) values ($1, 'external', '상대FC', now() + interval '1 day', $2) returning id`, [t.id, am.id]);
const og = await one(`insert into matches (team_id, match_date, created_by) values ($1, now() + interval '1 day', $2) returning id`, [t2.id, om.id]);

const as = async (uid) => db.exec(`reset role; set test.uid = '${uid}'; set role authenticated;`);
const root = async () => db.exec(`reset role;`);
const rls = /row-level security/;
const goal = (side, scorer, assist, { match = g.id, q = 1, id = crypto.randomUUID() } = {}) =>
  one(`select * from record_match_goal($1, $2, $3, $4, $5, $6)`, [id, match, q, side, scorer, assist]);
const direct = (game, label, scorer) => db.query(`insert into match_goals (game_id, group_label, scorer_member_id) values ($1, $2, $3)`, [game, label, scorer]);
const score = async (match = g.id) =>
  Object.fromEntries((await db.query(`select g.game_no || s.group_label k, s.score from match_game_scores s join match_games g on g.id = s.game_id where g.match_id = $1`, [match])).rows.map((r) => [r.k, r.score]));
const adminOnly = /총무만/;
const remove = (id, match = g.id) => db.query(`select remove_match_goal($1, $2)`, [id, match]);

// 1. 득점: 총무만, 우리 팀 멤버만, 다른 팀 경기에 우리 team_id 붙이기 불가
await as(MEMBER);
await assert.rejects(() => goal('US', mm.id, null), adminOnly);
await as(ADMIN);
const first = await goal('US', mm.id, am.id);
assert.deepEqual(await score(), { '1US': 1, '1OPP': 0 }, '골과 점수가 함께 — 상대 0점 행도 같이 생겨 승패가 나온다');
const opp = await goal('OPP', null, null);
await assert.rejects(() => goal('US', om.id, null), /이 팀 멤버가 아닙니다/); // 다른 팀 선수
await assert.rejects(() => goal('A', mm.id, null, { match: og.id }), adminOnly); // 다른 팀 경기
await assert.rejects(() => goal('US', mm.id, mm.id), /check/); // 자기 도움
await assert.rejects(() => goal('OPP', mm.id, null), /상대 득점/); // 상대 득점에 우리 선수
await assert.rejects(() => goal('A', mm.id, null), /없는 편/); // 대외전에 자체전 라벨
assert.deepEqual(await score(), { '1US': 1, '1OPP': 1 }, '거부된 골은 점수도 안 올린다');
// 다시 올려도·두 번 지워도 점수는 한 번만
await goal('US', mm.id, am.id, { id: first.id });
assert.deepEqual(await score(), { '1US': 1, '1OPP': 1 });
const extra = await goal('US', null, null, { q: 2 });
assert.deepEqual(await score(), { '1US': 1, '1OPP': 1, '2US': 1, '2OPP': 0 });
// 표에 바로 쓰는 것도 총무만
await as(MEMBER);
await assert.rejects(() => direct(first.game_id, 'US', mm.id), rls);
await assert.rejects(() => db.query(`insert into match_games (match_id, game_no) values ($1, 9)`, [g.id]), rls);
await assert.rejects(() => remove(extra.id), adminOnly);
assert.equal((await score())['2US'], 1);
await as(ADMIN);
await remove(extra.id);
await remove(extra.id);
const undone = { '1US': 1, '1OPP': 1, '2US': 0, '2OPP': 0 };
assert.deepEqual(await score(), undone);
// 취소한 골은 보관본을 다시 올려도 되살아나지 않는다. 취소가 먼저 도착한 골도 마찬가지
await goal('US', null, null, { q: 2, id: extra.id });
const never = crypto.randomUUID();
await remove(never);
await goal('US', null, null, { q: 2, id: never });
assert.deepEqual(await score(), undone, '취소한 골이 되살아남');

// 2. 다른 팀은 못 본다
await as(OUTSIDER);
for (const table of ['match_games', 'match_game_scores', 'match_goals']) assert.equal((await one(`select count(*)::int c from ${table}`)).c, 0);
await assert.rejects(() => remove(first.id), adminOnly); // 다른 팀 총무
await remove(first.id, og.id); // 자기 팀 경기라고 속여도 우리 골은 그대로
await root();
assert.ok(await one(`select 1 from match_goals where id = $1`, [first.id]));
await as(OUTSIDER);
assert.equal((await one(`select count(*)::int c from match_goal_removals where match_id = $1`, [g.id])).c, 0);
await as(MEMBER);
assert.equal((await one(`select count(*)::int c from match_goals`)).c, 2);

// 3. 체크인: 본인은 되고 남 대신은 총무만
await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g.id, t.id, mm.id]);
await assert.rejects(() => db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g.id, t.id, am.id]), rls);
await as(ADMIN);
await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g.id, t.id, am.id]);

// 4. 쿼터 종료: 총무만
await db.query(`select end_match_game($1, 1)`, [g.id]);
assert.ok((await one(`select ended_at from match_games where match_id = $1 and game_no = 1`, [g.id])).ended_at);
await as(MEMBER);
await assert.rejects(() => db.query(`select end_match_game($1, 2)`, [g.id]), adminOnly);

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
// 두 팀에 속한 사람이 표를 다른 팀의 내 회원 id 로 옮기고 다시 투표 → 2표가 되면 안 된다
await root();
const am2 = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [t2.id, ADMIN]);
await as(ADMIN);
await assert.rejects(() => db.query(`update match_mvp_votes set voter_id = $1 where voter_id = $2`, [am2.id, am.id]), rls);
await assert.rejects(() => mvp(am.id, mm.id), /duplicate|unique/);

// 5b. 시간이 지나 자동으로 '종료 후'가 된 경기(status 그대로 open)도 MVP 투표 가능 — 앱 단계 판정과 같은 기준
await root();
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const tm = await one(`insert into matches (team_id, match_date, created_by) values ($1, $2, $3) returning id`, [t.id, ago(4.1), am.id]);
const tn = await one(`insert into matches (team_id, match_date, created_by) values ($1, $2, $3) returning id`, [t.id, ago(3.9), am.id]);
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
const rec = Object.fromEntries((await db.query(`select * from team_member_records`)).rows.map((r) => [r.team_member_id, r]));
assert.equal(rec[mm.id].goals, 1);
assert.equal(rec[am.id].assists, 1);
assert.equal(rec[mm.id].checkins, 1);
assert.equal(rec[am.id].mvps, 2); // 1:1 동표 → 둘 다 MVP + 5b 경기 단독 MVP
assert.equal(rec[mm.id].mvps, 1);
assert.equal(rec[om.id], undefined); // 다른 팀 멤버는 안 보임


// 7. 자체전 두 팀·세 팀: 0점 행은 두 팀일 때만 (세 팀이면 안 뛴 조에 패배를 주지 않게)
await as(ADMIN);
await goal('A', mm.id, null, { match: tn.id });
assert.deepEqual(await score(tn.id), { '1A': 1, '1B': 0 });
for (const label of ['C', 'E']) await assert.rejects(() => goal(label, null, null, { match: tn.id }), /없는 편/); // 두 팀인데 없는 조
assert.deepEqual(await score(tn.id), { '1A': 1, '1B': 0 });
await root();
await db.query(`update matches set team_count = 3 where id = $1`, [tm.id]);
await as(ADMIN);
await goal('A', mm.id, null, { match: tm.id });
await goal('C', null, null, { match: tm.id });
await assert.rejects(() => goal('D', null, null, { match: tm.id }), /없는 편/);
assert.deepEqual(await score(tm.id), { '1A': 1, '1C': 1 });

// 8. 실시간 구독 대상
await root();
const pub = (await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).rows.map((r) => r.tablename);
for (const table of ['match_games', 'match_game_scores', 'match_goals', 'match_checkins', 'match_mvp_votes']) assert.ok(pub.includes(table), table);

// 9. 로그인 안 한 역할은 기록 함수를 못 부른다
await db.exec(`set role anon`);
await assert.rejects(() => remove(first.id), /permission denied/);
for (const call of [`match_is_over('${g.id}')`, `match_in_team('${g.id}', '${t.id}')`, `is_match_team_member('${g.id}', '${am.id}')`])
  await assert.rejects(() => db.query(`select ${call}`), /permission denied for function/, `anon 이 ${call} 실행`);
await root();
console.log('matchday records SQL ok (10 groups)');
