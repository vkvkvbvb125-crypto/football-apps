-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 공지·투표·투표 응답·알림함을 실시간으로 알린다. 표·권한은 바꾸지 않는다. 여러 번 실행해도 결과가 같다.
-- 넣기와 고치기는 RLS(읽기 정책)를 통과한 행만 간다. 지우기는 RLS 를 거치지 않고 지워진 행의 번호(id)만 간다.
-- 멤버 표(team_members)는 여기 넣지 않는다: 실력이 실려 나가지 않게 칸 권한부터 막는 04 에 있다.
-- 점검: node scripts/check-realtime.mjs, node scripts/check-server-10-11.mjs (로컬 pglite)
begin;
do $$
declare
  t text;
begin
  foreach t in array array['announcements', 'polls', 'poll_responses', 'notifications'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
commit;
