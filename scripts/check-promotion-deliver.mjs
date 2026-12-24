// notify-promotion 발송 흐름 실제 실행 점검 (로컬 WASM Postgres + 가짜 Expo, 운영 DB·Expo 미접속)
// 실행: node scripts/check-promotion-deliver.mjs [저장소 경로]   (pglite 필요, Node 22.6+ 타입 스트리핑으로 deliver.ts 를 그대로 import)
// 부분 실패 조합: 일부 티켓 실패 + 성공분 확정(finish) 실패 / Edge 중단(두 번째 묶음 전) / start 실패 / 되돌리기 일시 실패 / 시도 5회 상한
// 소유권: 앞 실행이 5분을 넘겨 다른 실행이 같은 건을 다시 수거(동시 실행) → 앞 실행은 보내지도 확정하지도 않는다 (8·9)
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const REPO = process.argv[2] ?? process.cwd();
const { deliverPromotions } = await import(pathToFileURL(`${REPO}/supabase/functions/notify-promotion/deliver.ts`).href);
const dir = `${REPO}/supabase/migrations`;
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
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));
console.error = () => {}; // deliver 의 의도된 오류 로그 숨김
const q = async (sql, p) => (await db.query(sql, p)).rows;

// 150명 모두 참석(정원 200) → 승격 기록을 직접 넣어 대상으로 만든다. 토큰 = tok-<번호>
const N = 150;
const [{ id: owner }] = await q(`insert into auth.users default values returning id`);
const [{ id: team }] = await q(`insert into teams (name, created_by) values ('T', $1) returning id`, [owner]);
const [{ id: ownerMember }] = await q(`insert into team_members (team_id, user_id) values ($1, $2) returning id`, [team, owner]);
const [{ id: match }] = await q(`insert into matches (team_id, match_date, capacity, created_by) values ($1, now(), 200, $2) returning id`, [team, ownerMember]);
const members = [];
for (let i = 0; i < N; i++) {
  const [{ id: u }] = await q(`insert into auth.users default values returning id`);
  await q(`update profiles set push_token = $1 where id = $2`, [`tok-${i}`, u]);
  const [{ id: m }] = await q(`insert into team_members (team_id, user_id) values ($1, $2) returning id`, [team, u]);
  await q(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match, m]);
  members.push(m);
}
const reset = async (n) => {
  await q(`delete from waitlist_promotions`);
  await q(`delete from notifications`);
  await q(`insert into waitlist_promotions (match_id, team_member_id, vote_at)
           select match_id, team_member_id, updated_at from attendance_votes where team_member_id = any($1::uuid[])`, [members.slice(0, n)]);
};
const age = () => q(`update waitlist_promotions set claimed_at = claimed_at - interval '6 minutes' where claimed_at is not null`);
const state = async () => {
  const [r] = await q(`select count(*) filter (where notified_at is not null)::int notified,
                              count(*) filter (where notified_at is null and claimed_at is not null)::int claimed,
                              count(*) filter (where notified_at is null and claimed_at is null)::int free from waitlist_promotions`);
  const [{ inbox, dup }] = await q(`select count(*)::int inbox, (count(*) - count(distinct user_id))::int dup from notifications`);
  return { ...r, inbox, dup };
};

// pglite 위 rpc. fail(fn, args, callNo) 가 'error' 면 {error} 반환, 'throw' 면 예외(= Edge 중단)
// fail 은 async 여도 된다: 그 안에서 다른 실행을 끝까지 돌려 동시 실행을 재현한다
const makeRpc = (fail = () => null) => {
  const calls = {};
  return async (fn, args) => {
    calls[fn] = (calls[fn] ?? 0) + 1;
    const f = await fail(fn, args, calls[fn]);
    if (f === 'throw') throw new Error('EDGE_KILLED');
    if (f === 'error') return { data: null, error: { message: `${fn} 실패(주입)` } };
    try {
      if (fn === 'claim_waitlist_promotions') return { data: await q(`select * from claim_waitlist_promotions($1)`, [args.p_team_id]), error: null };
      if (fn === 'start_waitlist_push') return { data: await q(`select * from start_waitlist_push($1, $2::uuid[])`, [args.p_claim_id, args.p_ids]), error: null };
      if (fn === 'finish_waitlist_promotions') return { data: await q(`select finish_waitlist_promotions($1, $2::uuid[], $3::uuid[])`, [args.p_claim_id, args.p_done, args.p_retry]), error: null };
    } catch (e) {
      return { data: null, error: { message: e.message } };
    }
    throw new Error(`unknown rpc ${fn}`);
  };
};
// 가짜 Expo: 토큰별 수신 횟수 기록. ticket(token) 으로 티켓 결과를 정한다
const pushed = new Map();
const makeFetch = (ticket = () => ({ status: 'ok' }), httpStatus = 200) => async (_url, init) => {
  const msgs = JSON.parse(init.body);
  assert.ok(msgs.length <= 100);
  if (httpStatus !== 200) return { ok: false, status: httpStatus, json: async () => ({}) };
  for (const m of msgs) pushed.set(m.to, (pushed.get(m.to) ?? 0) + 1);
  return { ok: true, status: 200, json: async () => ({ data: msgs.map((m) => ticket(m.to)) }) };
};
const count = (tok) => pushed.get(tok) ?? 0;
const fail = (error) => ({ status: 'error', details: { error } });

