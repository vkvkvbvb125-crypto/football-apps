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
const tick = () => new Promise((ok) => setTimeout(ok, 5)); // pglite 시계는 1ms 단위라 글과 차단·나가기의 앞뒤가 같은 시각이 된다
const say = async (who, id, body) => { await tick(); const r = await val(who, `send_open_match_message('${id}', '${body}')`); await tick(); return r; };
const no = (r, re, why) => assert.match(String(r), re, why);

// 등록: 팀장만, 앞으로의 경기만
for (const who of ['팀원', '남팀장', '로그인안함']) no(await publish(who), /팀장만|permission denied/, who);
no(await publish('팀장', { start: `now() - interval '1 hour'` }), /90일/);
no(await publish('팀장', { seats: 10 }), /violates check/);
const g = await publish('팀장');

// 표는 아무도 직접 못 읽고, 목록에는 팀 번호·계정 번호가 없다
for (const t of ['open_matches', 'open_match_people', 'open_match_likes', 'open_match_messages', 'open_match_reports', 'open_match_applies', 'user_blocks', 'banned_words']) for (const who of ['팀장', '가람', '로그인안함']) no(await as(who, `select * from ${t}`), /permission denied/, `${who} ${t}`);
no(await as('가람', `select om_promote('${g}')`), /permission denied/);
no(await as('로그인안함', `select * from open_match_list()`), /permission denied/);
const card = await seen('가람', g);
assert.deepEqual(Object.keys(card).filter((k) => /team|user|created/.test(k)), ['host_team']);
assert.deepEqual([card.host_name, card.seats_taken, card.capacity, card.mine], ['킥데이', 8, 10, 'none']);
assert.deepEqual([card.host_team, (await seen('팀원', g)).host_team, (await seen('팀장', g)).host_team, (await seen('팀장', g)).mine], [null, null, team, 'host'], '팀 번호는 그 팀의 팀장에게만');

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

// ── 묶음 9 검수: 차단·횟수·신고 (따로 만든 팀과 사람으로) ──
for (const u of ['주최', '하나', '두리', '세찬', '네온', '지기']) await addUser(u);
const host = (await as('주최', `select (create_team('검수', 'futsal')).id`))[0].id;
const personId = async (id, name) => (await one(`select id from open_match_people where match_id = $1 and user_id = $2`, [id, U[name]]))?.id;
const blocks = async (who, id, name) => val(who, `block_open_match_person('${id}', '${await personId(id, name)}')`);
const like = (who, id, on = true) => val(who, `like_open_match('${id}', ${on})`);
const tell = (who, kind, match, id, reason = '욕설·괴롭힘') => val(who, `report_open_match('${kind}', '${match}', '${id}', '${reason}')`);
const HIDDEN = '신고할 내용을 찾을 수 없어요.';
const NOBODY = '00000000-0000-0000-0000-000000000000';
const h1 = await publish('주최', { team: host, seats: 6 });
const h2 = await publish('주최', { team: host, title: '관심 경기' });
const h3 = await publish('주최', { team: host, title: '승인 경기', approval: true });
const h4 = await publish('주최', { team: host, title: '안 본 경기' });

// 차단 전: 하나와 두리는 h1 에 확정, h2 에 관심. h3 은 확정 전
for (const who of ['하나', '두리']) { assert.equal(await join(who, h1), 'joined'); await like(who, h2); assert.equal(await join(who, h3), 'requested'); }
await say('주최', h1, '준비물을 챙겨 주세요');
await say('하나', h1, '네');
const hostWords = (await chat('하나', h1))[0].id;
// 하나는 주최를 차단하고, 주최는 두리를 차단한다 (두 방향 모두 같은 결과)
await blocks('하나', h1, '주최');
await blocks('주최', h1, '두리');
for (const who of ['하나', '두리']) {
  assert.equal(await seen(who, h2), undefined, `${who}: 관심에 넣은 뒤 차단했는데 목록에 남음`);
  assert.equal(await seen(who, h3), undefined, `${who}: 확정 전 신청이 차단 뒤에도 남음`);
  await like(who, h4);
  assert.equal(await seen(who, h4), undefined, `${who}: 차단한 사이인데 관심을 눌러 목록에 나옴`);
  assert.deepEqual([len(await people(who, h2)), await join(who, h3)], [0, 'closed'], `${who}: 안 보이는 경기의 참가자나 신청이 열림`);
  // 확정된 경기는 그대로: 목록, 상세(참가자), 채팅, 취소
  assert.deepEqual([(await seen(who, h1)).mine, len(await people(who, h1))], ['joined', 2], `${who}: 확정된 경기가 사라짐`);
}
assert.deepEqual([(await people('주최', h3)).length, (await chat('하나', h1)).map((m) => m.name), (await chat('두리', h1)).map((m) => m.name)], [0, ['하나'], ['검수', '하나']]);

