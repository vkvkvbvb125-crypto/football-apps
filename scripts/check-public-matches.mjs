// 승인 요청안 08 점검: node scripts/check-public-matches.mjs   (로컬 pglite. 운영 DB 미접속)
// 정원·중복·대기 승격·승인 / 이름과 채팅은 확정된 사람만 / 신고·차단·탈퇴 / 표를 직접 못 읽음 / 되돌리기·재실행.
// 두 연결이 진짜로 동시에 부딪히는 것은 pglite(연결 하나)로는 못 본다 — 경기 행 잠금 뒤에 자리를 세는 순서만 확인한다.
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
for (const u of ['팀장', '팀원', '남팀장', '가람', '나래', '다온', '라온', '마루']) await addUser(u);
const team = (await as('팀장', `select (create_team('킥데이', 'futsal')).id`))[0].id;
await as('남팀장', `select (create_team('남', 'futsal')).id`);
await as('팀원', `select * from join_team_by_invite('${(await one(`select invite_code from teams where id = $1`, [team])).invite_code}')`);
const sql = draft('08-public-matches.sql');
await db.exec(sql);
await db.exec(sql);

const publish = async (who, o = {}) => { const v = { title: '저녁 풋살', seats: 8, start: `now() + interval '2 days'`, approval: false, ...o }; const r = await as(who, `select publish_open_match('${o.team ?? team}', '${v.title}', '잠실 A구장', '서울', ${v.start}, 5, ${v.seats}, 10000, 10, '물', ${v.approval}) id`); return r[0]?.id ?? r; };
const val = async (who, q) => { const r = await as(who, `select ${q} v`); return typeof r === 'string' ? r : r[0].v; };
const join = (who, id) => val(who, `join_open_match('${id}', 'GK')`);
const leave = (who, id) => val(who, `leave_open_match('${id}')`);
const seen = async (who, id) => (await as(who, `select * from open_match_list() where id = '${id}'`))[0];
const people = (who, id) => as(who, `select * from open_match_people_list('${id}')`);
const chat = (who, id) => as(who, `select * from open_match_chat('${id}')`);
const say = (who, id, body) => val(who, `send_open_match_message('${id}', '${body}')`);
const no = (r, re, why) => assert.match(String(r), re, why);

// 등록: 팀장만, 앞으로의 경기만
for (const who of ['팀원', '남팀장', '로그인안함']) no(await publish(who), /팀장만|permission denied/, who);
no(await publish('팀장', { start: `now() - interval '1 hour'` }), /90일/);
no(await publish('팀장', { seats: 10 }), /violates check/);
const g = await publish('팀장');

// 표는 아무도 직접 못 읽고, 목록에는 팀 번호·계정 번호가 없다
for (const t of ['open_matches', 'open_match_people', 'open_match_messages', 'open_match_reports', 'user_blocks', 'banned_words']) for (const who of ['팀장', '가람', '로그인안함']) no(await as(who, `select * from ${t}`), /permission denied/, `${who} ${t}`);
no(await as('가람', `select om_promote('${g}')`), /permission denied/);
no(await as('로그인안함', `select * from open_match_list()`), /permission denied/);
const card = await seen('가람', g);
assert.deepEqual(Object.keys(card).filter((k) => /team|user|created/.test(k)), []);
assert.deepEqual([card.host_name, card.seats_taken, card.capacity, card.mine], ['킥데이', 8, 10, 'none']);
assert.equal((await seen('팀장', g)).mine, 'host');

// 자리 둘에 넷: 둘은 확정, 둘은 대기. 두 번 눌러도 한 줄. 우리 팀 팀원은 신청하지 않는다
assert.deepEqual([await join('가람', g), await join('가람', g), await join('나래', g), await join('다온', g), await join('라온', g)], ['joined', 'already', 'joined', 'waiting', 'waiting']);
no(await join('팀원', g), /우리 팀이 연/);
assert.deepEqual([(await seen('다온', g)).wait_position, (await seen('라온', g)).wait_position, (await seen('라온', g)).seats_taken], [1, 2, 10]);

// 이름: 확정된 사람과 주최 팀장만. 기다리는 사람은 주최 팀장만 본다
assert.deepEqual((await people('가람', g)).map((p) => p.name), ['가람', '나래']);
assert.deepEqual((await people('마루', g)).map((p) => p.name), ['가○○', '나○○']);
assert.deepEqual((await people('다온', g)).map((p) => p.name), ['가○○', '나○○']);
assert.deepEqual((await people('팀장', g)).map((p) => p.state), ['joined', 'joined', 'waiting', 'waiting']);

// 채팅: 확정된 사람과 주최 팀장만 읽고 쓴다. 주최 팀장은 팀 이름으로 보인다
await say('가람', g, '반가워요');
await say('팀장', g, '10분 전에 모여요');
for (const who of ['다온', '마루', '팀원', '남팀장']) { assert.equal(len(await chat(who, g)), 0, who); no(await say(who, g, '저도'), /확정된 사람만/, who); }
assert.deepEqual((await chat('나래', g)).map((m) => [m.name, m.mine]), [['가람', false], ['킥데이', false]]);
assert.equal((await seen('팀장', g)).seats_taken, 10, '글을 쓴 팀장이 자리를 차지함');
await db.exec(`insert into banned_words values ('나쁜말')`);
no(await say('가람', g, '나 쁜 말'), /쓸 수 없는 말/);
no(await publish('팀장', { title: '나쁜말 풋살' }), /쓸 수 없는 말/);

