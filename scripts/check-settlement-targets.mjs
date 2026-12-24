// 예약 시트 1인당 미리보기 ↔ 실제 정산 대상·금액 일치 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: (pglite 가 설치된 폴더에서) node check-settlement-targets.mjs [저장소 경로]   (Node 22.6+ 타입 스트리핑)
// 정원 3명인 경기에 5명이 참석 투표 → 앞 3명만 정원 안, 뒤 2명은 대기.
// 앱이 쓰는 settlementTargetIds(미리보기 인원·정산 대상 목록 둘 다)로 실제 create_settlement 를 불러
// 미리보기 인원·1인당 금액 = 실제 정산 분담 행 수·금액, 대기자는 정산 분담이 없음을 확인한다.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const REPO = process.argv[2] ?? process.cwd();
const { settlementTargetIds } = await import(pathToFileURL(`${REPO}/src/features/attendance/utils/capacity.ts`).href);
const { splitAmount } = await import(pathToFileURL(`${REPO}/src/features/settlement/utils/split.ts`).href);

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`);
await db.exec(fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
const dir = `${REPO}/supabase/migrations`;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));

const one = async (q, p) => (await db.query(q, p)).rows[0];
const users = [];
for (let i = 0; i < 6; i++) users.push((await one(`insert into auth.users default values returning id`)).id);
const ADMIN = users[0];
await db.exec(`set test.uid = '${ADMIN}'`);
const team = await one(`insert into teams (name, created_by) values ('FC', $1) returning id`, [ADMIN]);
const members = [];
for (const [i, u] of users.entries()) {
  members.push((await one(`insert into team_members (team_id, user_id, role) values ($1, $2, $3) returning id`, [team.id, u, i === 0 ? 'admin' : 'member'])).id);
}
const match = await one(`insert into matches (team_id, match_date, created_by, capacity) values ($1, now(), $2, 3) returning id, capacity`, [team.id, members[0]]);
// 5명 참석(members 순서 = 투표 순서), 1명 불참. 투표 시각은 1분 간격으로 고정 (트리거 now() 는 ms 아래까지 같을 수 있어서)
for (const m of members.slice(0, 5)) await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match.id, m]);
await db.query(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'absent')`, [match.id, members[5]]);
await db.exec(`alter table attendance_votes disable trigger attendance_votes_touch_updated_at`);
for (const [i, m] of members.entries()) await db.query(`update attendance_votes set updated_at = '2026-12-01T10:00:00Z'::timestamptz + make_interval(mins => $1) where team_member_id = $2`, [i, m]);
const votes = (await db.query(`select team_member_id, status, updated_at from attendance_votes where match_id = $1`, [match.id])).rows
  .map((v) => ({ ...v, updated_at: new Date(v.updated_at).toISOString() }));

const FEE = 100000;
// 예약 시트 미리보기 (AttendanceScreen → BookingSheet attendCount)
const previewCount = settlementTargetIds(votes, match.capacity).length;
const preview = splitAmount(FEE, previewCount);
// 정산 만들기 (SettlementScreen onSubmit → settlementStore.create → create_settlement p_targets), 면제 없음
const targets = settlementTargetIds(votes, match.capacity);
await db.query(`select create_settlement($1, $2, $3::jsonb, null, '카카오뱅크', '3333', '김총무')`, [
  match.id, FEE, JSON.stringify(targets.map((id) => ({ team_member_id: id }))),
]);
const s = await one(`select id, per_person, surplus from settlements where match_id = $1`, [match.id]);
const shares = (await db.query(`select team_member_id, amount from settlement_shares where settlement_id = $1`, [s.id])).rows;

// 시작 시각 전에 끝낸 경기도 서버가 정산을 받는다 (앱의 canSettle 이 이 규칙에 기댄다)
const early = await one(`insert into matches (team_id, match_date, created_by, capacity, status) values ($1, now() + interval '2 hours', $2, 3, 'completed') returning id`, [team.id, members[0]]);
await db.query(`select create_settlement($1, $2, $3::jsonb, null, '카카오뱅크', '3333', '김총무')`, [early.id, FEE, JSON.stringify([{ team_member_id: members[0] }])]);
assert.equal((await one(`select count(*)::int n from settlements where match_id = $1`, [early.id])).n, 1);
await db.query(`delete from settlements where match_id = $1`, [early.id]);
assert.equal(previewCount, 3, '미리보기 인원 = 정원 안 참석 3명');
assert.equal(shares.length, previewCount, '실제 정산 대상 수 = 미리보기 인원');
assert.equal(s.per_person, preview.perPerson, '실제 1인당 = 미리보기 1인당');
assert.equal(s.surplus, preview.surplus);
assert.ok(shares.every((r) => r.amount === preview.perPerson));
assert.deepEqual(shares.map((r) => r.team_member_id).sort(), members.slice(0, 3).sort(), '먼저 투표한 3명만 정산 대상');
for (const waiting of members.slice(3, 5)) assert.ok(!shares.some((r) => r.team_member_id === waiting), '대기자는 정산 대상 아님');

// 계좌 열람 권한(RLS): 팀 밖 사람은 정산·팀 설정의 계좌를 못 읽고, 팀원은 읽되 바꾸지 못하고, 팀장만 바꾼다
await db.query(`insert into team_settings (team_id, bank_name, account_no, account_holder) values ($1, '카카오뱅크', '3333', '김총무')`, [team.id]);
const outsider = (await one(`insert into auth.users default values returning id`)).id;
await db.exec(`grant usage on schema public, auth to authenticated; grant select, insert, update, delete on all tables in schema public to authenticated; grant execute on all functions in schema auth to authenticated;`);
const as = async (uid, q) => {
  await db.exec(`set test.uid = '${uid}'; set role authenticated;`);
  try { return (await db.query(q)).rows.length; } catch (e) { return e.message; } finally { await db.exec(`reset role`); }
};
const read = [`select account_no from settlements`, `select account_no from team_settings`];
const write = [`update settlements set account_no = 'x' returning id`, `update team_settings set account_no = 'x' returning team_id`, `update settlement_shares set confirmed_at = now() where team_member_id = '${members[2]}' returning id`];
for (const q of [...read, ...write]) assert.equal(await as(outsider, q), 0, `팀 밖 사람: ${q}`);
for (const q of read) assert.equal(await as(users[1], q), 1, `팀원: ${q}`);
for (const q of write) assert.equal(await as(users[1], q), 0, `팀원이 바꿈: ${q}`);
assert.match(String(await as(users[1], `update settlement_shares set confirmed_at = now() where team_member_id = '${members[1]}' returning id`)), /[^0-9]/, '팀원이 자기 입금을 스스로 확인함');
for (const q of write) assert.equal(await as(ADMIN, q), 1, `팀장: ${q}`);
console.log(`check-settlement-targets OK — 참석 5·정원 3: 미리보기 ${previewCount}명 × ${preview.perPerson}원 = 실제 ${shares.length}명 × ${s.per_person}원, 대기 2명 제외`);