// 신고는 볼 수 있는 것만. 안 보이는 것, 없는 것, 종류가 다른 것은 모두 같은 답
const own = await personId(h1, '하나');
for (const [who, kind, match, id, why] of [
  ['하나', 'match', h4, h4, '차단한 사람의 안 본 경기'], ['두리', 'match', h4, h4, '나를 차단한 사람의 안 본 경기'], ['네온', 'match', NOBODY, NOBODY, '없는 경기'],
  ['네온', 'message', h1, hostWords, '채팅 밖의 사람'], ['네온', 'nothing', h1, h1, '없는 종류'], ['네온', 'match', h1, h2, '번호가 어긋남'],
]) assert.equal(await tell(who, kind, match, id), HIDDEN, why);
assert.equal(await join('네온', h3), 'requested');
const asking = await personId(h3, '네온');
assert.equal(await join('세찬', h3), 'requested');
const quiet = await personId(h3, '세찬');
assert.equal(await tell('세찬', 'person', h3, asking), HIDDEN, '확정 전 사람이 다른 신청자를 신고함');
await val('주최', `decide_open_match('${h3}', '${asking}', true)`);
assert.equal(await tell('네온', 'person', h3, quiet), HIDDEN, '참가자에게 안 보이는 신청자가 신고됨');
assert.equal(await tell('주최', 'person', h3, quiet), '', '팀장은 보이는 신청자를 신고할 수 있어야 함');
// 지나거나 취소되어 목록에서 빠진 경기는, 흔적(신청·관심)이 없는 사람에게는 없는 경기와 같다
await status('주최', h2, 'cancelled');
assert.deepEqual([await tell('지기', 'match', h2, h2), len(await people('지기', h2))], [HIDDEN, 0], '목록에 없는 경기가 열리거나 신고됨');

// 정당하게 본 뒤 차단하거나 나간 사람은 그때까지 본 것을 신고할 수 있다. 그 뒤의 것은 안 된다
assert.equal(await tell('하나', 'message', h1, hostWords), '', '차단하기 전에 본 메시지');
assert.equal(await tell('하나', 'match', h2, h2), '', '관심에 넣었던 경기');
await say('주최', h1, '차단 뒤에 쓴 글');
const after = (await chat('두리', h1)).at(-1).id;
assert.equal(await tell('하나', 'message', h1, after), HIDDEN, '차단해서 보지 못한 메시지');
assert.equal(await leave('하나', h1), '', '차단한 뒤에도 확정된 경기는 취소할 수 있어야 함');
assert.deepEqual([await seen('하나', h1), await join('하나', h1), len(await chat('하나', h1))], [undefined, 'closed', 0], '취소하면 다른 경기와 같이 안 보인다');
const mate = await personId(h1, '두리');
assert.deepEqual([await tell('하나', 'person', h1, mate), await tell('하나', 'match', h1, h1), await tell('두리', 'person', h1, own)], ['', '', ''], '나간 사람이 함께 뛴 사람을, 남은 사람이 나간 사람을 신고');
await say('두리', h1, '나간 뒤에 쓴 글');
assert.equal(await tell('하나', 'message', h1, (await chat('두리', h1)).at(-1).id), HIDDEN, '나간 뒤에 쓴 글');

// 하루 20번: 취소하고 다시 신청해도 쌓인다. 받지 않은 신청은 세지 않는다
const n1 = await publish('주최', { team: host, title: '횟수', seats: 5 });
for (let i = 0; i < 20; i++) { assert.equal(await join('지기', n1), 'joined', `${i + 1}번째`); if (!i) assert.equal(await join('지기', n1), 'already'); await leave('지기', n1); }
no(await join('지기', n1), /스무 번/, '취소를 되풀이해 하루 횟수를 넘김');
await db.query(`delete from open_match_people where user_id = $1`, [U.지기]);
no(await join('지기', n1), /스무 번/, '신청 줄이 지워지면 횟수가 되돌아감');
for (const q of ['select * from', 'delete from', `insert into`, 'update']) no(await as('지기', q === 'update' ? 'update open_match_applies set n = 0' : q.startsWith('insert') ? `insert into open_match_applies values (current_date, '${U.지기}', 0)` : `${q} open_match_applies`), /permission denied/, q);
no(await as('지기', `select om_day(now())`), /permission denied/);
assert.deepEqual(Object.values(await one(`select om_day('2026-12-24T14:59:59Z')::text a, om_day('2026-12-24T15:00:00Z')::text b`)), ['2026-12-24', '2026-12-25'], '한국 시간 자정에 바뀜');
await db.query(`update open_match_applies set day = day - 1 where user_id = $1`, [U.지기]);
await db.query(`insert into open_match_applies select day - 8, user_id, 3 from open_match_applies where user_id = $1`, [U.지기]);
assert.equal(await join('지기', n1), 'joined', '날이 바뀌면 다시 신청할 수 있다');
assert.deepEqual((await db.query(`select n from open_match_applies where user_id = $1 order by day`, [U.지기])).rows.map((x) => x.n), [20, 1], '이레가 지난 횟수는 지운다');
await db.query(`delete from profiles where id = $1`, [U.지기]);
assert.equal((await one(`select count(*)::int n from open_match_applies where user_id = $1`, [U.지기])).n, 0, '탈퇴하면 함께 지운다');
// ── 묶음 9 검수 끝 ──

// 팀장을 넘기면 그 전 팀장은 바로 관리할 수 없다. 팀이 지워지면 경기도 함께
await db.query(`update team_members set role = 'admin' where team_id = $1 and user_id = $2`, [team, U.팀원]);
await db.query(`update team_members set role = 'member' where team_id = $1 and user_id = $2`, [team, U.팀장]);
no(await decide('팀장', '라온'), /팀장만/);
assert.equal(len(await chat('팀장', g2)), 0);
await db.query(`delete from teams where id = $1`, [team]);
assert.equal((await one(`select count(*)::int n from open_match_people where match_id = $1`, [g2])).n, 0);

const back = draft('08-public-matches-rollback.sql');
await db.exec(back);
await db.exec(back);
assert.equal((await one(`select count(*)::int n from pg_proc where proname like 'om\\_%' or proname like '%open_match%'`)).n, 0);
await db.exec(sql);
console.log('공개 경기 점검 통과');
