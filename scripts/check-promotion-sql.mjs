// 대기자 승격 기록·발송 대상 SQL 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: node scripts/check-promotion-sql.mjs [저장소 경로]   (pglite 필요)
// schema.sql → 마이그레이션 전부 적용 뒤 20261220000500 트리거·claim_waitlist_promotions 동작 확인.
// pglite 는 연결이 하나라 동시 취소(advisory lock) 자체는 여기서 재현하지 않는다.
// 마이그레이션 호환: 20261220000500 을 예전 커밋 내용(b02a9f5·512c0a0·9b59c2d)으로 이미 적용한 DB 에
// 이후 파일(0600·0700)을 적용해도 같은 점검을 통과하는지, 변형마다 새 DB 로 전부 다시 돌린다(git 필요).
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const REPO = process.argv[2] ?? process.cwd();
const dir = `${REPO}/supabase/migrations`;
const P0500 = '20261220000500_waitlist_promotions.sql';
const VARIANT = process.env.PROMO_0500; // 비어 있으면 현재 파일
if (VARIANT === undefined) {
  for (const v of ['', 'b02a9f5', '512c0a0', '9b59c2d']) {
    execFileSync(process.execPath, [process.argv[1], REPO], { env: { ...process.env, PROMO_0500: v }, stdio: 'inherit' });
  }
  process.exit(0);
}
const read0500 = () => (VARIANT ? execFileSync('git', ['-C', REPO, 'show', `${VARIANT}:supabase/migrations/${P0500}`], { encoding: 'utf8' }) : fs.readFileSync(`${dir}/${P0500}`, 'utf8'));
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
  alter default privileges in schema public grant all on tables to anon, authenticated; -- Supabase 기본 권한 흉내
`);
await db.exec(fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(f === P0500 ? read0500() : fs.readFileSync(`${dir}/${f}`, 'utf8'));

const q = async (sql, p) => (await db.query(sql, p)).rows;
const users = {};
const members = {};
for (const n of ['a', 'b', 'c', 'd', 'e']) users[n] = (await q(`insert into auth.users default values returning id`))[0].id; // profiles 는 트리거가 만든다
const [{ id: team }] = await q(`insert into teams (name, created_by) values ('T', $1) returning id`, [users.a]);
for (const n of Object.keys(users)) {
  members[n] = (await q(`insert into team_members (team_id, user_id) values ($1, $2) returning id`, [team, users[n]]))[0].id;
}
const name = Object.fromEntries(Object.entries(users).map(([k, v]) => [v, k]));
const [{ id: match }] = await q(`insert into matches (team_id, match_date, capacity, created_by) values ($1, now(), 2, $2) returning id`, [team, members.a]);
const vote = async (n, status) => {
  await q(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, $3)
           on conflict (match_id, team_member_id) do update set status = excluded.status`, [match, members[n], status]);
  await new Promise((r) => setTimeout(r, 5)); // 투표 시각이 서로 다르게
};
// 발송 성공으로 확정까지 하는 기본 claim. 실패 경로는 아래에서 따로 확인
const claimRows = async () => q(`select * from claim_waitlist_promotions($1)`, [team]);
const ids = (rows) => rows.map((r) => r.id);
const finish = (rows, sent) => q(`select finish_waitlist_promotions($1, $2::uuid[], $3::uuid[])`, [rows[0]?.claim_id ?? null, ...(sent ? [ids(rows), []] : [[], ids(rows)])]);
const claim = async () => {
  const rows = await claimRows();
  await finish(rows, true);
  return rows.map((r) => name[r.user_id]).sort();
};

