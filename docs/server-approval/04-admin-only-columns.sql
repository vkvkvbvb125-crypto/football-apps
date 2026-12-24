-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 초대 코드(teams.invite_code)와 실력(team_members.skill_tag·skill_level)을 팀장만 읽게 하고, 내 역할이 바뀐 것을 실시간으로 알린다.
-- 반드시 새 앱이 먼저다: 옛 앱은 두 표를 '*' 로 읽어서, 이 SQL 뒤에는 팀을 불러오지 못한다.
-- 앞서 필요한 것: 20261218_security_rls, 20261219000300_team_sport. 01~03 과는 순서 무관. 여러 번 실행해도 결과가 같다.
-- 점검: node scripts/check-admin-only-columns.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

-- 1. 칸 단위 읽기 권한 (profiles.push_token 을 막은 방식과 같다). 실시간 알림도 읽을 수 있는 칸만 싣는다.
--    주의: 앞으로 두 표에 칸을 더하면 grant select (새 칸) 도 같이 해야 앱이 읽는다.
do $$
declare
  t text;
  readable text;
begin
  foreach t in array array['teams', 'team_members'] loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into readable
      from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name not in ('invite_code', 'skill_tag', 'skill_level');
    execute format('revoke select, update on public.%I from public, anon, authenticated', t);
    execute format('grant select (%s) on public.%I to authenticated', readable, t);
  end loop;
end;
$$;
-- 고칠 수 있는 칸도 앱이 고치는 것만. 전에는 팀장이 초대 코드·만든 사람을 바꾸거나 멤버 행의 주인(user_id)을 다른 사람으로 바꿀 수 있었다
grant update (name, home_place_name, home_address, home_latitude, home_longitude) on public.teams to authenticated;
grant update (role, position, skill_tag, skill_level) on public.team_members to authenticated;

-- 2. 팀장 전용 조회
create or replace function public.team_invite_codes()
returns table (team_id uuid, invite_code text)
language sql security definer stable
set search_path = public, pg_temp
as $$
  select t.id, t.invite_code from teams t join team_members tm on tm.team_id = t.id
  where tm.user_id = auth.uid() and tm.role = 'admin';
$$;
create or replace function public.team_member_skills(p_team_id uuid)
returns table (team_member_id uuid, skill_tag text)
language sql security definer stable
set search_path = public, pg_temp
as $$
  select tm.id, tm.skill_tag from team_members tm where tm.team_id = p_team_id and is_team_admin(p_team_id);
$$;
revoke execute on function public.team_invite_codes(), public.team_member_skills(uuid) from public, anon;
grant execute on function public.team_invite_codes(), public.team_member_skills(uuid) to authenticated;

-- 3. 초대 코드로 가입: 20261218_security_rls 의 함수와 같고, 이미 가입한 사람에게 돌려주는 자기 행에서 실력만 비운다
create or replace function public.join_team_by_invite(p_invite_code text)
returns team_members
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  target_team teams;
  v_member team_members;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if (select count(*) from invite_attempts
       where user_id = auth.uid() and attempted_at > now() - interval '10 minutes') >= 5 then
    raise exception '초대코드를 너무 많이 틀렸어요. 10분 뒤에 다시 시도해주세요.';
  end if;

  select * into target_team from teams where invite_code = trim(p_invite_code);
  if target_team.id is null then
    insert into invite_attempts (user_id) values (auth.uid());
    return null; -- 클라이언트는 null을 "코드가 틀림"으로 처리
  end if;

  insert into team_members (team_id, user_id, role)
  values (target_team.id, auth.uid(), 'member')
  on conflict (team_id, user_id) do nothing
  returning * into v_member;

  if v_member.id is null then
    select * into v_member from team_members where team_id = target_team.id and user_id = auth.uid();
  end if;
  v_member.skill_tag := null;
  v_member.skill_level := null;
  return v_member;
end;
$$;
revoke execute on function public.join_team_by_invite(text) from public, anon;
grant execute on function public.join_team_by_invite(text) to authenticated;

-- 4. 역할 변경·내보내기를 실시간으로 (칸 권한을 먼저 막은 뒤에 넣는다). 지워진 행은 id 만 실린다
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_members') then
    alter publication supabase_realtime add table public.team_members;
  end if;
end;
$$;

commit;

notify pgrst, 'reload schema';
