// 승인 요청안(docs/server-approval) 점검 — 로컬 WASM Postgres 에서만 적용한다. 운영 DB 미접속.
// 실행: node scripts/check-settlement-privacy.mjs [저장소 경로]
// 적용 전: 정산 대상이 아닌 팀원도 계좌와 남의 납부 상태가 보인다(지금 운영의 구멍). 적용 후: 역할별로 볼 것만 보이고, 옛 앱의 저장도 그대로 되며, 되돌리면 원래 자료가 돌아온다.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();
const sql = (f) => fs.readFileSync(`${REPO}/docs/server-approval/${f}`, 'utf8');

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
  grant usage on schema public, auth to anon, authenticated;
  -- Supabase 기본값: 새 표의 모든 권한을 준다 (막는 것은 RLS 와 revoke)
  alter default privileges in schema public grant all on tables to anon, authenticated;
`);
await db.exec(fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
const dir = `${REPO}/supabase/migrations`;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));
const one = async (q, p) => (await db.query(q, p)).rows[0];

// 팀장, 낼 사람 둘, 대상 아닌 팀원, 팀 밖
const U = {};
for (const k of ['팀장', '대상', '대상2', '비대상', '팀밖']) U[k] = (await one(`insert into auth.users default values returning id`)).id;
await db.exec(`set test.uid = '${U.팀장}'`);
const team = (await one(`insert into teams (name, created_by) values ('FC', $1) returning id`, [U.팀장])).id;
const M = {};
for (const k of ['팀장', '대상', '대상2', '비대상']) M[k] = (await one(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) returning id`, [team, U[k], k === '팀장' ? 'admin' : 'member'])).id;
const game = async () => (await one(`insert into matches (team_id, match_date, created_by) values ($1, now(), $2) returning id`, [team, M.팀장])).id;
const settle = async (account) => (await one(`select create_settlement($1, 100001, $2::jsonb, '구장비', '하나은행', $3, '김팀장') as id`, [await game(), JSON.stringify([M.팀장, M.대상, M.대상2].map((id) => ({ team_member_id: id }))), account])).id;
const S = await settle('정산계좌');
const DONE = await settle('지난계좌');
await db.query(`update settlements set status = 'done' where id = $1`, [DONE]);
await db.query(`insert into team_settings (team_id, bank_name, account_no, account_holder) values ($1, '하나은행', '팀계좌', '김팀장')`, [team]);

/** 그 사람으로 실행. 오류면 메시지, 아니면 행 */
const as = async (who, q) => {
  await db.exec(`begin; set local test.uid = '${U[who] ?? ''}'; set local role ${who === '로그인안함' ? 'anon' : 'authenticated'};`);
  try { const { rows } = await db.query(q); await db.exec('commit'); return rows; } catch (e) { await db.exec('rollback'); return e.message; }
};
const len = (r) => (typeof r === 'string' ? 0 : r.length);
const everyone = ['팀장', '대상', '비대상', '팀밖', '로그인안함'];
/** 그 사람이 어느 표·칸에서든 읽을 수 있는 계좌번호 전부 */
const accountsSeen = async (who, tables) => {
  const seen = [];
  for (const t of tables) { const r = await as(who, `select account_no from ${t} where account_no is not null`); if (Array.isArray(r)) seen.push(...r.map((x) => x.account_no)); }
  return [...new Set(seen)].sort();
};
const OLD = ['settlements', 'team_settings'];
const ALL = [...OLD, 'settlement_accounts', 'team_accounts'];
const matrix = async (tables) => {
  const out = {};
  for (const who of everyone) {
    out[who] = {
      계좌: await accountsSeen(who, tables),
      납부행: len(await as(who, `select id from settlement_shares where settlement_id = '${S}'`)),
      합계: len(await as(who, `select total_amount, per_person, surplus from settlements where id = '${S}'`)),
    };
  }
  return out;
};

