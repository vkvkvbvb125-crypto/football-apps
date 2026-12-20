// 총무 동시 탈퇴·계정 삭제 재현 (로컬 임시 Postgres, 운영 DB 미접속). checks.mjs 대상 아님 (check- 접두사 없음)
// 실행: npm i --no-save embedded-postgres pg && node scripts/race-last-admin.mjs [저장소 경로] [--no-lock]
//   총무 A·B + 멤버 M 인 팀에서 연결 두 개가 동시에
//     1) A·B 계정 삭제(delete_my_account)  2) A·B 멤버 행 삭제(내보내기/탈퇴)  3) 한쪽 계정 삭제 + 다른 쪽 내보내기
//   → 각 경우 하나만 성공하고 둘째는 LAST_ADMIN, 팀에 총무 1명이 남아야 한다.
//   --no-lock: 20261220000600 의 FOR UPDATE 잠금을 빼고 적용 → 둘 다 통과해 총무 0명 팀이 생기는 원래 문제 재현.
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
  const client = async () => { const c = pg.getPgClient(); c.database = 'race'; await c.connect(); return c; };
  const setup = await client();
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
    if (noLock && f.includes('last_admin_guard')) sql = sql.replace(/ for update;/, ';').replace(/^\s*order by id\s*\n\s*for update;/m, ';');
    await setup.query(sql);
  }
  const one = async (sql, p) => (await setup.query(sql, p)).rows[0];

  const ops = {
    account: (c, m) => c.query(`set test.uid = '${m.user}'`).then(() => c.query(`select delete_my_account()`)),
    remove: (c, m) => c.query(`delete from team_members where id = $1`, [m.id]),
  };
  let broken = 0;
  for (const [label, op1, op2] of [['계정 삭제 ×2', 'account', 'account'], ['내보내기 ×2', 'remove', 'remove'], ['계정 삭제 + 내보내기', 'account', 'remove']]) {
    const mk = async (role) => {
      const user = (await one(`insert into auth.users default values returning id`)).id;
      return { user, role };
    };
    const [A, B, M] = [await mk('admin'), await mk('admin'), await mk('member')];
    const team = (await one(`insert into teams (name, created_by) values ($1, $2) returning id`, [label, A.user])).id;
    for (const m of [A, B, M]) m.id = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) returning id`, [team, m.user, m.role])).id;

    const c1 = await client(), c2 = await client();
    await c1.query('begin'); await c2.query('begin');
    const r1 = await ops[op1](c1, A).then(() => 'ok', (e) => e.message);
    const p2 = ops[op2](c2, B).then(() => 'ok', (e) => e.message);
    await new Promise((r) => setTimeout(r, 500));
    await c1.query('commit');
    const r2 = await p2;
    await c2.query(r2 === 'ok' ? 'commit' : 'rollback');
    await c1.end(); await c2.end();
    const admins = Number((await one(`select count(*) n from team_members where team_id = $1 and role = 'admin'`, [team])).n);
    console.log(`${noLock ? '[잠금 없음] ' : ''}${label}: 첫째 ${r1}, 둘째 ${r2}, 남은 총무 ${admins}명`);
    if (admins === 0) broken++;
    if (!noLock) {
      assert.equal(r1, 'ok');
      assert.match(r2, new RegExp(`LAST_ADMIN:${label.replace(/[+×]/g, '.')}`));
      assert.equal(admins, 1);
    }
  }
  // 4) 단독 총무가 빠지는 중에 초대 가입 → 가입자가 총무가 되어 "일반 멤버만 있는 팀"이 생기지 않아야 한다
  if (!noLock) {
    const A = (await one(`insert into auth.users default values returning id`)).id;
    const J = (await one(`insert into auth.users default values returning id`)).id;
    const t = await one(`insert into teams (name, created_by) values ('빈 팀', $1) returning id, invite_code`, [A]);
    const a = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t.id, A])).id;
    const c1 = await client(), c2 = await client();
    await c1.query('begin');
    await c1.query(`delete from team_members where id = $1`, [a]);
    const p2 = c2.query(`set test.uid = '${J}'`).then(() => c2.query(`select role from join_team_by_invite($1)`, [t.invite_code]));
    await new Promise((r) => setTimeout(r, 500));
    await c1.query('commit');
    const role = (await p2).rows[0].role;
    await c1.end(); await c2.end();
    console.log(`단독 총무 탈퇴 + 초대 가입: 가입자 역할 ${role}`);
    assert.equal(role, 'admin');
  }
  await setup.end();
  if (noLock) assert.ok(broken > 0, '잠금을 빼도 문제가 재현되지 않음');
  console.log(noLock ? `race-last-admin: 잠금 없을 때 총무 0명 팀 ${broken}건 재현됨` : 'race-last-admin OK');
} finally {
  await pg.stop();
}