// 정원 2: a,b 확정 / c,d 대기
for (const n of ['a', 'b', 'c', 'd']) await vote(n, 'attend');
await vote('d', 'absent');                           // 대기자 취소 → 승격 없음
assert.deepEqual(await claim(), []);
await vote('d', 'attend');                           // d 다시 대기 (c 다음)
await vote('a', 'absent');                           // 확정자 취소 → c 승격
assert.deepEqual(await claim(), ['c']);
assert.deepEqual(await claim(), []);                 // 같은 승격 두 번째 호출 → 안 보냄
await vote('b', 'undecided');                        // b 취소 → d 승격
await vote('d', 'absent');                           // 알림 전에 d 가 취소 → d 에게 안 보냄
assert.deepEqual(await claim(), []);
await vote('e', 'attend');                           // e 대기 → 정원 c 1명이라 바로 확정, 승격 아님
assert.deepEqual(await claim(), []);
await vote('a', 'attend');                           // a 대기 1번
await vote('c', 'absent');                           // c 취소 → a 승격
await q(`delete from attendance_votes where match_id = $1 and team_member_id = $2`, [match, members.e]); // e 행 삭제 → 승격 대기 없음
assert.deepEqual(await claim(), ['a']);
await vote('b', 'attend');
await vote('c', 'attend');                           // a,b 확정 / c 대기
await vote('a', 'absent');                           // c 승격 기록
await vote('c', 'absent');                           // 알림 전에 c 취소
await vote('c', 'attend');                           // 빈자리로 c 가 새로 참석 → 승격이 아니므로 안 보냄
assert.deepEqual(await claim(), []);
// 푸시 실패 → 되돌리면 다음 호출이 다시 가져간다. 처리 중(되돌리기 전)에는 다른 호출이 못 가져간다
await vote('a', 'attend');                           // b,c 확정 / a,d 대기
await vote('d', 'attend');
const before = (await q(`select team_member_id from attendance_votes where match_id = $1 and status = 'attend' order by updated_at, team_member_id`, [match])).map((r) => r.team_member_id);
const first = before[0];
await q(`update attendance_votes set status = 'absent' where match_id = $1 and team_member_id = $2`, [match, first]); // 확정자 취소 → 대기 1번 승격
await q(`delete from notifications`);                 // 앞 단계 알림함 기록 비우기
const pending = await claimRows();
assert.equal(pending.length, 1);
assert.deepEqual(await claimRows(), []);             // 처리 중인 건 동시 호출이 못 가져감
await finish(pending, false);                         // 푸시 실패 → 되돌림
const retry = await claimRows();
assert.deepEqual(retry.map((r) => r.id), pending.map((r) => r.id)); // 다시 보낼 수 있다
await finish(retry, true);
assert.deepEqual(await claimRows(), []);             // 성공 뒤에는 다시 안 보냄
const inbox = async (id) => (await q(`select n.title, n.body from notifications n join waitlist_promotions p on true
  join team_members tm on tm.id = p.team_member_id where p.id = $1 and n.user_id = tm.user_id order by n.created_at`, [id]));
assert.equal(retry[0].push, true);                    // 재시도로 되돌린 건은 다시 푸시
assert.equal((await inbox(retry[0].id)).length, 1);  // 확정과 함께 알림함 1건 (토큰 없는 사용자도)
assert.match((await inbox(retry[0].id))[0].body, /^\d+월 \d+일 경기 대기에서 참석으로 확정됐어요$/);
assert.equal((await inbox(retry[0].id))[0].title, 'T 참석 확정');
// Edge 가 Expo 요청 전에 죽음(start 표시 없음) → 5분 뒤 다시 가져가 푸시 (시도 안 한 건의 푸시가 생략되지 않음)
await q(`update waitlist_promotions set notified_at = null, claimed_at = now() - interval '6 minutes', push_started_at = null where id = $1`, [retry[0].id]);
await q(`delete from notifications`);
const unsent = await claimRows();
assert.equal(unsent.length, 1);
assert.equal(unsent[0].push, true);
// Expo 요청 뒤 결과 기록 전에 죽음(start 표시 있음) → 5분 뒤 push=false (푸시가 나갔을 수 있으니 중복 푸시 금지), 알림함만 확정
await q(`update waitlist_promotions set claimed_at = now() - interval '6 minutes', push_started_at = now() where id = $1`, [retry[0].id]);
const stale = await claimRows();
assert.equal(stale.length, 1);
assert.equal(stale[0].push, false);
await finish(stale, true);
assert.equal((await inbox(retry[0].id)).length, 1);  // 알림함 복구
await finish(stale, true);                            // 같은 확정을 두 번 불러도 알림함 중복 없음
assert.equal((await inbox(retry[0].id)).length, 1);
// 티켓 일부 실패: 실패한 대상만 다시 가져간다 / 푸시 시도는 5회까지, 그 뒤 push=false
await q(`update waitlist_promotions set notified_at = null, claimed_at = null, push_started_at = null, attempts = 0 where id = $1`, [retry[0].id]);
for (let i = 1; i <= 5; i++) {
  const r = await claimRows();
  assert.equal(r.length, 1);
  assert.equal(r[0].push, true, `시도 ${i}`);
  assert.deepEqual(ids(await q(`select * from start_waitlist_push($1, $2::uuid[])`, [r[0].claim_id, ids(r)])), ids(r));
  await finish(r, false);                            // 티켓 실패 → 되돌리면 start 표시도 지워져 다시 푸시 대상
}
const capped = await claimRows();
assert.equal(capped[0].push, false);                  // 6번째: 푸시 없이 알림함만
await finish(capped, true);
await q(`update waitlist_promotions set notified_at = now()`);

