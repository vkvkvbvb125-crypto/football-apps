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
const user = async (name = '멤버') => (await one(`insert into auth.users (raw_user_meta_data) values (jsonb_build_object('name', $1::text)) returning id`, [name])).id;
const plan = async () => (await one(`select account_deletion_plan() p`)).p;
const remove = async (p) => db.query(`select delete_my_account($1::jsonb)`, [JSON.stringify(p ?? await plan())]); // 앱과 같은 순서: 계획 조회 → 그대로 돌려주며 삭제
const newTeam = async (name, by) => (await one(`insert into teams (name, created_by) values ($1, $2) returning id`, [name, by])).id;
const join = async (t, u, role, at = 'now') => (await one(`insert into team_members (team_id, user_id, role, joined_at) values ($1, $2, $3, $4) returning id`, [t, u, role, at])).id;
const teamExists = async (t) => (await count(`select count(*) n from teams where id = $1`, [t])) === 1;
const userExists = async (u) => (await count(`select count(*) n from auth.users where id = $1`, [u])) === 1;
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
await remove();
assert.equal(await count(`select count(*) n from auth.users where id = $1`, [MEMBER]), 0);
assert.equal(await count(`select count(*) n from profiles where id = $1`, [MEMBER]), 0);
assert.equal(await count(`select count(*) n from team_members where id = $1`, [memberM]), 0);
assert.equal(await count(`select count(*) n from attendance_votes where team_member_id = $1`, [memberM]), 0);
assert.equal(await count(`select count(*) n from polls where team_id = $1 and author_id is null`, [team]), 1);

// 2) 확인 화면이 본 계획과 달라지면 아무것도 지우지 않는다 (일반 멤버만 있던 팀에 총무가 생김)
const OTHER = await user('이어받는이');
await db.query(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member')`, [team, OTHER]);
await as(ADMIN);
const stale = await plan();
assert.deepEqual(stale, [{ team_id: team, team_name: 'FC', action: 'delete', other_members: 1 }]);

// 3) 다른 총무가 있으면 삭제 가능. 경기·공지·팀은 남고 작성자만 비워진다
await db.query(`update team_members set role = 'admin' where user_id = $1`, [OTHER]);
await assert.rejects(remove(stale), /PLAN_CHANGED/);
await assert.rejects(db.query(`select delete_my_account(null)`), /PLAN_CHANGED/);
assert.ok(await userExists(ADMIN) && await teamExists(team));
assert.deepEqual(await plan(), [{ team_id: team, team_name: 'FC', action: 'handover', other_admins: 1, heir_id: OTHER, heir_name: '이어받는이' }]);
await remove();
assert.equal((await one(`select role from team_members where team_id = $1 and user_id = $2`, [team, OTHER])).role, 'admin');
assert.equal(await count(`select count(*) n from auth.users where id = $1`, [ADMIN]), 0);
assert.equal(await count(`select count(*) n from matches where id = $1 and created_by is null`, [match]), 1);
assert.equal(await count(`select count(*) n from announcements where team_id = $1 and author_id is null`, [team]), 1);
assert.equal(await count(`select count(*) n from teams where id = $1 and created_by is null`, [team]), 1);

// 4) 혼자인 팀의 총무 → 팀째 삭제
const soloTeam = (await one(`insert into teams (name, created_by) values ('SOLO', $1) returning id`, [SOLO])).id;
const soloM = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [soloTeam, SOLO])).id;
await db.query(`insert into matches (team_id, match_date, created_by) values ($1, now(), $2)`, [soloTeam, soloM]);
await as(SOLO);
await remove();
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

// 6) 다른 총무가 여러 명 → 가장 먼저 가입한 총무. 더 먼저 가입한 일반 멤버는 고르지 않는다. 가입 시각이 같으면 id 순
{
  const [A, OLD, B, C] = [await user('A'), await user('일반'), await user('B'), await user('C')];
  const t = await newTeam('ORDER', A);
  await join(t, A, 'admin', '2026-01-01'); await join(t, OLD, 'member', '2026-01-02');
  await join(t, C, 'admin', '2026-01-04'); await join(t, B, 'admin', '2026-01-03');
  await as(A);
  assert.equal((await plan())[0].heir_id, B);
  assert.equal((await plan())[0].other_admins, 2);
  await db.query(`update team_members set joined_at = '2026-01-03' where user_id = $1`, [C]);
  const first = (await one(`select user_id from team_members where team_id = $1 and user_id in ($2, $3) order by id limit 1`, [t, B, C])).user_id;
  assert.equal((await plan())[0].heir_id, first);
  await remove();
  assert.equal(await count(`select count(*) n from team_members where team_id = $1 and role = 'admin'`, [t]), 2);
  assert.equal((await one(`select role from team_members where user_id = $1`, [OLD])).role, 'member');
}

