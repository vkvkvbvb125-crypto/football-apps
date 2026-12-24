-- 승인 요청안(초안). 운영·시험 서버 어디에도 적용하지 않았다. 설명: docs/skill-level/design.md
-- 첫 출시분만: 본인 신고 + 팀장 조정 + 골키퍼. 레벨은 본인과 팀장만 읽는다. 익명 평가와 경기 기록 반영은 넣지 않았다(커밋 f8b30b1b 의 초안에 있다).
-- 새 앱은 이 SQL 전·후 서버에서 모두 동작한다. 옛 앱은 계속 상·중·하(team_members.skill_tag)를 읽고 쓰며, 그 값은 이 SQL 뒤에는 옮겨지지 않는다.
-- 옛 skill_tag 를 팀원이 서버에 직접 물어 읽는 것은 04 가 막는다. 이 SQL 만으로는 막히지 않는다. 04 와 순서 무관.
-- 앞서 필요한 것: 20261218_security_rls, 20261219000300_team_sport. 여러 번 실행해도 결과가 같다.
-- 점검: node scripts/check-skill-sql.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

-- 1. 앱 역할에는 아무 권한도 주지 않는다 — 읽고 쓰는 길은 아래 함수뿐이고, 실시간 알림에도 넣지 않는다.
--    골키퍼는 이미 있는 team_members.position 에 적는다(지금도 팀원 모두에게 보이는 칸)
create table if not exists public.member_skills (
  team_member_id uuid primary key references public.team_members (id) on delete cascade,
  self_level smallint check (self_level between 1 and 5),
  captain_level smallint check (captain_level between 1 and 5)
);
alter table public.member_skills enable row level security;
revoke all on public.member_skills from public, anon, authenticated;

-- 지금 팀장이 정해 둔 상·중·하를 옮긴다 (상 4, 중 3, 하 2)
insert into public.member_skills (team_member_id, captain_level)
select id, case skill_tag when '상' then 4 when '중' then 3 else 2 end from public.team_members where skill_tag in ('상', '중', '하')
on conflict do nothing;

-- 2. 본인: 내 레벨 보기, 시작 레벨과 골키퍼 고르기
create or replace function public.my_skill(p_team_id uuid)
returns table (self_level smallint, captain_level smallint, goalkeeper boolean)
language sql security definer stable set search_path = public, pg_temp as $$
  select s.self_level, s.captain_level, coalesce(trim(tm.position) in ('골키퍼', '골레이로'), false)
  from team_members tm left join member_skills s on s.team_member_id = tm.id
  where tm.team_id = p_team_id and tm.user_id = auth.uid();
$$;
-- p_level 이 null 이면 레벨은 그대로 두고 골키퍼만 바꾼다. 다른 포지션이 적혀 있으면 골키퍼를 켤 때만 바뀐다
create or replace function public.set_my_skill(p_team_id uuid, p_level int, p_goalkeeper boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid;
begin
  select id into v_me from team_members where team_id = p_team_id and user_id = auth.uid();
  if v_me is null then raise exception '이 팀의 멤버가 아니에요.' using errcode = '42501'; end if;
  insert into member_skills (team_member_id, self_level) values (v_me, p_level)
  on conflict (team_member_id) do update set self_level = coalesce(excluded.self_level, member_skills.self_level);
  update team_members tm set position = case when p_goalkeeper then case t.sport when 'football' then '골키퍼' else '골레이로' end end
  from teams t where t.id = tm.team_id and tm.id = v_me
    and p_goalkeeper is distinct from coalesce(trim(tm.position) in ('골키퍼', '골레이로'), false) and p_goalkeeper is not null;
end;
$$;

-- 3. 팀장: 팀원 레벨 보기와 정하기. p_level 이 null 이면 팀장 결정을 지워 본인이 고른 레벨로 돌아간다
create or replace function public.team_skills(p_team_id uuid)
returns table (team_member_id uuid, self_level smallint, captain_level smallint)
language sql security definer stable set search_path = public, pg_temp as $$
  select tm.id, s.self_level, s.captain_level
  from team_members tm left join member_skills s on s.team_member_id = tm.id
  where tm.team_id = p_team_id and is_team_admin(p_team_id);
$$;
create or replace function public.set_member_skill(p_member_id uuid, p_level int)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from team_members where id = p_member_id and is_team_admin(team_id)) then
    raise exception '팀장만 바꿀 수 있어요.' using errcode = '42501';
  end if;
  insert into member_skills (team_member_id, captain_level) values (p_member_id, p_level)
  on conflict (team_member_id) do update set captain_level = excluded.captain_level;
end;
$$;

revoke execute on function public.my_skill(uuid), public.set_my_skill(uuid, int, boolean), public.team_skills(uuid), public.set_member_skill(uuid, int) from public, anon, authenticated;
grant execute on function public.my_skill(uuid), public.set_my_skill(uuid, int, boolean), public.team_skills(uuid), public.set_member_skill(uuid, int) to authenticated;
commit;
notify pgrst, 'reload schema';