// ── 적용 전: 샌다 ──
const every = ['정산계좌', '지난계좌', '팀계좌'];
const before = { 계좌: every, 납부행: 3, 합계: 1 };
const none = { 계좌: [], 납부행: 0, 합계: 0 };
assert.deepEqual(await matrix(OLD), { 팀장: before, 대상: before, 비대상: before, 팀밖: none, 로그인안함: none }, '적용 전 노출 범위가 예상과 다름');
const snapshot = async () => (await db.query(`select id::text, bank_name, account_no, account_holder from settlements union all select team_id::text, bank_name, account_no, account_holder from team_settings order by 1`)).rows;
const original = await snapshot();

// ── 적용 (두 번 실행해도 같다) ──
await db.exec(sql('01-settlement-privacy.sql'));
await db.exec(sql('01-settlement-privacy.sql'));
const after = {
  팀장: before,
  대상: { 계좌: ['정산계좌'], 납부행: 1, 합계: 1 },
  비대상: { 계좌: [], 납부행: 0, 합계: 1 },
  팀밖: none, 로그인안함: none,
};
assert.deepEqual(await matrix(ALL), after, '적용 후 권한표와 다름');
assert.ok((await snapshot()).every((r) => r.account_no === null && r.bank_name === null && r.account_holder === null), '원래 칸에 계좌가 남음');

// 수정: 새 표에 직접 쓰는 길은 아무에게도 없다. 팀원은 남의 납부 행도, 원래 칸을 통한 계좌 변경도 못 한다
for (const who of everyone) for (const q of [
  `insert into settlement_accounts values ('${S}', 'x', 'x', 'x') on conflict (settlement_id) do update set account_no = 'x' returning 1`,
  `update settlement_accounts set account_no = 'x' returning 1`, `delete from settlement_accounts returning 1`,
  `update team_accounts set account_no = 'x' returning 1`, `delete from team_accounts returning 1`,
]) assert.match(String(await as(who, q)), /permission denied/, `${who}: ${q}`);
const upsert = (no) => `insert into team_settings (team_id, bank_name, account_no, account_holder) values ('${team}', '우리은행', '${no}', '박팀장') on conflict (team_id) do update set bank_name = excluded.bank_name, account_no = excluded.account_no, account_holder = excluded.account_holder returning team_id`;
for (const who of ['대상', '비대상', '팀밖', '로그인안함']) {
  assert.equal(len(await as(who, upsert('훔친계좌'))), 0, `${who} 가 팀 계좌를 바꿈`);
  assert.equal(len(await as(who, `update settlements set account_no = '훔친계좌' where id = '${S}' returning id`)), 0, `${who} 가 정산 계좌를 바꿈`);
  assert.equal(len(await as(who, `update settlement_shares set marked_paid_at = now() where team_member_id = '${M.대상2}' returning id`)), 0, `${who} 가 남의 납부 상태를 바꿈`);
}
assert.deepEqual((await matrix(ALL)).팀장.계좌, every, '거부된 저장이 계좌를 바꿈');
assert.equal(len(await as('대상', `update settlement_shares set marked_paid_at = now() where team_member_id = '${M.대상}' and settlement_id = '${S}' returning id`)), 1, '본인 송금 표시가 막힘');
assert.match(String(await as('대상', `update settlement_shares set confirmed_at = now() where team_member_id = '${M.대상}' returning id`)), /marked_paid_at/, '팀원이 자기 입금을 스스로 확인함');

// 팀장: 입금 확인과 되돌리기가 모두 된다 — 되돌리기에 서버 변경은 필요 없다
const confirm = (v) => `update settlement_shares set confirmed_at = ${v} where team_member_id = '${M.대상}' and settlement_id = '${S}' returning id`;
assert.deepEqual([len(await as('팀장', confirm('now()'))), len(await as('팀장', confirm('null')))], [1, 1]);

