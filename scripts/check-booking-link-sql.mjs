// 예약 연결 1단계 SQL 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: npm i --no-save @electric-sql/pglite && node scripts/check-booking-link-sql.mjs [저장소 경로]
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
await db.exec(read('20261219000500_booking_link.sql'));
await db.exec(read('20261219000500_booking_link.sql')); // 두 번 적용해도 깨지지 않는지

const ADMIN = '00000000-0000-0000-0000-0000000000a1', MEMBER = '00000000-0000-0000-0000-0000000000b2';
const one = async (q, p) => (await db.query(q, p)).rows[0];
const t = await one(`insert into teams (name) values ('FC') returning id`);
const am = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'admin') returning id`, [t.id, ADMIN]);
const mm = await one(`insert into team_members (team_id, user_id, role) values ($1, $2, 'member') returning id`, [t.id, MEMBER]);
const m3 = await one(`insert into team_members (team_id, user_id, role) values ($1, gen_random_uuid(), 'member') returning id`, [t.id]);
const g1 = await one(`insert into matches (team_id) values ($1) returning id`, [t.id]);
const g2 = await one(`insert into matches (team_id) values ($1) returning id`, [t.id]);
const as = async (uid) => db.exec(`set test.uid = '${uid}'`);
const q = async (sql, p) => (await db.query(sql, p)).rows;
const targets = JSON.stringify([am, mm, m3].map((x) => ({ team_member_id: x.id })));
await as(ADMIN);

// 1. 예약 링크 저장 (http/https 만)
const url = 'https://www.example-ground.kr/booking/123?slot=20';
let r = (await one(`select save_match_booking($1, '잠실 A구장', 120000, null, null, $2) as r`, [g1.id, url])).r;
assert.equal(r.sync, 'no_settlement');
assert.equal((await one(`select booking_url from match_bookings where match_id = $1`, [g1.id])).booking_url, url);
for (const bad of ['javascript:alert(1)', 'intent://scan', 'ftp://a.com/x', 'https://a.com/x y', 'https://localhost']) {
  await assert.rejects(() => q(`select save_match_booking($1, '잠실 A구장', 120000, null, null, $2)`, [g1.id, bad]), /booking_url_check/, bad);
}
// 예전 앱 호출(링크 인자 없음)도 동작 → 링크는 비워짐
await q(`select save_match_booking($1, '잠실 A구장', 120000, null, null)`, [g1.id]);
assert.equal((await one(`select booking_url from match_bookings where match_id = $1`, [g1.id])).booking_url, null);
assert.equal((await one(`select count(*)::int c from pg_proc where proname = 'save_match_booking'`)).c, 1);

// 2. 대관비 → 정산: 정산 생성 시 연결, 1인당 = ceil(120000/3/10)*10, 수정하면 재계산 (기존 흐름 유지)
await q(`select create_settlement($1, 120000, $2::jsonb, null, '카카오뱅크', '3333', '김총무')`, [g1.id, targets]);
let s = await one(`select * from settlements where match_id = $1`, [g1.id]);
assert.equal(s.booking_fee, 120000);
assert.equal(s.per_person, 40000);
r = (await one(`select save_match_booking($1, '잠실 A구장', 100000, null, null, $2) as r`, [g1.id, url])).r;
assert.equal(r.sync, 'updated');
s = await one(`select * from settlements where match_id = $1`, [g1.id]);
assert.equal(s.per_person, 33340); // 100000/3 = 33333.3 → 10원 올림
assert.equal(s.surplus, 20);

// 3. 즐겨찾기 구장 RLS: 멤버는 읽기만, 총무는 쓰기, 다른 팀은 못 봄
await db.exec(`grant select, insert, update, delete on favorite_venues to authenticated; set role authenticated;`);
await q(`insert into favorite_venues (team_id, name, default_fee, booking_url) values ($1, '잠실 풋살파크', 120000, $2)`, [t.id, url]);
await assert.rejects(() => q(`insert into favorite_venues (team_id, name, booking_url) values ($1, '나쁜 링크', 'javascript:alert(1)')`, [t.id]), /check/);
await assert.rejects(() => q(`insert into favorite_venues (team_id, name) values ($1, '잠실 풋살파크')`, [t.id]), /unique|duplicate/);
await as(MEMBER);
assert.equal((await q(`select * from favorite_venues`)).length, 1);
await assert.rejects(() => q(`insert into favorite_venues (team_id, name) values ($1, '멤버 추가')`, [t.id]), /row-level security/);
assert.equal((await q(`delete from favorite_venues returning id`)).length, 0); // 멤버 삭제는 0행
await as('00000000-0000-0000-0000-0000000000c3'); // 다른 사람
assert.equal((await q(`select * from favorite_venues`)).length, 0);
await as(ADMIN);
assert.equal((await q(`delete from favorite_venues returning id`)).length, 1);
await db.exec(`reset role`);

console.log('booking link SQL ok');