// 7) 일반 멤버만 있음 → 팀과 모든 팀 데이터 삭제. 멤버 계정은 남는다.
//    정원 1명 경기에 여럿이 참석(대기자 있음)해도 승격 트리거 때문에 막히지 않아야 한다
const fill = async (t, members) => {
  const m = (await one(`insert into matches (team_id, match_date, capacity, created_by) values ($1, now(), 1, $2) returning id`, [t, members[0]])).id;
  for (const id of members) {
    await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [m, id]);
    await db.query(`insert into team_assignments (match_id, team_member_id, group_label) values ($1, $2, 'A')`, [m, id]);
    await db.query(`insert into waitlist (match_id, team_member_id, position) values ($1, $2, 1)`, [m, id]);
  }
  const s = (await one(`insert into settlements (match_id, team_id, total_amount, per_person, created_by) values ($1, $2, 100, 50, $3) returning id`, [m, t, members[0]])).id;
  for (const id of members) await db.query(`insert into settlement_shares (settlement_id, team_member_id, amount) values ($1, $2, 50)`, [s, id]);
  await db.query(`insert into match_bookings (match_id, team_id, venue_name, fee) values ($1, $2, '구장', 100)`, [m, t]);
  await db.query(`insert into favorite_venues (team_id, name, created_by) values ($1, '구장', $2)`, [t, members[0]]);
  await db.query(`insert into team_settings (team_id, account_no) values ($1, '1')`, [t]);
  const g = (await one(`insert into match_games (match_id, game_no, created_by) values ($1, 1, $2) returning id`, [m, members[0]])).id;
  await db.query(`insert into match_game_scores (game_id, group_label, score) values ($1, 'A', 1)`, [g]);
  await db.query(`insert into match_goals (game_id, group_label, scorer_member_id) values ($1, 'A', $2)`, [g, members[1]]);
  await db.query(`insert into announcements (team_id, author_id, title, body) values ($1, $2, '공지', '내용')`, [t, members[0]]);
  const p = (await one(`insert into polls (team_id, author_id, question, options) values ($1, $2, '투표', '["a","b"]'::jsonb) returning id`, [t, members[0]])).id;
  await db.query(`insert into poll_responses (poll_id, team_member_id, option_index) values ($1, $2, 0)`, [p, members[1]]);
  await db.query(`insert into notifications (team_id, user_id, title, body) select $1, user_id, 't', 'b' from team_members where team_id = $1`, [t]);
  await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [m, t, members[1]]);
  await db.query(`insert into match_goal_removals (match_id, goal_id) values ($1, gen_random_uuid())`, [m]);
  await db.query(`insert into match_mvp_votes (match_id, team_id, voter_id, candidate_id) values ($1, $2, $3, $4)`, [m, t, members[0], members[1]]);
};
const TABLES = ['teams', 'team_members', 'matches', 'attendance_votes', 'team_assignments', 'waitlist', 'waitlist_promotions', 'settlements', 'settlement_shares',
  'match_bookings', 'favorite_venues', 'team_settings', 'match_games', 'match_game_scores', 'match_goals', 'announcements', 'polls', 'poll_responses', 'notifications',
  'match_checkins', 'match_goal_removals', 'match_mvp_votes'];
const snapshot = async () => {
  const out = {};
  for (const t of [...TABLES, 'profiles', 'auth.users']) out[t] = (await db.query(`select to_jsonb(x) j from ${t} x order by 1`)).rows.map((r) => JSON.stringify(r.j));
  return out;
};
{
  const before = await snapshot();
  const [A, M1, M2] = [await user('A'), await user('M1'), await user('M2')];
  const t = await newTeam('MEMBERS', A);
  const ids = [await join(t, A, 'admin'), await join(t, M1, 'member'), await join(t, M2, 'member')];
  await fill(t, ids);
  await as(A);
  assert.deepEqual(await plan(), [{ team_id: t, team_name: 'MEMBERS', action: 'delete', other_members: 2 }]);
  await remove();
  assert.ok(!(await userExists(A)) && await userExists(M1) && await userExists(M2));
  const after = await snapshot();
  for (const x of TABLES) assert.deepEqual(after[x], before[x], `${x}: 삭제된 팀 데이터가 남거나 다른 팀 데이터가 바뀜`);
  // 팀을 가리키는 새 테이블이 생기면 여기서 알아챈다 (모두 위 목록에 있어야 한다)
  const refs = (await db.query(`select distinct conrelid::regclass::text n from pg_constraint where contype = 'f' and confrelid in ('teams'::regclass, 'matches'::regclass, 'team_members'::regclass)`)).rows.map((r) => r.n);
  assert.deepEqual(refs.filter((n) => !TABLES.includes(n)), []);
}