// 옛 앱·새 앱이 쓰던 저장이 그대로 된다: 계좌 등록, 계좌가 빈 채로 다른 설정 저장, 정산 만들기, 정산 없이 끝내기, 정산 삭제
assert.equal(len(await as('팀장', upsert('새팀계좌'))), 1);
assert.equal(len(await as('팀장', `insert into team_settings (team_id, default_capacity, bank_name, account_no, account_holder) values ('${team}', 14, null, null, null) on conflict (team_id) do update set default_capacity = 14, bank_name = null, account_no = null, account_holder = null returning team_id`)), 1);
assert.deepEqual((await as('팀장', `select bank_name, account_no from team_accounts`)), [{ bank_name: '우리은행', account_no: '새팀계좌' }], '옛 앱이 다른 설정을 저장하다 계좌를 지움');
const g = await game();
const made = (await as('팀장', `select create_settlement('${g}', 30000, '[{"team_member_id":"${M.비대상}"}]'::jsonb, null, '하나은행', '새정산계좌', '김팀장') as id`))[0].id;
assert.deepEqual(await accountsSeen('비대상', ALL), ['새정산계좌'], '새로 대상이 된 팀원에게 계좌가 안 보임');
assert.deepEqual(await accountsSeen('대상', ALL), ['정산계좌'], '대상이 아닌 새 정산의 계좌가 보임');
assert.equal((await one(`select count(*)::int as n from settlements where account_no is not null`)).n, 0, '새 정산의 계좌가 원래 칸에 저장됨');
assert.equal(len(await as('팀장', `insert into settlements (match_id, team_id, total_amount, per_person, status) values ('${await game()}', '${team}', 0, 0, 'skipped') returning id`)), 1);
await db.query(`update settlements set status = 'done' where id = $1`, [made]);
assert.deepEqual(await accountsSeen('비대상', ALL), [], '끝난 정산의 계좌가 계속 보임');
assert.equal(len(await as('팀장', `delete from settlements where id = '${made}' returning id`)), 1);
assert.equal((await one(`select count(*)::int as n from settlement_accounts where settlement_id = $1`, [made])).n, 0);

// ── 되돌리기: 자료가 그대로 돌아온다. 다시 적용할 수도 있다 ──
await as('팀장', upsert('팀계좌').replaceAll('우리은행', '하나은행').replaceAll('박팀장', '김팀장'));
await db.exec(`delete from settlements where status = 'skipped'`);
await db.exec(sql('01-settlement-privacy-rollback.sql'));
assert.deepEqual(await snapshot(), original, '되돌린 뒤 계좌가 원래와 다름');
assert.deepEqual(await matrix(OLD), { 팀장: before, 대상: before, 비대상: before, 팀밖: none, 로그인안함: none });
await db.exec(sql('01-settlement-privacy.sql'));
assert.deepEqual(await matrix(ALL), after);

// ── 02 참석 투표 취소: 적용 전에는 0행, 적용 후에는 마감 전 자기 표만 ──
const vote = await game();
const late = await game();
for (const m of [vote, late]) for (const k of ['대상', '대상2']) await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [m, M[k]]);
await db.query(`update matches set vote_deadline = now() - interval '1 hour' where id = $1`, [late]);
const cancel = (m, k) => `delete from attendance_votes where match_id = '${m}' and team_member_id = '${M[k]}' returning id`;
assert.equal(len(await as('대상', cancel(vote, '대상'))), 0);
await db.exec(sql('02-vote-cancel.sql'));
assert.equal(len(await as('대상', cancel(vote, '대상2'))), 0, '남의 표를 지움');
assert.equal(len(await as('대상', cancel(late, '대상'))), 0, '마감 뒤에 지움');
assert.equal(len(await as('대상', cancel(vote, '대상'))), 1, '마감 전 자기 표를 못 지움');
console.log('check-settlement-privacy OK — 적용 전 노출 확인, 적용 후 역할별 조회·수정, 옛 앱 저장, 되돌리기, 투표 취소');
