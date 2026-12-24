// 승인 요청안 05 점검: node scripts/check-recruitment.mjs   (로컬 pglite. 운영 DB 미접속)
// 신청자 정보는 그 팀의 팀장과 본인만 / 승인은 한 번만, 멤버도 한 줄만 / 모집 글은 팀장만 고침 / 되돌리기·재실행.
// 두 연결이 진짜로 동시에 부딪히는 것은 pglite(연결 하나)로는 못 본다 — 행 잠금 뒤 상태를 다시 보는 순서로만 확인한다.
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
for (const u of ['팀장', '부팀장', '팀원', '신청자', '다른신청자', '남팀장']) await addUser(u);
const team = (await as('팀장', `select (create_team('FC', 'futsal')).id`))[0].id;
await as('남팀장', `select (create_team('남', 'futsal')).id`);
const code = (await one(`select invite_code from teams where id = $1`, [team])).invite_code;
for (const u of ['부팀장', '팀원']) await as(u, `select * from join_team_by_invite('${code}')`);
await db.query(`update team_members set role = 'admin' where user_id = $1`, [U.부팀장]);

const sql = draft('05-recruitment.sql');
await db.exec(sql);
await db.exec(sql);

const denied = (r, why) => assert.match(String(r), /permission denied|row-level security|팀장만/, why);
const write = (who, t = '함께 뛰어요') => as(who, `insert into team_recruitments (team_id, region, title) values ('${team}', '서울 송파구', '${t}') on conflict (team_id) do update set title = excluded.title returning team_id`);
const apply = (who) => as(who, `select apply_to_team('${team}', 'GK', '주말 저녁') as id`);
const decide = (who, id, ok = true) => as(who, `select decide_application('${id}', ${ok}) as ok`);
const members = async (u) => (await db.query(`select role from team_members where team_id = $1 and user_id = $2`, [team, U[u]])).rows;

// 모집 글
assert.match(String(await apply('신청자')), /모집하지 않는/);
for (const who of ['팀원', '신청자', '남팀장', '로그인안함']) denied(await write(who), `${who} 모집 글`);
assert.equal(len(await write('팀장')), 1);
assert.equal(len(await write('부팀장', '고침')), 1);
assert.equal(len(await as('신청자', `select * from team_recruitments`)), 1);
denied(await as('로그인안함', `select * from team_recruitments`));
assert.equal(len(await as('남팀장', `delete from team_recruitments returning team_id`)), 0);

// 신청: 두 번 보내도 하나, 이미 팀원이면 안 됨, 직접 쓰기 막힘
const id = (await apply('신청자'))[0].id;
assert.equal((await apply('신청자'))[0].id, id);
assert.match(String(await apply('팀원')), /이미 들어가/);
denied(await apply('로그인안함'));
for (const who of ['신청자', '팀장']) for (const q of [`insert into team_applications (team_id, user_id) values ('${team}', '${U.다른신청자}')`, `update team_applications set status = 'accepted'`, `delete from team_applications`]) denied(await as(who, q), `${who}: ${q}`);

// 신청자 정보: 본인과 그 팀의 팀장만
const sees = async (who) => [len(await as(who, `select * from team_applications`)), len(await as(who, `select * from pending_applications('${team}')`))];
for (const [who, want] of Object.entries({ 팀장: [1, 1], 부팀장: [1, 1], 신청자: [1, 0], 팀원: [0, 0], 다른신청자: [0, 0], 남팀장: [0, 0], 로그인안함: [0, 0] })) assert.deepEqual(await sees(who), want, who);
assert.deepEqual((await as('팀장', `select name, "position", note from pending_applications('${team}')`))[0], { name: '신청자', position: 'GK', note: '주말 저녁' });

// 승인: 팀장만, 한 번만. 뒤에 누른 거절은 아무것도 바꾸지 않는다
for (const who of ['팀원', '신청자', '남팀장', '로그인안함']) denied(await decide(who, id), `${who} 승인`);
assert.equal(String(await decide('남팀장', id)), String(await decide('남팀장', '00000000-0000-0000-0000-000000000000')), '없는 신청과 다른 답이면 번호를 떠볼 수 있다');
assert.equal((await decide('팀장', id))[0].ok, true);
assert.equal((await decide('부팀장', id, false))[0].ok, false);
assert.equal((await decide('팀장', id))[0].ok, false);
assert.deepEqual([await members('신청자'), (await one(`select status, decided_by from team_applications where id = $1`, [id]))], [[{ role: 'member' }], { status: 'accepted', decided_by: U.팀장 }]);

// 신청한 뒤 초대 코드로 먼저 들어와 팀장까지 된 사람을 승인해도 한 줄, 역할 그대로
const other = (await apply('다른신청자'))[0].id;
await as('다른신청자', `select * from join_team_by_invite('${code}')`);
await db.query(`update team_members set role = 'admin' where user_id = $1`, [U.다른신청자]);
assert.equal((await decide('팀장', other))[0].ok, true);
assert.deepEqual(await members('다른신청자'), [{ role: 'admin' }]);

// 취소한 신청은 승인되지 않고, 남의 신청은 취소할 수 없다. 거절 뒤에는 다시 신청할 수 있다
await addUser('셋째');
const third = (await apply('셋째'))[0].id;
const cancel = async (who, x) => (await as(who, `select cancel_application('${x}') as ok`))[0].ok;
assert.deepEqual([await cancel('신청자', third), await cancel('셋째', third), await cancel('셋째', third)], [false, true, false]);
assert.equal((await decide('팀장', third))[0].ok, false);
const again = (await apply('셋째'))[0].id;
assert.equal((await decide('팀장', again, false))[0].ok, true);
assert.equal(len(await members('셋째')), 0);
for (let i = 0; i < 8; i++) await cancel('셋째', (await apply('셋째'))[0].id);
assert.match(String(await apply('셋째')), /하루에 열 번/);

// 마감하면 글이 안 보이고 신청도 안 된다. 팀장이 팀원이 되면 바로 못 본다
await as('팀장', `update team_recruitments set is_open = false`);
await addUser('넷째');
assert.equal(len(await as('넷째', `select * from team_recruitments`)), 0);
assert.match(String(await apply('넷째')), /모집하지 않는/);
await db.query(`update team_members set role = 'member' where user_id = $1`, [U.부팀장]);
assert.deepEqual(await sees('부팀장'), [0, 0]);

const before = (await one(`select count(*)::int n from team_members`)).n;
const back = draft('05-recruitment-rollback.sql');
await db.exec(back);
await db.exec(back);
assert.equal((await one(`select count(*)::int n from team_members`)).n, before, '되돌리기가 멤버를 지움');
assert.equal((await one(`select to_regclass('team_applications') t`)).t, null);
await db.exec(sql); // 되돌린 뒤 다시 적용
console.log('모집·가입 신청 점검 통과');