// 1) 높음: 티켓 일부 실패 + 성공분 확정(finish) 실패 → 실패분 재시도가 남아야 한다, 성공분은 중복 푸시 없이 알림함만
pushed.clear();
await reset(3);
let r = await deliverPromotions(makeRpc((fn, a) => (fn === 'finish_waitlist_promotions' && a.p_done.length ? 'error' : null)), team,
  makeFetch((t) => (t === 'tok-1' ? fail('MessageRateExceeded') : { status: 'ok' })));
assert.equal(r.status, 500);
assert.deepEqual([count('tok-0'), count('tok-1'), count('tok-2')], [1, 1, 1]);
assert.deepEqual(await state(), { notified: 0, claimed: 2, free: 1, inbox: 0, dup: 0 }); // 실패분 tok-1 은 이미 풀림
r = await deliverPromotions(makeRpc(), team, makeFetch());          // 바로 다음 실행: 실패분만 다시 푸시
assert.deepEqual(r, { status: 200, body: { sent: 1, retry: 0 } });
assert.deepEqual([count('tok-0'), count('tok-1'), count('tok-2')], [1, 2, 1]);
await age();                                                          // 5분 뒤: 성공분은 푸시 없이 알림함만
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 0, retry: 0 } });
assert.deepEqual([count('tok-0'), count('tok-1'), count('tok-2')], [1, 2, 1]);
assert.deepEqual(await state(), { notified: 3, claimed: 0, free: 0, inbox: 3, dup: 0 });

// 2) 중간: Edge 가 두 번째 묶음(101~150) 요청 전에 중단 → 시도 안 한 50건은 다시 푸시, 보낸 100건은 알림함만
pushed.clear();
await reset(N);
await assert.rejects(deliverPromotions(makeRpc((fn, _a, n) => (fn === 'start_waitlist_push' && n === 2 ? 'throw' : null)), team, makeFetch()), /EDGE_KILLED/);
assert.equal(pushed.size, 100);
assert.deepEqual(await state(), { notified: 0, claimed: N, free: 0, inbox: 0, dup: 0 });
r = await deliverPromotions(makeRpc(), team, makeFetch());          // 5분 안: 다른 실행이 못 가져감
assert.deepEqual(r.body, { sent: 0, retry: 0 });
await age();
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 50, retry: 0 } });
for (let i = 0; i < N; i++) assert.equal(count(`tok-${i}`), 1, `tok-${i}`);  // 누락·중복 없이 한 번씩
assert.deepEqual(await state(), { notified: N, claimed: 0, free: 0, inbox: N, dup: 0 });

// 3) Edge 가 Expo 응답 뒤·기록 전에 중단(되돌리기 호출에서 죽음) → 결과 모름: 실패 티켓 포함 중복 푸시 대신 알림함만
pushed.clear();
await reset(2);
await assert.rejects(deliverPromotions(makeRpc((fn) => (fn === 'finish_waitlist_promotions' ? 'throw' : null)), team,
  makeFetch((t) => (t === 'tok-1' ? fail('MessageRateExceeded') : { status: 'ok' }))), /EDGE_KILLED/);
await age();
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r.body, { sent: 0, retry: 0 });
assert.deepEqual([count('tok-0'), count('tok-1')], [1, 1]);
assert.deepEqual(await state(), { notified: 2, claimed: 0, free: 0, inbox: 2, dup: 0 });

// 4) start 실패 → 그 묶음은 보내지 않고 풀어 둔다 → 다음 실행이 푸시
pushed.clear();
await reset(2);
r = await deliverPromotions(makeRpc((fn) => (fn === 'start_waitlist_push' ? 'error' : null)), team, makeFetch());
assert.deepEqual(r, { status: 502, body: { sent: 0, retry: 2 } });
assert.equal(pushed.size, 0);
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 2, retry: 0 } });

// 5) Expo HTTP 오류 + 되돌리기 첫 호출 일시 실패(다시 불러 성공) + 성공분 없음 → 전부 다음 실행에 다시 푸시
pushed.clear();
await reset(2);
r = await deliverPromotions(makeRpc((fn, _a, n) => (fn === 'finish_waitlist_promotions' && n === 1 ? 'error' : null)), team, makeFetch(undefined, 503));
assert.deepEqual(r, { status: 502, body: { sent: 0, retry: 2 } });
assert.deepEqual(await state(), { notified: 0, claimed: 0, free: 2, inbox: 0, dup: 0 });
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r.body, { sent: 2, retry: 0 });