// cascade 승격(계정 삭제·내보내기로 투표 행 삭제)도 같은 팀의 다른 경기 호출 때 함께 수거된다
const [{ id: match2 }] = await q(`insert into matches (team_id, match_date, capacity, created_by) values ($1, now(), 1, $2) returning id`, [team, members.a]);
await q(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match2, members.e]);
await new Promise((r) => setTimeout(r, 5));
await q(`insert into attendance_votes (match_id, team_member_id, status) values ($1, $2, 'attend')`, [match2, members.b]);
await q(`delete from team_members where id = $1`, [members.e]); // e 내보내기 → match2 에서 b 승격 (Edge 호출 없음)
// 예약 실행(전체 팀, p_team_id null)이 앱 호출 없이 수거한다
const swept = await q(`select * from claim_waitlist_promotions(null)`);
assert.deepEqual(swept.map((r) => name[r.user_id]), ['b']);
assert.equal(swept[0].team_id, team);
await finish(swept, true);
assert.deepEqual(await claim(), []);

// 투표 행을 다른 경기·멤버로 옮기지 못한다 (대기열 끼어들기·승격 트리거 우회 방지)
await assert.rejects(q(`update attendance_votes set match_id = $1 where match_id = $2 and team_member_id = $3`, [match2, match, members.d]), /VOTE_MOVE_FORBIDDEN/);
await assert.rejects(q(`update attendance_votes set team_member_id = $1 where match_id = $2 and team_member_id = $3`, [members.c, match2, members.b]), /VOTE_MOVE_FORBIDDEN/);

// 앱 역할은 기록 테이블·claim 함수에 손대지 못한다
const [{ t, f }] = await q(`select has_table_privilege('authenticated', 'waitlist_promotions', 'select') t,
                                  has_function_privilege('authenticated', 'claim_waitlist_promotions(uuid)', 'execute') f`);
assert.equal(t, false);
assert.equal(f, false);
const [{ s, fin, fa }] = await q(`select has_function_privilege('service_role', 'claim_waitlist_promotions(uuid)', 'execute') s,
                                        has_function_privilege('service_role', 'finish_waitlist_promotions(uuid, uuid[], uuid[])', 'execute') fin,
                                        has_function_privilege('authenticated', 'finish_waitlist_promotions(uuid, uuid[], uuid[])', 'execute') fa`);
assert.equal(s, true);
assert.equal(fin, true);
assert.equal(fa, false);
const [{ st, sta }] = await q(`select has_function_privilege('service_role', 'start_waitlist_push(uuid, uuid[])', 'execute') st,
                                     has_function_privilege('authenticated', 'start_waitlist_push(uuid, uuid[])', 'execute') sta`);
assert.equal(st, true);
assert.equal(sta, false);
// 예전 시그니처가 남지 않는다
const [{ n }] = await q(`select count(*)::int n from pg_proc where proname in ('claim_waitlist_promotions', 'finish_waitlist_promotions', 'start_waitlist_push')`);
assert.equal(n, 3);
console.log(`check-promotion-sql OK (20261220000500 = ${VARIANT || '현재 파일'})`);