// 취소하면 기다린 순서대로 올라가고, 나간 사람은 채팅을 못 읽는다. 다시 신청하면 맨 뒤
await leave('나래', g);
assert.deepEqual([(await seen('다온', g)).mine, (await seen('라온', g)).wait_position, len(await chat('나래', g))], ['joined', 1, 0]);
assert.equal(await join('나래', g), 'waiting');
assert.equal((await seen('나래', g)).wait_position, 2);

// 신고: 볼 수 없는 글은 신고할 수 없다. 세 사람이 신고하면 숨는다
const bad = (await chat('다온', g))[0].id;
const report = (who, kind, id) => val(who, `report_open_match('${kind}', '${g}', '${id}', '욕설·괴롭힘')`);
no(await report('마루', 'message', bad), /찾을 수 없어요/);
await report('마루', 'match', g);
for (const who of ['다온', '다온', '팀장']) await report(who, 'message', bad);
assert.equal(len(await chat('다온', g)), 2, '같은 사람이 두 번 신고해 숨겨짐');
await report('가람', 'message', bad);
assert.equal(len(await chat('다온', g)), 1);
assert.equal((await one(`select snapshot from open_match_reports where kind = 'message' limit 1`)).snapshot, '반가워요');

// 차단: 그 사람 글이 안 보인다. 주최 팀장을 차단하면 그가 연 다른 경기에 신청할 수 없다
await say('다온', g, '저 왔어요');
const block = async (who, name) => val(who, `block_open_match_person('${g}', '${(await db.query(`select p.id from open_match_people p where match_id = $1 and user_id = $2`, [g, U[name]])).rows[0].id}')`);
no(await block('마루', '가람'), /함께 뛰는/);
await block('가람', '다온');
assert.deepEqual([(await chat('가람', g)).map((m) => m.name), (await chat('팀장', g)).map((m) => m.name)], [['킥데이'], ['킥데이', '다온']]);
await block('가람', '팀장');
const g2 = await publish('팀장', { approval: true, seats: 9 });
assert.deepEqual([await seen('가람', g2), await join('가람', g2)], [undefined, 'closed']);

// 승인: 주최 팀장만, 한 번만. 자리가 차면 승인해도 대기
assert.deepEqual([await join('마루', g2), await join('라온', g2), await join('나래', g2)], ['requested', 'requested', 'requested']);
const ask = Object.fromEntries((await people('팀장', g2)).map((p) => [p.name, p.id]));
const decide = (who, name, ok = true) => val(who, `decide_open_match('${g2}', '${ask[name]}', ${ok})`);
for (const who of ['팀원', '남팀장', '마루']) no(await decide(who, '마루'), /팀장만/, who);
assert.deepEqual([await decide('팀장', '마루'), await decide('팀장', '마루', false), await decide('팀장', '라온'), await decide('팀장', '나래', false)], ['done', 'gone', 'waiting', 'done']);
no(await join('나래', g2), /받지 않은/);

// 탈퇴: 줄과 글이 사라지고 난 자리는 대기한 사람에게. 신고 기록의 이름표는 비고 내용은 남는다
await say('마루', g2, '곧 봬요');
await db.query(`delete from profiles where id = $1`, [U.마루]);
assert.deepEqual([(await seen('라온', g2)).mine, len(await chat('라온', g2)), (await seen('라온', g2)).seats_taken], ['joined', 0, 10]);
assert.equal((await one(`select count(*)::int n from open_match_reports where reporter is null`)).n, 1);

// 마감·취소·지난 경기
const status = (who, id, s) => val(who, `set_open_match_status('${id}', '${s}')`);
const g3 = await publish('팀장');
no(await status('팀원', g3, 'closed'), /팀장만/);
await status('팀장', g3, 'closed');
assert.equal(await join('나래', g3), 'closed');
await status('팀장', g3, 'open');
assert.equal(await join('나래', g3), 'joined');
await val('라온', `like_open_match('${g3}', true)`);
await status('팀장', g3, 'cancelled');
no(await status('팀장', g3, 'open'), /취소했거나/);
assert.deepEqual([await join('라온', g3), (await seen('나래', g3)).status, (await seen('라온', g3)).status, await seen('다온', g3)], ['cancelled', 'cancelled', 'cancelled', undefined]);
await db.query(`update open_matches set start_at = now() - interval '5 hours' where id = $1`, [g]);
no(await leave('다온', g), /이미 시작/);
no(await say('다온', g, '수고했어요'), /끝난 경기/);
assert.deepEqual([await join('남팀장', g), await seen('남팀장', g), (await seen('다온', g)).mine], ['closed', undefined, 'joined']);

// 팀장을 넘기면 그 전 팀장은 바로 관리할 수 없다. 팀이 지워지면 경기도 함께
await db.query(`update team_members set role = 'admin' where team_id = $1 and user_id = $2`, [team, U.팀원]);
await db.query(`update team_members set role = 'member' where team_id = $1 and user_id = $2`, [team, U.팀장]);
no(await decide('팀장', '라온'), /팀장만/);
assert.equal(len(await chat('팀장', g2)), 0);
await db.query(`delete from teams where id = $1`, [team]);
assert.equal((await one(`select count(*)::int n from open_match_people`)).n, 0);

const back = draft('08-public-matches-rollback.sql');
await db.exec(back);
await db.exec(back);
assert.equal((await one(`select count(*)::int n from pg_proc where proname like 'om\\_%' or proname like '%open_match%'`)).n, 0);
await db.exec(sql);
console.log('공개 경기 점검 통과');
