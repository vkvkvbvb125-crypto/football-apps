-- 07-create-team-request.sql 되돌리기. 만든 팀은 그대로 남고 요청 번호만 지워진다. 여러 번 실행해도 결과가 같다.
-- 새 앱은 이 인자를 모르는 서버면 번호 없이 만들게 되어 있어야 한다(07-create-team-request.md '앱에서 바꿀 것').
begin;
set local lock_timeout = '5s';

drop function if exists public.create_team(text, text, uuid);
create or replace function public.create_team(p_name text, p_sport text default 'futsal')
returns teams
language plpgsql security definer
set search_path = public
as $$
declare
  new_team teams;
begin
  insert into teams (name, created_by, sport) values (p_name, auth.uid(), coalesce(p_sport, 'futsal')) returning * into new_team;
  insert into team_members (team_id, user_id, role) values (new_team.id, auth.uid(), 'admin');
  return new_team;
end;
$$;
grant execute on function public.create_team(text, text) to authenticated;
drop table if exists team_create_requests;

commit;

notify pgrst, 'reload schema';