// 6) 티켓 계속 실패 → 푸시 5회 뒤 6번째 실행은 푸시 없이 알림함만. DeviceNotRegistered 는 바로 알림함만
pushed.clear();
await reset(2);
for (let i = 1; i <= 5; i++) {
  r = await deliverPromotions(makeRpc(), team, makeFetch((t) => (t === 'tok-0' ? fail('MessageRateExceeded') : fail('DeviceNotRegistered'))));
  assert.equal(r.body.retry, 1);
}
assert.deepEqual([count('tok-0'), count('tok-1')], [5, 1]);
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 0, retry: 0 } });
assert.equal(count('tok-0'), 5);
assert.deepEqual(await state(), { notified: 2, claimed: 0, free: 0, inbox: 2, dup: 0 });

// 7) 토큰 없는 사용자: 푸시 없이 알림함만
pushed.clear();
await reset(1);
await q(`update profiles set push_token = null where id = (select user_id from team_members where id = $1)`, [members[0]]);
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 0, retry: 0 } });
assert.equal(pushed.size, 0);
assert.deepEqual(await state(), { notified: 1, claimed: 0, free: 0, inbox: 1, dup: 0 });

// 8) 소유권: A 가 수거 뒤 Expo 요청 전에 5분을 넘김 → B 가 다시 수거해 푸시했고 아직 확정 전(진행 중)
//    → A 가 이어서 돌아도 B 의 건을 보내지도(중복 푸시) 확정하지도 않는다. 이후 C 가 알림함만 확정
pushed.clear();
await q(`update profiles set push_token = 'tok-0' where id = (select user_id from team_members where id = $1)`, [members[0]]); // 7) 에서 지운 토큰 복구
await reset(N);
r = await deliverPromotions(makeRpc(async (fn, _a, n) => {
  if (fn === 'start_waitlist_push' && n === 1) {
    await age();                                                    // A 의 잠금 만료
    await assert.rejects(deliverPromotions(makeRpc((f2) => (f2 === 'finish_waitlist_promotions' ? 'throw' : null)), team, makeFetch()),
      /EDGE_KILLED/);                                               // 그 사이 B 가 같은 건을 수거·푸시, 확정 전
    assert.equal(pushed.size, N);
  }
  return null;
}), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 0, retry: 0 } });  // A: start 가 소유 행 없음 → 푸시 0
for (let i = 0; i < N; i++) assert.equal(count(`tok-${i}`), 1, `tok-${i}`);
assert.deepEqual(await state(), { notified: 0, claimed: N, free: 0, inbox: 0, dup: 0 }); // B 잠금 유지
await age();
r = await deliverPromotions(makeRpc(), team, makeFetch());
assert.deepEqual(r, { status: 200, body: { sent: 0, retry: 0 } });
for (let i = 0; i < N; i++) assert.equal(count(`tok-${i}`), 1, `tok-${i}`);
assert.deepEqual(await state(), { notified: N, claimed: 0, free: 0, inbox: N, dup: 0 });

// 9) 소유권: A 가 푸시(tok-1 티켓 실패)한 뒤 기록 전에 5분을 넘김 → B 가 다시 수거(push=false)했지만 아직 확정 전(중단)
//    → A 의 되돌리기·확정은 B 의 건을 건드리지 않는다(B 잠금 유지). 이후 C 가 알림함만 확정, 중복 푸시 없음
pushed.clear();
await reset(2);
let bClaim;
r = await deliverPromotions(makeRpc(async (fn, _a, n) => {
  if (fn === 'finish_waitlist_promotions' && n === 1) {
    await age();
    await assert.rejects(deliverPromotions(makeRpc((f2, a2) => {
      if (f2 === 'finish_waitlist_promotions') { bClaim = a2.p_claim_id; return 'throw'; }
      return null;
    }), team, makeFetch()), /EDGE_KILLED/);
  }
  return null;
}), team, makeFetch((t) => (t === 'tok-1' ? fail('MessageRateExceeded') : { status: 'ok' })));
assert.deepEqual(r.body, { sent: 1, retry: 1 });
assert.deepEqual([count('tok-0'), count('tok-1')], [1, 1]);         // B 는 push=false 라 다시 안 보냄
assert.deepEqual(await state(), { notified: 0, claimed: 2, free: 0, inbox: 0, dup: 0 }); // A 가 B 잠금을 풀거나 확정하지 않음
assert.deepEqual((await q(`select distinct claim_id from waitlist_promotions`)).map((x) => x.claim_id), [bClaim]);
r = await deliverPromotions(makeRpc(), team, makeFetch());          // 5분 안: 아무도 못 가져감
assert.deepEqual(r.body, { sent: 0, retry: 0 });
await age();
r = await deliverPromotions(makeRpc(), team, makeFetch());          // C: 결과 모르는 건 알림함만
assert.deepEqual(r, { status: 200, body: { sent: 0, retry: 0 } });
assert.deepEqual([count('tok-0'), count('tok-1')], [1, 1]);
assert.deepEqual(await state(), { notified: 2, claimed: 0, free: 0, inbox: 2, dup: 0 });
console.log('check-promotion-deliver OK');
