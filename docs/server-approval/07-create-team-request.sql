-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 팀 만들기 요청 번호: 답을 못 받아 다시 보내도 같은 번호면 새로 만들지 않고 먼저 만든 팀을 돌려준다. 설명: 07-create-team-request.md
-- 앞서 필요한 것: 20261219000300_team_sport. 01~06 과는 순서 무관. 여러 번 실행해도 결과가 같다.
-- 함수를 지우고 새로 만드는 까닭은 06 과 같다. 새 인자는 맨 끝, 기본값 null → 예전 앱({p_name}, {p_name, p_sport})은 그대로 동작한다.
-- 점검: node scripts/check-server-06-07.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

-- 번호는 teams 에 두지 않는다: 팀원이 읽는 표이고, 04 를 적용하면 새 칸마다 읽기 권한을 따로 줘야 한다. 이 표는 함수만 읽고 쓴다
create table if not exists team_create_requests (
  user_id uuid not null references profiles (id) on delete cascade,
  request_id uuid not null,
  team_id uuid not null references teams (id) on delete cascade,
  primary key (user_id, request_id)
);
create index if not exists team_create_requests_team_idx on team_create_requests (team_id);
alter table team_create_requests enable row level security;
revoke all on team_create_requests from public, anon, authenticated;

drop function if exists public.create_team(text, text);
create or replace function public.create_team(p_name text, p_sport text default 'futsal', p_request_id uuid default null)
returns teams
language plpgsql security definer
set search_path = public
as $$
declare
  new_team teams;
begin
  if p_request_id is not null then
    -- 같은 사람의 같은 번호를 한 줄로 — 첫 요청이 아직 끝나지 않았어도 기다렸다가 그 팀을 돌려준다
    perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_request_id::text, 0));
    -- 남의 번호로는 찾지 않는다. 답에 초대 코드가 들어 있어 지금 역할을 다시 본다: 팀장만 코드를 받고, 팀원은 코드 없이, 빠진 사람은 거절
    select t.* into new_team from team_create_requests r join teams t on t.id = r.team_id
    where r.user_id = auth.uid() and r.request_id = p_request_id;
    if found then
      if not is_team_member(new_team.id) then
        raise exception '전에 만든 팀인데 지금은 팀원이 아니에요. 새로 만들려면 다시 눌러 주세요.' using errcode = '42501';
      end if;
      if not is_team_admin(new_team.id) then
        new_team.invite_code := null;
      end if;
      return new_team;
    end if;
  end if;
  insert into teams (name, created_by, sport) values (p_name, auth.uid(), coalesce(p_sport, 'futsal')) returning * into new_team;
  insert into team_members (team_id, user_id, role) values (new_team.id, auth.uid(), 'admin');
  if p_request_id is not null then
    insert into team_create_requests (user_id, request_id, team_id) values (auth.uid(), p_request_id, new_team.id);
  end if;
  return new_team;
end;
$$;
revoke execute on function public.create_team(text, text, uuid) from public, anon;
grant execute on function public.create_team(text, text, uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
