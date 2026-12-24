// 승인 요청안(docs/server-approval) 점검용 로컬 DB — WASM Postgres 에 지금 저장소의 schema + migrations 를 모두 올린다. 운영 DB 미접속.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
export const draft = (f) => fs.readFileSync(`${REPO}/docs/server-approval/${f}`, 'utf8');

export async function openDb() {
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
  const users = {};
  const addUser = async (name) => (users[name] = (await one(`insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id`, [JSON.stringify({ name })])).id);
  /** 그 사람으로 실행. 오류면 메시지, 아니면 행 */
  const as = async (who, q) => {
    await db.exec(`begin; set local test.uid = '${users[who] ?? ''}'; set local role ${who === '로그인안함' ? 'anon' : 'authenticated'};`);
    try { const { rows } = await db.query(q); await db.exec('commit'); return rows; } catch (e) { await db.exec('rollback'); return e.message; }
  };
  return { db, one, users, addUser, as };
}
export const len = (r) => (typeof r === 'string' ? 0 : r.length);
