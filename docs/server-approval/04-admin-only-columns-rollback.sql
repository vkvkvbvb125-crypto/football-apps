-- 04-admin-only-columns.sql 되돌리기. 초대 코드와 실력이 다시 팀원 전체에게 열린다. 새 앱은 되돌린 뒤에도 그대로 동작한다.
-- join_team_by_invite 는 돌려주는 값만 줄인 것이라 되돌리지 않는다.
begin;
do $$
begin
  -- 실시간부터 뺀다: 칸 권한을 먼저 열면 실력이 실려 나간다
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_members') then
    alter publication supabase_realtime drop table public.team_members;
  end if;
end;
$$;
grant select, update on public.teams, public.team_members to anon, authenticated;
drop function if exists public.team_invite_codes();
drop function if exists public.team_member_skills(uuid);
commit;

notify pgrst, 'reload schema';