// 8) 여러 팀: 팀마다 따로 판단 (이양 / 일반 멤버만 / 혼자 / 나는 일반 멤버) + 9) 중간 실패 시 전부 롤백
{
  const [A, B, M] = [await user('A'), await user('B'), await user('M')];
  const [keep, gone, solo, guest] = [await newTeam('1-이양', A), await newTeam('2-삭제', A), await newTeam('3-혼자', A), await newTeam('4-멤버', A)];
  const k = [await join(keep, A, 'admin'), await join(keep, B, 'admin'), await join(keep, M, 'member')];
  const g = [await join(gone, A, 'admin'), await join(gone, B, 'member'), await join(gone, M, 'member')];
  await join(solo, A, 'admin');
  await join(guest, B, 'admin'); await join(guest, A, 'member');
  await fill(keep, k); await fill(gone, g);
  await as(A);
  assert.deepEqual((await plan()).map((p) => [p.team_name, p.action]), [['1-이양', 'handover'], ['2-삭제', 'delete'], ['3-혼자', 'delete']]);

  // 팀·경기 삭제가 끝난 뒤 마지막 단계(auth.users 삭제)에서 실패
  await db.exec(`create function boom() returns trigger language plpgsql as $$ begin raise exception 'BOOM'; end $$;
    create trigger boom before delete on auth.users for each row execute function boom();`);
  const before = await snapshot();
  await assert.rejects(remove(), /BOOM/);
  assert.deepEqual(await snapshot(), before);
  await db.exec(`drop trigger boom on auth.users; drop function boom();`);

  await remove();
  assert.deepEqual([await teamExists(keep), await teamExists(gone), await teamExists(solo), await teamExists(guest)], [true, false, false, true]);
  assert.equal(await count(`select count(*) n from matches where team_id = $1`, [keep]), 1);
  assert.equal(await count(`select count(*) n from teams where id in ($1, $2) and created_by is null`, [keep, guest]), 2); // 만든 사람이어도 연쇄 삭제되지 않는다
  assert.ok(await userExists(B) && await userExists(M));
}

// 10) 악용 불가: 실제 앱 역할(authenticated / anon)로 호출
{
  const [A, M, X] = [await user('A'), await user('M'), await user('X')];
  const t = await newTeam('TARGET', A);
  await join(t, A, 'admin'); await join(t, M, 'member');
  await as(A);
  const victimPlan = await plan();
  await db.exec(`grant usage on schema public, auth to authenticated, anon; grant select, insert, update, delete on all tables in schema public to authenticated, anon`);
  await db.exec(`set role authenticated`);
  for (const u of [M, X]) { // 같은 팀 일반 멤버, 남
    await as(u);
    assert.deepEqual(await plan(), []); // 남의 팀 계획은 보이지 않는다
    await assert.rejects(remove(victimPlan), /PLAN_CHANGED/); // 남의 팀 id 를 넣어도 거부
    await db.query(`delete from teams where id = $1`, [t]); // RLS: 0행
    await db.query(`update team_members set role = 'admin' where team_id = $1 and user_id = $2`, [t, u]);
  }
  await remove(); // X 는 자기 계정만 지운다
  await db.exec(`reset role`);
  assert.ok(await teamExists(t) && await userExists(A) && await userExists(M) && !(await userExists(X)));
  assert.equal((await one(`select role from team_members where user_id = $1`, [M])).role, 'member');
  await db.exec(`set role anon`);
  await assert.rejects(plan(), /permission denied/);
  await assert.rejects(remove([]), /permission denied/);
  await db.exec(`reset role`);
}

// 11) 로그인 안 한 호출은 거부, 안내 없이 지우던 예전 인자 없는 함수는 없다
await db.exec(`reset test.uid`);
await assert.rejects(remove([]), /not authenticated/);
await assert.rejects(db.query(`select delete_my_account()`), /does not exist/);
console.log('check-account-deletion OK');
