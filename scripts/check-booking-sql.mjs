// 예약 대관비 → 정산 반영 SQL 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: npm i --no-save @electric-sql/pglite && node scripts/check-booking-sql.mjs
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();
const read = (f) => fs.readFileSync(`${REPO}/supabase/migrations/${f}`, 'utf8');
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create publication supabase_realtime;
  create table teams (id uuid primary key default gen_random_uuid(), name text);
  create table team_members (id uuid primary key default gen_random_uuid(), team_id uuid references teams(id), user_id uuid, role text);
  create table matches (id uuid primary key default gen_random_uuid(), team_id uuid references teams(id), match_date timestamptz default now());
  create function is_team_member(p_team_id uuid) returns boolean language sql security definer stable as $$
    select exists (select 1 from team_members where team_id = p_team_id and user_id = auth.uid()) $$;
  create function is_team_admin(p_team_id uuid) returns boolean language sql security definer stable as $$
    select exists (select 1 from team_members where team_id = p_team_id and user_id = auth.uid() and role = 'admin') $$;
`);
// settlements / settlement_shares 원본 정의
const redesign = read('20260727_kickday_redesign.sql');
const settleDDL = redesign.slice(redesign.indexOf('create table settlements ('), redesign.indexOf('create index if not exists settlement_shares_lookup_idx'));
await db.exec(settleDDL);
// create_settlement RPC 원본
const sec = read('20261218_security_rls.sql');
const rpc = sec.slice(sec.indexOf('create or replace function create_settlement('), sec.indexOf('revoke execute on function create_settlement'));
await db.exec(rpc);
// 검증 대상
await db.exec(read('20261219000200_match_booking_settlement.sql'));

const ADMIN = '00000000-0000-0000-0000-0000000000a1', MEMBER = '00000000-0000-0000-0000-0000000000b2';
const one = async (q, p) => (await db.query(q, p)).rows[0];
const t = await one(`insert into teams (name) values ('FC') returning id`);
const am = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t.id, ADMIN]);
const mm = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [t.id, MEMBER]);
const m3 = await one(`insert into team_members (team_id, user_id, role) values ($1, gen_random_uuid(), 'member') returning id`, [t.id]);
const g1 = await one(`insert into matches (team_id) values ($1) returning id`, [t.id]);
const g2 = await one(`insert into matches (team_id) values ($1) returning id`, [t.id]);
const as = async (uid) => db.exec(`set test.uid = '${uid}'`);
const save = async (match, fee) => (await one(`select save_match_booking($1, '잠실 A구장', $2, 'R-1', null) as r`, [match, fee])).r;
const settlement = async (match) => one(`select * from settlements where match_id = $1`, [match]);
const targets = JSON.stringify([am, mm, m3].map((x) => ({ team_member_id: x.id })));

// 1. 멤버는 예약 기록 불가
await as(MEMBER);
await assert.rejects(() => save(g1.id, 80000), /총무만/);
await as(ADMIN);

// 2. 정산 전 저장 → no_settlement, 같은 저장 두 번이어도 한 행
assert.equal((await save(g1.id, 80000)).sync, 'no_settlement');
assert.equal((await save(g1.id, 80000)).sync, 'no_settlement');
assert.equal((await one(`select count(*)::int c from match_bookings`)).c, 1);

// 3. 정산 생성(앱이 대관비를 총 비용 기본값으로) → 트리거가 연결
await db.query(`select create_settlement($1, 80000, $2::jsonb, null, '카카오뱅크', '3333', '김총무')`, [g1.id, targets]);
let s = await settlement(g1.id);
assert.equal(s.booking_fee, 80000);
assert.equal(s.per_person, 26670); // ceil(80000/3/10)*10

// 4. 같은 금액 재저장 → 변화 없음 (이중 반영 X)
assert.equal((await save(g1.id, 80000)).sync, 'unchanged');
assert.equal((await settlement(g1.id)).total_amount, 80000);

// 5. 대관비 수정 → 차액만 반영, 1인당·분담액 재계산
assert.equal((await save(g1.id, 90000)).sync, 'updated');
s = await settlement(g1.id);
assert.equal(s.total_amount, 90000);
assert.equal(s.per_person, 30000);
assert.equal(s.booking_fee, 90000);
assert.deepEqual((await db.query(`select distinct amount from settlement_shares where settlement_id = $1`, [s.id])).rows, [{ amount: 30000 }]);
// 같은 수정 두 번 → 두 번째는 unchanged (총액 그대로 90000)
assert.equal((await save(g1.id, 90000)).sync, 'unchanged');
assert.equal((await settlement(g1.id)).total_amount, 90000);

// 6. 추가 비용이 있는 정산: 총액 = 대관비 + 기타 → 대관비만 바뀐다
await db.exec(`update settlements set total_amount = total_amount + 6000 where id = '${s.id}'`); // 공 대여 6000원 가정
assert.equal((await save(g1.id, 84000)).sync, 'updated');
assert.equal((await settlement(g1.id)).total_amount, 90000); // 84000 + 6000

// 7. 누가 "입금했어요"를 누르면 잠김 → 금액 그대로
await db.exec(`update settlement_shares set marked_paid_at = now() where settlement_id = '${s.id}' and team_member_id = '${mm.id}'`);
assert.equal((await save(g1.id, 100000)).sync, 'locked');
assert.equal((await settlement(g1.id)).total_amount, 90000);
assert.equal((await one(`select fee from match_bookings where match_id = $1`, [g1.id])).fee, 100000); // 기록 자체는 저장됨

// 8. 완료된 정산도 잠김
await db.exec(`update settlement_shares set marked_paid_at = null where settlement_id = '${s.id}'`);
await db.exec(`update settlements set status = 'done' where id = '${s.id}'`);
assert.equal((await save(g1.id, 110000)).sync, 'locked');

// 9. 예약 기록 없이 먼저 만든 정산 → 연결 안 함 (총액에 이미 대관비가 들어 있을 수 있음)
await db.query(`select create_settlement($1, 70000, $2::jsonb, null, null, null, null)`, [g2.id, targets]);
assert.equal((await settlement(g2.id)).booking_fee, null);
assert.equal((await save(g2.id, 70000)).sync, 'unlinked');
assert.equal((await settlement(g2.id)).total_amount, 70000);

// 10. 대관비보다 적게 만든 정산은 연결하지 않음
const g3 = await one(`insert into matches (team_id) values ($1) returning id`, [t.id]);
await save(g3.id, 80000);
await db.query(`select create_settlement($1, 50000, $2::jsonb, null, null, null, null)`, [g3.id, targets]);
assert.equal((await settlement(g3.id)).booking_fee, null);

console.log('booking→settlement SQL ok (10 cases)');
