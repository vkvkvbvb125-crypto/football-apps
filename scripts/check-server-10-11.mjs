// 승인 요청안 10(실시간 표)·11(푸시 토큰 주인) 점검: node scripts/check-server-10-11.mjs   (로컬 pglite. 운영 DB 미접속)
import assert from 'node:assert/strict';
import { draft, len, openDb } from './approval-db.mjs';

const { db, one, users: U, addUser, as } = await openDb();
for (const u of ['앞사람', '뒷사람', '남']) await addUser(u);

// ── 10: 두 번 실행해도 같고, 되돌리면 그 네 표만 빠진다 ──
const live = async () => (await db.query(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1`)).rows.map((r) => r.tablename);
const before = await live();
const added = ['announcements', 'notifications', 'poll_responses', 'polls'];
assert.ok(!added.some((t) => before.includes(t)));
for (let i = 0; i < 2; i++) await db.exec(draft('10-realtime-more-tables.sql'));
assert.deepEqual(await live(), [...before, ...added].sort());
assert.ok(!(await live()).includes('team_members'), '실력 칸을 막기(04) 전에 멤버 표가 실시간으로 나감');
for (let i = 0; i < 2; i++) await db.exec(draft('10-realtime-more-tables-rollback.sql'));
assert.deepEqual(await live(), before);

// ── 11: 같은 폰에서 다른 사람이 로그인 ──
const save = (who, token) => as(who, `update profiles set push_token = ${token ? `'${token}'` : 'null'} where id = '${U[who]}' returning id`);
const token = async (who) => (await one(`select push_token from profiles where id = $1`, [U[who]])).push_token;
await save('앞사람', '폰1');
await save('뒷사람', '폰1');
assert.equal(await token('앞사람'), '폰1', '적용 전: 앞사람에게도 남는다');
for (let i = 0; i < 2; i++) await db.exec(draft('11-push-token-owner.sql'));
await save('남', '폰2');
await save('앞사람', '폰1');
assert.equal(len(await save('뒷사람', '폰1')), 1);
assert.deepEqual([await token('앞사람'), await token('뒷사람'), await token('남')], [null, '폰1', '폰2']);
await save('뒷사람', null); // 로그아웃은 남의 토큰을 건드리지 않는다
assert.deepEqual([await token('뒷사람'), await token('남')], [null, '폰2']);
assert.match(String(await as('남', `select release_push_token()`)), /permission denied/);
for (let i = 0; i < 2; i++) await db.exec(draft('11-push-token-owner-rollback.sql'));
await save('앞사람', '폰2');
assert.equal(await token('남'), '폰2');
console.log('check-server-10-11 OK');
