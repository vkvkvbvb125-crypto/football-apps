// 내보내기·계정 삭제·팀 삭제 때 실제로 지워지는 것: node scripts/check-member-removal.mjs   (로컬 pglite. 운영 DB 미접속)
// 지금 서버(03 적용 전)와 승인 요청안 03 적용 뒤를 비교한다. 앱의 내보내기 안내 문구와 docs/server-approval/03-member-removal.md 의 표가 이 결과다.
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
const n = async (q, p) => (await one(`select count(*)::int as n from ${q}`, p)).n;
const TABLES = {
  '납부 행(진행 중)': (m) => [`settlement_shares x join settlements s on s.id = x.settlement_id where x.team_member_id = $1 and s.status = 'open'`, m],
  '납부 행(지난 정산)': (m) => [`settlement_shares x join settlements s on s.id = x.settlement_id where x.team_member_id = $1 and s.status = 'done'`, m],
  '참석 투표': (m) => [`attendance_votes where team_member_id = $1`, m],
  '팀 나누기': (m) => [`team_assignments where team_member_id = $1`, m],
  '투표 응답': (m) => [`poll_responses where team_member_id = $1`, m],
  '체크인': (m) => [`match_checkins where team_member_id = $1`, m],
  'MVP 표(준 것·받은 것)': (m) => [`match_mvp_votes where voter_id = $1 or candidate_id = $1`, m],
};
let seq = 0;
/** 팀 하나: 팀장, 다른 팀장, 대상(기록이 다 있는 사람), 팀원 */
async function world() {
  const k = ++seq;
  const names = ['팀장', '부팀장', '대상', '팀원'].map((x) => x + k);
  for (const x of names) await addUser(x);
  await db.exec(`set test.uid = '${U[names[0]]}'`);
  const team = (await one(`insert into teams (name, created_by) values ('FC', $1) returning id`, [U[names[0]]])).id;
  const M = {};
  for (const [i, x] of names.entries()) M[x.slice(0, -String(k).length)] = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) returning id`, [team, U[x], i < 2 ? 'admin' : 'member'])).id;
  const name = `대상${k}`;
  await db.query(`update profiles set display_name = $1 where id = $2`, [name, U[name]]);
  const match = async () => (await one(`insert into matches (team_id, match_date) values ($1, now() - interval '5 hours') returning id`, [team])).id;
  const games = [await match(), await match()];
  const ids = [];
  for (const g of games) ids.push((await one(`select create_settlement($1, 30000, $2::jsonb, null, '은행', '1', '가') as id`, [g, JSON.stringify([M.팀장, M.대상, M.팀원].map((id) => ({ team_member_id: id })))])).id);
  await db.query(`update settlement_shares set confirmed_at = now() where settlement_id = $1`, [ids[1]]);
  await db.query(`update settlements set status = 'done' where id = $1`, [ids[1]]);
  const [g] = games;
  const poll = (await one(`insert into polls (team_id, author_id, question, options) values ($1, $2, 'q', '["a","b"]') returning id`, [team, M.대상])).id;
  await db.query(`insert into announcements (team_id, author_id, title, body) values ($1, $2, 't', 'b')`, [team, M.대상]);
  for (const id of [M.대상, M.팀원]) {
    await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [g, id]);
    await db.query(`insert into team_assignments (match_id, team_member_id, group_label) values ($1, $2, 'A')`, [g, id]);
    await db.query(`insert into poll_responses (poll_id, team_member_id, option_index) values ($1, $2, 0)`, [poll, id]);
    await db.query(`insert into match_checkins (match_id, team_id, team_member_id) values ($1, $2, $3)`, [g, team, id]);
  }
  await db.query(`insert into match_mvp_votes (match_id, team_id, voter_id, candidate_id) values ($1, $2, $3, $4), ($1, $2, $4, $3)`, [g, team, M.대상, M.팀원]);
  const quarter = (await one(`insert into match_games (match_id, game_no) values ($1, 1) returning id`, [g])).id;
  await db.query(`insert into match_goals (game_id, group_label, scorer_member_id, assist_member_id) values ($1, 'A', $2, $3)`, [quarter, M.대상, M.팀원]);
  return { team, M, ids, who: name, admin: names[0], names };
}
const left = async (m) => Object.fromEntries(await Promise.all(Object.entries(TABLES).map(async ([k, q]) => { const [sql, id] = q(m); return [k, await n(sql, [id])]; })));
const shares = (id) => db.query(`select guest_name, amount, confirmed_at is not null as paid, former_user_id is not null as former from settlement_shares where settlement_id = $1 order by guest_name nulls first`, [id]).then((r) => r.rows);
const total = async (id) => (await one(`select count(*)::int as people, coalesce(sum(amount), 0)::int as sum from settlement_shares where settlement_id = $1`, [id]));
const kept = async (w) => ({ 공지: await n(`announcements where team_id = $1`, [w.team]), 투표: await n(`polls where team_id = $1`, [w.team]), 골: await n(`match_goals g join match_games q on q.id = g.game_id join matches m on m.id = q.match_id where m.team_id = $1`, [w.team]), 이름없는골: await n(`match_goals g join match_games q on q.id = g.game_id join matches m on m.id = q.match_id where m.team_id = $1 and g.scorer_member_id is null`, [w.team]), 정산: await n(`settlements where team_id = $1`, [w.team]) });
const kick = (w, who = w.admin) => as(who, `delete from team_members where id = '${w.M.대상}' returning id`);
const quit = async (w) => { const plan = (await as(w.who, `select account_deletion_plan() as p`))[0].p; return as(w.who, `select delete_my_account('${JSON.stringify(plan)}'::jsonb)`); };
const none = Object.fromEntries(Object.keys(TABLES).map((k) => [k, 0]));
const history = { 공지: 1, 투표: 1, 골: 1, 이름없는골: 1, 정산: 2 };

// ── 지금 서버: 내보내기와 계정 삭제 모두 납부 행까지 지워진다 ──
{
  const w = await world();
  assert.deepEqual(await left(w.M.대상), { '납부 행(진행 중)': 1, '납부 행(지난 정산)': 1, '참석 투표': 1, '팀 나누기': 1, '투표 응답': 1, '체크인': 1, 'MVP 표(준 것·받은 것)': 2 });
  assert.equal(len(await kick(w, w.who)), 0, '팀원이 스스로 나갈 수 있음 — 앱에 길이 없으니 안내와 표를 고칠 것');
  assert.equal(len(await kick(w)), 1, '지금은 미납이 있어도 서버가 내보내기를 막지 않는다');
  assert.deepEqual([await left(w.M.대상), await kept(w)], [none, history]);
  assert.deepEqual([await total(w.ids[0]), await total(w.ids[1])], [{ people: 2, sum: 20000 }, { people: 2, sum: 20000 }], '총액 3만 원 정산에 2만 원만 남는다');
  const v = await world();
  assert.equal(len(await quit(v)), 1);
  assert.deepEqual([await left(v.M.대상), await kept(v), await total(v.ids[1])], [none, history, { people: 2, sum: 20000 }]);
}

// ── 03 적용 (두 번 실행해도 같다) ──
await db.exec(draft('03-member-removal.sql'));
await db.exec(draft('03-member-removal.sql'));
const removed = await world();
{
  const w = removed;
  assert.equal(len(await kick(w)), 1);
  assert.deepEqual([await left(w.M.대상), await kept(w)], [none, history]);
  // 금액·납부 상태·합계는 그대로, 사람은 이름만
  assert.deepEqual([await total(w.ids[0]), await total(w.ids[1])], [{ people: 3, sum: 30000 }, { people: 3, sum: 30000 }]);
  assert.deepEqual((await shares(w.ids[0])).at(-1), { guest_name: w.who, amount: 10000, paid: false, former: true });
  assert.equal((await shares(w.ids[1])).at(-1).paid, true);
  // 팀장은 남은 미납을 마저 정리할 수 있고, 나간 사람과 다른 팀원에게는 보이지 않는다
  assert.equal(len(await as(w.admin, `update settlement_shares set confirmed_at = now() where settlement_id = '${w.ids[0]}' and guest_name = '${w.who}' returning id`)), 1);
  for (const who of [w.who, `팀원${w.who.slice(2)}`]) assert.equal(len(await as(who, `select id from settlement_shares where guest_name = '${w.who}'`)), who === w.who ? 0 : 2, `${who}: 01 적용 전에는 팀원 전체에게 보인다`);
  // 같은 사람이 다시 들어와도 옛 행과 섞이지 않는다
  await db.query(`insert into team_members (team_id, user_id) values ($1, $2)`, [w.team, U[w.who]]);
  assert.equal((await total(w.ids[0])).people, 3);
}
// 계정 번호와 이름 스냅샷은 내보내기만 적는다. 팀장도 본인도 직접 넣거나 바꾸거나 비울 수 없다
const denied = async (who, q, why) => assert.equal(typeof (await as(who, q)), 'string', `${why}: ${q}`);
const attack = async (w, victim) => {
  const S = w.ids[0], X = `settlement_shares where settlement_id = '${S}'`, own = `team_member_id = '${w.M.팀원}'`, member = `팀원${w.who.slice(2)}`;
  const left = `guest_name = '${w.who}'`;
  await denied(w.admin, `insert into settlement_shares (settlement_id, guest_name, amount, former_user_id) values ('${S}', '손님', 1, '${U[victim]}') returning id`, '남의 계정 번호를 적어 넣음');
  await denied(w.admin, `insert into settlement_shares (settlement_id, team_member_id, guest_name, amount) values ('${S}', '${w.M.팀원}', '가짜 이름', 1) returning id`, '멤버 행에 다른 이름을 적어 넣음');
  await denied(w.admin, `insert into settlement_shares select * from ${X} and ${own} on conflict (id) do update set former_user_id = '${U[victim]}' returning id`, '겹치면 고치기로 우회');
  for (const who of [w.admin, member]) for (const set of [`former_user_id = '${U[victim]}'`, `guest_name = '가짜'`, `team_member_id = null`, `team_member_id = null, guest_name = '가짜', former_user_id = '${U[victim]}'`])
    await denied(who, `update settlement_shares set ${set} where settlement_id = '${S}' and ${own} returning id`, `${who} 가 고침`);
  for (const set of [`former_user_id = null`, `former_user_id = '${U[victim]}'`, `guest_name = '다른 이름'`, `guest_name = null`, `team_member_id = '${w.M.팀원}'`])
    await denied(w.admin, `update settlement_shares set ${set} where settlement_id = '${S}' and ${left} returning id`, '내보낸 사람의 행을 고침');
  // 멤버 행의 주인을 바꿔치기해도 같은 일이 된다
  for (const set of [`user_id = '${U[victim]}'`, `team_id = gen_random_uuid()`]) await denied(w.admin, `update team_members set ${set} where id = '${w.M.팀원}' returning id`, '멤버 행의 주인을 바꿈');
};
{
  const w = await world();
  await addUser('남');
  await kick(w);
  await attack(w, '남');
  // 남이 계정을 지워도 이 팀의 기록은 한 줄도 줄지 않는다
  await db.query(`delete from auth.users where id = $1`, [U.남]);
  assert.deepEqual([await total(w.ids[0]), await total(w.ids[1])], [{ people: 3, sum: 30000 }, { people: 3, sum: 30000 }]);
  // 앱이 쓰는 길은 그대로: 손님 넣기, 입금 확인·되돌리기, 내 송금 표시, 역할·포지션
  const member = `팀원${w.who.slice(2)}`;
  for (const [who, q] of [
    [w.admin, `insert into settlement_shares (settlement_id, guest_name, amount) values ('${w.ids[0]}', '손님', 1) returning id`],
    [w.admin, `update settlement_shares set confirmed_at = now() where settlement_id = '${w.ids[0]}' and guest_name = '${w.who}' returning id`],
    [w.admin, `update settlement_shares set confirmed_at = null where settlement_id = '${w.ids[0]}' and guest_name = '${w.who}' returning id`],
    [member, `update settlement_shares set marked_paid_at = now() where settlement_id = '${w.ids[0]}' and team_member_id = '${w.M.팀원}' returning id`],
    [w.admin, `update team_members set role = 'admin', skill_tag = '상' where id = '${w.M.팀원}' returning id`],
  ]) assert.equal(len(await as(who, q)), 1, q);
  await db.query(`delete from teams where id = $1`, [w.team]);
}
// 계정 삭제는 개인정보 안내대로: 지금 몸담은 팀의 몫도, 예전에 내보내진 팀에 이름으로 남은 몫도 지운다. 팀 기록은 남는다
{
  const v = await world();
  assert.equal(len(await quit(v)), 1);
  assert.deepEqual([await left(v.M.대상), await kept(v), await total(v.ids[0])], [none, history, { people: 2, sum: 20000 }]);
  assert.equal(len(await quit(removed)), 1);
  assert.equal(await n(`settlement_shares where guest_name = $1 or former_user_id = $2`, [removed.who, U[removed.who]]), 0, '계정을 지웠는데 이름이 남음');
}
// 마지막 팀장 보호와 팀 삭제는 그대로
{
  const w = await world();
  await db.query(`update team_members set role = 'member' where id = $1`, [w.M.부팀장]);
  assert.match(String(await as(w.admin, `delete from team_members where id = '${w.M.팀장}' returning id`)), /LAST_ADMIN/);
  assert.equal(await n(`settlement_shares where former_user_id = $1`, [U[w.admin]]), 0, '막힌 내보내기가 정산을 바꿈');
  await db.query(`delete from teams where id = $1`, [w.team]);
  assert.equal(await n(`settlements where team_id = $1`, [w.team]), 0);
  assert.equal(await n(`settlement_shares where former_user_id is not null`), 0);
}
// 01 과 함께: 나간 사람 이름은 팀장에게만 보인다 (적용 순서 무관)
await db.exec(draft('01-settlement-privacy.sql'));
{
  const w = await world();
  await kick(w);
  assert.equal(len(await as(w.admin, `select id from settlement_shares where guest_name = '${w.who}'`)), 2);
  assert.equal(len(await as(`팀원${w.who.slice(2)}`, `select id from settlement_shares where guest_name = '${w.who}'`)), 0);
}
// 되돌리기: 예전 동작으로 돌아가되, 이미 남긴 행은 계정 삭제 때 계속 지워진다. 다시 적용할 수 있다
{
  const w = await world();
  await kick(w);
  await db.exec(draft('03-member-removal-rollback.sql'));
  await db.exec(draft('03-member-removal-rollback.sql'));
  assert.equal((await total(w.ids[0])).people, 3);
  // 되돌린 뒤에도 former_user_id 칸은 남으므로 그 칸을 지키는 장치도 남는다
  await denied(w.admin, `update settlement_shares set former_user_id = null where settlement_id = '${w.ids[0]}' and guest_name = '${w.who}' returning id`, '되돌린 뒤 비움');
  await denied(w.admin, `insert into settlement_shares (settlement_id, guest_name, amount, former_user_id) values ('${w.ids[0]}', '손님', 1, '${U[w.admin]}') returning id`, '되돌린 뒤 넣음');
  await db.query(`delete from auth.users where id = $1`, [U[w.who]]);
  assert.equal((await total(w.ids[0])).people, 2);
  const v = await world();
  await kick(v);
  assert.equal((await total(v.ids[0])).people, 2);
  await db.exec(draft('03-member-removal.sql'));
  const again = await world();
  await addUser('남2');
  await kick(again);
  await attack(again, '남2');
}
console.log('check-member-removal OK — 지금 지워지는 것, 03 적용 뒤 정산 보존, 계정 삭제·팀 삭제·재가입·되돌리기');
