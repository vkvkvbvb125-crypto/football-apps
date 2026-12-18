-- 20261220_realtime_more_tables.sql
-- 실시간 반영 대상 추가: 공지·투표·투표 응답·팀원·알림.
-- 앱(src/lib/useTeamRealtime.ts)은 이미 이 테이블들을 구독한다. 이 파일이 없으면 이벤트가 오지 않을 뿐
-- 앱은 포그라운드 복귀·재연결 때 다시 불러와 맞춘다.
-- Realtime 은 RLS(select 정책)를 그대로 적용하므로 볼 수 있는 행의 변경만 전달된다.
-- 운영 DB 에는 아직 적용하지 않음.

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  foreach t in array array['announcements', 'polls', 'poll_responses', 'team_members', 'notifications']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
