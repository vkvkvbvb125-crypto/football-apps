// 대기자 승격 기록 동시성 재현 (로컬 임시 Postgres, 운영 DB 미접속). checks.mjs 대상 아님 (check- 접두사 없음)
// 실행: npm i --no-save embedded-postgres pg && node scripts/race-promotion.mjs [저장소 경로] [--no-lock]
//   정원 2, a·b 확정 / c·d 대기. 연결 두 개에서 a·b 가 동시에 참석 취소 → c·d 둘 다 승격 기록돼야 한다.
//   이어서 두 연결이 동시에 claim_waitlist_promotions → 승격 2건이 합쳐서 한 번씩만 나가야 한다.
//   --no-lock: 20261220000500 의 advisory lock 줄을 빼고 적용 → 둘 다 c 를 승격자로 봐서 d 가 빠지는 원래 문제 재현.
import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const args = process.argv.slice(2);
const REPO = args.find((a) => !a.startsWith('--')) ?? process.cwd();
const noLock = args.includes('--no-lock');
const dir = `${REPO}/supabase/migrations`;

const pg = new EmbeddedPostgres({
  databaseDir: fs.mkdtempSync(path.join(os.tmpdir(), 'race-pg-')),
  user: 'postgres', password: 'postgres', port: 54000 + Math.floor(Math.random() * 1000), persistent: false, onLog: () => {},
});
await pg.initialise();
await pg.start();
try {
  await pg.createDatabase('race');
  const client = () => { const c = pg.getPgClient(); c.database = 'race'; return c; };
  const setup = client();
  await setup.connect();
  await setup.query(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
    create publication supabase_realtime;
  `);
  await setup.query(fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    let sql = fs.readFileSync(`${dir}/${f}`, 'utf8');
    if (noLock && f.includes('waitlist_promotions')) sql = sql.replace(/^\s*perform pg_advisory_xact_lock.*$/m, '');
    await setup.query(sql);
  }
  const q = async (sql, p) => (await setup.query(sql, p)).rows;
  const users = {}, members = {};
  for (const n of ['a', 'b', 'c', 'd']) users[n] = (await q(`insert into auth.users default values returning id`))[0].id;
  const [{ id: team }] = await q(`insert into teams (name, created_by) values ('T', $1) returning id`, [users.a]);
  for (const n of Object.keys(users)) members[n] = (await q(`insert into team_members (team_id, user_id) values ($1, $2) returning id`, [team, users[n]]))[0].id;
  const [{ id: match }] = await q(`insert into matches (team_id, match_date, capacity, created_by) values ($1, now(), 2, $2) returning id`, [team, members.a]);
  for (const n of ['a', 'b', 'c', 'd']) {
    await q(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match, members[n]]);
    await new Promise((r) => setTimeout(r, 5));
  }

  const c1 = client(), c2 = client();
  await c1.connect(); await c2.connect();
  const cancel = (c, n) => c.query(`update attendance_votes set status = 'absent' where match_id = $1 and team_member_id = $2`, [match, members[n]]);
  await c1.query('begin'); await c2.query('begin');
  await cancel(c1, 'a');
  let c2done = false;
  const p2 = cancel(c2, 'b').then(() => { c2done = true; });
  await new Promise((r) => setTimeout(r, 500));
  const c2Waited = !c2done; // 잠금이 있으면 c1 커밋 전까지 기다린다
  await c1.query('commit');
  await p2;
  await c2.query('commit');

  // 같은 경기 알림을 두 번 동시에 요청해도 같은 승격은 한쪽만 받는다
  const claim = (c) => c.query(`select user_id from claim_waitlist_promotions($1)`, [match]).then((r) => r.rows.length);
  await c1.query('begin'); await c2.query('begin');
  const got1 = await claim(c1);
  const pClaim2 = claim(c2);
  await new Promise((r) => setTimeout(r, 300));
  await c1.query('commit');
  const got2 = await pClaim2;
  await c2.query('commit');
  console.log(`동시 claim: 첫째 ${got1}명, 둘째 ${got2}명`);
  if (!noLock) assert.equal(got1 + got2, 2);
  await c1.end(); await c2.end();

  const name = Object.fromEntries(Object.entries(members).map(([k, v]) => [v, k]));
  const recorded = (await q(`select team_member_id from waitlist_promotions where match_id = $1`, [match])).map((r) => name[r.team_member_id]).sort();
  console.log(`${noLock ? '[잠금 없음] ' : ''}둘째 취소가 첫째 커밋을 기다림: ${c2Waited}, 승격 기록: ${JSON.stringify(recorded)}`);
  await setup.end();
  if (noLock) assert.notDeepEqual(recorded, ['c', 'd'], '잠금을 빼도 문제가 재현되지 않음');
  else assert.deepEqual(recorded, ['c', 'd']);
  console.log(noLock ? 'race-promotion: 잠금 없을 때 승격 누락 재현됨' : 'race-promotion OK');
} finally {
  await pg.stop();
}
