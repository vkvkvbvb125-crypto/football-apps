// 마이그레이션 버전 중복·적용 순서 점검 (로컬 WASM Postgres, 운영 DB 미접속)
// 실행: (pglite 가 설치된 폴더에서) node check-migration-order.mjs [저장소 경로]
//   - supabase/migrations 파일의 버전 접두사(첫 '_' 앞 숫자)가 서로 겹치지 않는지
//   - 빈 DB 에 Supabase 기본 객체(auth.users·auth.uid()·역할·realtime publication)만 흉내 낸 뒤
//     supabase/schema.sql(기본 테이블) → 마이그레이션 파일명 순서대로 적용해 모두 성공하는지
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const REPO = process.argv[2] ?? process.cwd();
const dir = `${REPO}/supabase/migrations`;
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

const versions = files.map((f) => f.match(/^(\d+)_/)?.[1]);
assert.ok(versions.every(Boolean), '버전 접두사가 없는 파일이 있다');
const dup = versions.filter((v, i) => versions.indexOf(v) !== i);
assert.deepEqual(dup, [], `버전 접두사 중복: ${dup.join(', ')}`);
// 문자열 정렬과 숫자 정렬이 같아야 CLI·사람 모두 같은 순서로 본다
assert.deepEqual([...versions].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1)), versions, '문자열 순서 ≠ 숫자 순서');

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
  create publication supabase_realtime;
`);
const apply = async (label, sql) => {
  try {
    await db.exec(sql);
    console.log(`OK   ${label}`);
  } catch (e) {
    console.log(`FAIL ${label}: ${e.message}`);
    process.exitCode = 1;
    throw e;
  }
};
await apply('schema.sql (기본 테이블)', fs.readFileSync(`${REPO}/supabase/schema.sql`, 'utf8'));
for (const f of files) await apply(f, fs.readFileSync(`${dir}/${f}`, 'utf8'));
console.log(`check-migration-order OK (${files.length}개, 버전 중복 없음)`);
