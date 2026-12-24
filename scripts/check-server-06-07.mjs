// 승인 요청안 06(자책골)·07(팀 만들기 요청 번호) 점검: node scripts/check-server-06-07.mjs   (로컬 pglite. 운영 DB 미접속)
// 예전 앱 호출이 그대로 되는지 / 자책골이 맞는 편 점수로 들어가고 누적 득점에서 빠지는지 / 같은 번호는 한 팀 / 남의 번호·권한 / 되돌리기·재실행.
// 진짜 동시 요청 두 개는 pglite(연결 하나)로 못 본다 — 시험 서버 목록에 적었다.
import assert from 'node:assert/strict';
import { draft, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
for (const u of ['팀장', '팀원', '남']) await addUser(u);
const team = (await as('팀장', `select (create_team('FC', 'futsal')).id, (select invite_code from teams limit 1) as code`))[0].id;
const code = (await one(`select invite_code from teams where id = $1`, [team])).invite_code;
await as('팀원', `select * from join_team_by_invite('${code}')`);
const member = (await one(`select id from team_members where team_id = $1 and user_id = $2`, [team, U.팀원])).id;
const boss = (await one(`select id from team_members where team_id = $1 and user_id = $2`, [team, U.팀장])).id;
const match = async (type) => (await one(`insert into matches (team_id, match_type, opponent_name, match_date, created_by) values ($1, $2, $4, now(), $3) returning id`, [team, type, boss, type === 'external' ? '상대' : null])).id;
const [ext, intra] = [await match('external'), await match('intra')];
const id = () => crypto.randomUUID();
const q = (v) => (v == null ? 'null' : `'${v}'`);
/** 예전 앱은 own 을 보내지 않는다 */
const goal = (who, { gid = id(), m = ext, side = 'US', by = null, help = null, own } = {}) =>
  as(who, `select * from record_match_goal(p_id => '${gid}', p_match_id => '${m}', p_game_no => 1, p_group_label => '${side}', p_scorer_member_id => ${q(by)}, p_assist_member_id => ${q(help)}, p_created_at => now()${own === undefined ? '' : `, p_is_own_goal => ${own}`})`);
const score = async (m) => Object.fromEntries((await db.query(`select s.group_label k, s.score v from match_game_scores s join match_games g on g.id = s.game_id where g.match_id = $1`, [m])).rows.map((r) => [r.k, r.v]));
const goals = async (who) => (await one(`select goals from team_member_records where team_member_id = $1`, [who])).goals;

// ── 06 ──
assert.match(String(await goal('팀장', { own: true })), /does not exist/, '적용 전 서버는 새 인자를 모른다');
await db.exec(draft('06-own-goal.sql')); await db.exec(draft('06-own-goal.sql'));
assert.equal((await db.query(`select 1 from pg_proc where proname = 'record_match_goal'`)).rows.length, 1, '같은 이름 함수가 둘이면 예전 앱 호출이 모호하다');
assert.equal((await goal('팀장', { by: member }))[0].is_own_goal, false, '예전 앱 호출');
const own = id();
assert.equal((await goal('팀장', { gid: own, side: 'OPP', by: member, own: true }))[0].is_own_goal, true);
await goal('팀장', { gid: own, side: 'OPP', by: member, own: true }); // 다시 보내도 한 번
assert.deepEqual(await score(ext), { US: 1, OPP: 1 });
assert.equal(await goals(member), 1, '자책골이 누적 득점에 들어감');
assert.match(String(await goal('팀장', { side: 'OPP', by: member })), /상대 득점/); // 보통 골 규칙은 그대로
assert.match(String(await goal('팀장', { side: 'OPP', by: member, help: boss, own: true })), /도움을 넣을 수 없/);
assert.match(String(await goal('팀장', { side: 'US', by: member, own: true })), /상대 점수로/);
assert.equal((await goal('팀장', { side: 'US', own: true }))[0].is_own_goal, true, '상대의 자책골');
assert.equal((await goal('팀장', { m: intra, side: 'A', by: member, own: true }))[0].is_own_goal, true);
assert.match(String(await goal('팀원', { side: 'OPP', own: true })), /총무만/); assert.match(String(await goal('남', { own: true })), /총무만/);
assert.match(String(await goal('로그인안함', { own: true })), /permission denied/);
await as('팀장', `select remove_match_goal('${own}', '${ext}')`);
assert.deepEqual(await score(ext), { US: 2, OPP: 0 });
assert.equal((await goal('팀장', { gid: own, side: 'OPP', by: member, own: true }))[0]?.id ?? null, null, '지운 자책골이 되살아남');
assert.deepEqual(await score(ext), { US: 2, OPP: 0 });
await db.exec(draft('06-own-goal-rollback.sql')); await db.exec(draft('06-own-goal-rollback.sql'));
assert.equal((await goal('팀장', { by: member }))[0].is_own_goal, false); assert.match(String(await goal('팀장', { own: true })), /does not exist/);
assert.equal((await one(`select count(*)::int n from match_goals where is_own_goal`)).n, 2, '되돌려도 저장한 표시는 남는다');
assert.match(String(await goal('로그인안함')), /permission denied/);
await db.exec(draft('06-own-goal.sql'));

// ── 07 ──
const make = (who, name, rid) => as(who, `select id, name from create_team(p_name => '${name}', p_sport => 'football'${rid ? `, p_request_id => '${rid}'` : ''})`);
const count = async (name) => (await one(`select count(*)::int n from teams where name = $1`, [name])).n;
await db.exec(draft('07-create-team-request.sql')); await db.exec(draft('07-create-team-request.sql'));
assert.equal((await db.query(`select 1 from pg_proc where proname = 'create_team'`)).rows.length, 1);
assert.equal((await as('팀장', `select name from create_team(p_name => '아주 예전 앱')`))[0].name, '아주 예전 앱');
await make('팀장', '예전 앱'); await make('팀장', '예전 앱'); assert.equal(await count('예전 앱'), 2, '번호가 없으면 지금과 같다');
const rid = id();
const first = (await make('팀장', '새 팀', rid))[0].id;
assert.equal((await make('팀장', '새 팀', rid))[0].id, first); assert.equal((await make('팀장', '이름 고침', rid))[0].name, '새 팀');
assert.equal(await count('새 팀'), 1); assert.equal(await count('이름 고침'), 0);
assert.equal((await one(`select count(*)::int n from team_members where team_id = $1`, [first])).n, 1);
const other = (await make('남', '남의 팀', rid))[0].id; // 같은 번호라도 남의 팀을 받지 않는다
assert.notEqual(other, first);
for (const who of ['팀장', '남', '로그인안함']) assert.match(String(await as(who, `select * from team_create_requests`)), /permission denied/);
assert.match(String(await make('로그인안함', 'x', id())), /permission denied/);
// 다시 부를 때 지금 팀장이 아니면 초대 코드를 주지 않는다: 팀장 → 팀원 → 내보내짐 → 팀 삭제, 그리고 남이 같은 번호
const again = async (who, r = rid) => { const x = await as(who, `select id, invite_code from create_team(p_name => '새 팀', p_sport => 'football', p_request_id => '${r}')`); return typeof x === 'string' ? x : x[0]; };
const secret = (await one(`select invite_code from teams where id = $1`, [first])).invite_code;
const role = (who, to) => db.query(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) on conflict (team_id, user_id) do update set role = excluded.role`, [first, U[who], to]);
assert.deepEqual(await again('팀장'), { id: first, invite_code: secret });
await role('팀원', 'admin'); await role('팀장', 'member');
assert.deepEqual(await again('팀장'), { id: first, invite_code: null }, '팀장에서 내려온 사람이 초대 코드를 받음');
await role('팀장', 'admin'); assert.equal((await again('팀장')).invite_code, secret, '다시 팀장이 되면 받는다');
await db.query(`delete from team_members where team_id = $1 and user_id = $2`, [first, U.팀장]);
assert.match(String(await again('팀장')), /지금은 팀원이 아니에요/, '내보내진 사람이 초대 코드를 받음');
const theirs = await again('남'); assert.ok(theirs.id === other && theirs.invite_code !== secret);
const mate = await again('팀원'); assert.ok(mate.id !== first && mate.invite_code !== secret, '지금 팀장이라도 남의 번호로는 새 팀이 생긴다');
assert.equal((await one(`select invite_code from teams where id = $1`, [first])).invite_code, secret, '답에서만 비우고 저장된 코드는 그대로');
await db.query(`delete from teams where id = $1`, [first]);
const fresh = await again('팀장'); assert.ok(fresh.id !== first && fresh.invite_code !== secret, '지운 팀의 번호가 남아 막힘');
await db.exec(draft('04-admin-only-columns.sql')); // 04 와 함께 써도 된다
assert.equal((await make('팀장', '함께', id())).length, 1);
await db.exec(draft('07-create-team-request-rollback.sql')); await db.exec(draft('07-create-team-request-rollback.sql'));
assert.equal((await make('팀장', '되돌린 뒤')).length, 1); assert.match(String(await make('팀장', 'x', id())), /does not exist/);
await db.exec(draft('07-create-team-request.sql'));
assert.equal((await make('팀장', '다시 적용', id())).length, 1);
console.log('승인 요청안 06·07 점검 통과');
