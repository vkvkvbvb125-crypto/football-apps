// 총무 동시 탈퇴·계정 삭제 재현 (로컬 임시 Postgres, 운영 DB 미접속). checks.mjs 대상 아님 (check- 접두사 없음)
// 실행: npm i --no-save embedded-postgres pg && node scripts/race-last-admin.mjs [저장소 경로] [--no-lock]
//   총무 A·B + 멤버 M 인 팀에서 연결 두 개가 동시에
//     1) A·B 계정 삭제(delete_my_account)  2) A·B 멤버 행 삭제(내보내기/탈퇴)  3) 한쪽 계정 삭제 + 다른 쪽 내보내기
//   → 하나만 성공하고 둘째는 PLAN_CHANGED(계정 삭제)·LAST_ADMIN(내보내기), 팀에 총무 1명이 남아야 한다.
//     1)의 둘째는 새 안내(팀 삭제)를 보고 다시 삭제하면 팀째 지워진다.
//   4) 단독 총무 탈퇴 + 초대 가입  5) 계정 삭제(20261221000100)와 총무 임명·내보내기·초대 가입·팀 생성이 엇갈리는 양쪽 순서
//   --no-lock: last_admin_guard·account_deletion_handover 의 잠금을 빼고 적용 → 원래 문제 재현(대조).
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
    if (noLock && /last_admin_guard|account_deletion_handover/.test(f)) sql = sql.replace(/\s+(order by id\s+)?for (no key )?update;/g, ';');
    await setup.query(sql);
  }
  const one = async (sql, p) => (await setup.query(sql, p)).rows[0];

  const planOf = async (c, uid) => { await c.query(`set test.uid = '${uid}'`); return JSON.stringify((await c.query(`select account_deletion_plan() p`)).rows[0].p); };
  const ops = {
    account: (c, m) => c.query(`select delete_my_account($1::jsonb)`, [m.plan]),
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
    A.plan = await planOf(c1, A.user); B.plan = await planOf(c2, B.user); // 둘 다 확인 화면을 본 상태
    await c1.query('begin'); await c2.query('begin');
    const r1 = await ops[op1](c1, A).then(() => 'ok', (e) => e.message);
    const p2 = ops[op2](c2, B).then(() => 'ok', (e) => e.message);
    await new Promise((r) => setTimeout(r, 500));
    await c1.query('commit');
    const r2 = await p2;
    await c2.query(r2 === 'ok' ? 'commit' : 'rollback');
    const admins = Number((await one(`select count(*) n from team_members where team_id = $1 and role = 'admin'`, [team])).n);
    console.log(`${noLock ? '[잠금 없음] ' : ''}${label}: 첫째 ${r1}, 둘째 ${r2}, 남은 총무 ${admins}명`);
    if (admins === 0) broken++;
    if (!noLock) {
      assert.equal(r1, 'ok');
      assert.match(r2, op2 === 'account' ? /PLAN_CHANGED/ : new RegExp(`LAST_ADMIN:${label.replace(/[+×]/g, '.')}`));
      assert.equal(admins, 1);
      if (op2 === 'account') { // 새 안내를 보고 다시 삭제 → 남은 일반 멤버만 있으니 팀째 삭제
        B.plan = await planOf(c2, B.user);
        assert.equal(JSON.parse(B.plan)[0].action, 'delete');
        await ops.account(c2, B);
        assert.equal(Number((await one(`select count(*) n from teams where id = $1`, [team])).n), 0);
      }
    }
    await c1.end(); await c2.end();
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
  // 5) 계정 삭제 A 와 다른 변경이 엇갈릴 때 (먼저 시작한 쪽이 커밋하기 전에 다른 쪽 시작)
  //    끝난 뒤 "멤버는 있는데 총무 0명"인 팀, 멤버 0명 팀, "총무가 있는데 삭제된 팀"이 없어야 한다
  {
    const mkUser = async () => (await one(`insert into auth.users default values returning id`)).id;
    const others = {
      '총무 임명': (c, x) => c.query(`update team_members set role = 'admin' where id = $1`, [x.m]),
      '일반 멤버 내보내기': (c, x) => c.query(`delete from team_members where id = $1`, [x.m]),
      '초대 가입': (c, x) => c.query(`set test.uid = '${x.J}'`).then(() => c.query(`select * from join_team_by_invite($1)`, [x.code])),
      '같은 사람 팀 생성': (c, x) => c.query(`set test.uid = '${x.A}'`).then(() => c.query(`select * from create_team('새 팀')`)),
    };
    // [먼저 다른 변경 → 삭제 결과, 삭제 먼저 → 다른 변경 결과]
    const expected = {
      '총무 임명': [/PLAN_CHANGED/, /^ok 0$/],
      '일반 멤버 내보내기': [/PLAN_CHANGED/, /^ok 0$/],
      '초대 가입': [/PLAN_CHANGED/, /foreign key/],
      '같은 사람 팀 생성': [/PLAN_CHANGED/, /foreign key/],
    };
    for (const [label, op] of Object.entries(others)) for (const deleteFirst of [false, true]) {
      const x = { A: await mkUser(), M: await mkUser(), J: await mkUser() };
      const t = await one(`insert into teams (name, created_by) values ($1, $2) returning id, invite_code`, [label, x.A]);
      x.code = t.invite_code;
      await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t.id, x.A]);
      x.m = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [t.id, x.M])).id;
      const cDel = await client(), cOp = await client();
      const plan = await planOf(cDel, x.A);
      const run = { del: () => cDel.query(`select delete_my_account($1::jsonb)`, [plan]), op: () => op(cOp, x) };
      const [first, second] = deleteFirst ? ['del', 'op'] : ['op', 'del'];
      const [c1, c2] = deleteFirst ? [cDel, cOp] : [cOp, cDel];
      await c1.query('begin'); await c2.query('begin');
      const r1 = await run[first]().then((r) => `ok ${r.rowCount}`, (e) => e.message);
      const p2 = run[second]().then((r) => `ok ${r.rowCount}`, (e) => e.message);
      await new Promise((r) => setTimeout(r, 300));
      await c1.query('commit');
      const r2 = await p2;
      await c2.query(r2.startsWith('ok') ? 'commit' : 'rollback');
      await c1.end(); await c2.end();
      const bad = Number((await one(`select count(*) n from teams t where t.name in ($1, '새 팀') and not exists (select 1 from team_members where team_id = t.id and role = 'admin')`, [label])).n);
      const lost = label === '총무 임명' && !deleteFirst && Number((await one(`select count(*) n from teams where id = $1`, [t.id])).n) === 0;
      console.log(`${noLock ? '[잠금 없음] ' : ''}${deleteFirst ? `계정 삭제 → ${label}` : `${label} → 계정 삭제`}: 첫째 ${r1}, 둘째 ${r2}, 총무 없는 팀 ${bad}${lost ? ', 총무가 있는데 삭제됨' : ''}`);
      if (bad || lost) broken++;
      if (!noLock) {
        assert.match(r1, /^ok/);
        assert.match(r2, expected[label][deleteFirst ? 1 : 0]);
        assert.equal(bad, 0);
        assert.equal(Number((await one(`select count(*) n from teams where id = $1`, [t.id])).n), deleteFirst ? 0 : 1);
      }
      await setup.query(`delete from teams where name in ($1, '새 팀')`, [label]);
    }
  }
  await setup.end();
  if (noLock) assert.ok(broken > 0, '잠금을 빼도 문제가 재현되지 않음');
  console.log(noLock ? `race-last-admin: 잠금 없을 때 문제 ${broken}건 재현됨` : 'race-last-admin OK');
} finally {
  await pg.stop();
}
