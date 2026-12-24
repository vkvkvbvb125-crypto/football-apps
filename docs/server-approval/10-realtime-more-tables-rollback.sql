-- 10-realtime-more-tables.sql 되돌리기. 공지·투표·알림함은 앱으로 돌아오거나 화면을 다시 열 때 갱신된다.
begin;
do $$
declare
  t text;
begin
  foreach t in array array['announcements', 'polls', 'poll_responses', 'notifications'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end;
$$;
commit;
