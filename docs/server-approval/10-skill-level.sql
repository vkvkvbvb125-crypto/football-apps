-- 승인 요청안(초안). 운영·시험 서버 어디에도 적용하지 않았다. 앱도 아직 부르지 않는다. 설명: docs/skill-level/design.md
-- 레벨은 본인과 팀장만, 팀원 평가의 개별 답은 팀장에게도 보이지 않게 한다. 계산은 앱의 순수 함수가 하고 서버는 자료와 '합친 결과'만 준다.
-- 앞서 필요한 것: 20261218_security_rls, 20261221000200_matchday_records.
-- 점검: node scripts/check-skill-sql.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

-- 1. 표 셋. 앱 역할에는 아무 권한도 주지 않는다 — 읽고 쓰는 길은 아래 함수뿐이고, 실시간 알림에도 넣지 않는다
create table if not exists public.member_skills (
  team_member_id uuid primary key references public.team_members (id) on delete cascade,
  self_level smallint check (self_level between 1 and 5),
  captain_level smallint check (captain_level between 1 and 5),
  score numeric(2, 1) check (score between 1 and 5),          -- 팀 나누기에 쓰는 점수
  locked boolean not null default false,
  goalkeeper boolean not null default false,
  applied_on date                                             -- 팀장이 마지막으로 정하거나 제안을 적용한 날
);
create table if not exists public.skill_ratings (
  rater_id uuid not null references public.team_members (id) on delete cascade,
  target_id uuid not null references public.team_members (id) on delete cascade,
  value smallint not null check (value between 1 and 5),
  rated_on date not null default current_date,                -- 시각은 남기지 않는다
  counted boolean not null default false,                     -- 이미 합친 결과에 들어간 답
  primary key (rater_id, target_id),                          -- 한 사람의 답은 가장 최근 것 하나
  check (rater_id <> target_id)
);
create index if not exists skill_ratings_target_idx on public.skill_ratings (target_id);
create table if not exists public.skill_peer_results (
  target_id uuid primary key references public.team_members (id) on delete cascade,
  middle numeric(2, 1) not null,
  answers int not null check (answers >= 5),
  made_on date not null default current_date
);
alter table public.member_skills enable row level security;
alter table public.skill_ratings enable row level security;
alter table public.skill_peer_results enable row level security;
revoke all on public.member_skills, public.skill_ratings, public.skill_peer_results from public, anon, authenticated;

-- 지금 팀장이 정해 둔 상·중·하를 옮긴다 (상 4, 중 3, 하 2)
insert into public.member_skills (team_member_id, captain_level, score)
select id, l, l from (select id, case skill_tag when '상' then 4 when '중' then 3 when '하' then 2 end as l from public.team_members) t
where l is not null on conflict do nothing;

-- 2. 본인: 내 레벨 보기, 시작 레벨 고르기. 평가 결과는 주지 않는다
create or replace function public.my_skill(p_team_id uuid)
returns table (self_level smallint, score numeric, confirmed boolean, goalkeeper boolean)
language sql security definer stable set search_path = public, pg_temp as $$
  select s.self_level, coalesce(s.score, s.self_level), s.applied_on is not null or s.captain_level is not null, s.goalkeeper
  from member_skills s join team_members tm on tm.id = s.team_member_id
  where tm.team_id = p_team_id and tm.user_id = auth.uid();
$$;
create or replace function public.set_my_skill(p_team_id uuid, p_level int, p_goalkeeper boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_me uuid;
begin
  select id into v_me from team_members where team_id = p_team_id and user_id = auth.uid();
  if v_me is null then raise exception '이 팀의 멤버가 아니에요.' using errcode = '42501'; end if;
  insert into member_skills (team_member_id, self_level, goalkeeper) values (v_me, p_level, coalesce(p_goalkeeper, false))
  on conflict (team_member_id) do update set self_level = excluded.self_level, goalkeeper = excluded.goalkeeper;
end;
$$;

-- 3. 팀장: 팀원 레벨과 합친 평가. 답이 모자라면 몇 명이 답했는지도 주지 않는다(null)
create or replace function public.team_skills(p_team_id uuid)
returns table (team_member_id uuid, self_level smallint, captain_level smallint, score numeric, locked boolean, goalkeeper boolean, peer_middle numeric, peer_answers int)
language sql security definer stable set search_path = public, pg_temp as $$
  select tm.id, s.self_level, s.captain_level, s.score, coalesce(s.locked, false), coalesce(s.goalkeeper, false), r.middle, r.answers
  from team_members tm left join member_skills s on s.team_member_id = tm.id left join skill_peer_results r on r.target_id = tm.id
  where tm.team_id = p_team_id and is_team_admin(p_team_id);
$$;
-- p_level 이 있으면 팀장이 직접 정한 것, 없으면 제안 점수만 적용한 것
create or replace function public.set_member_skill(p_member_id uuid, p_level int, p_score numeric, p_locked boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from team_members where id = p_member_id and is_team_admin(team_id)) then
    raise exception '팀장만 바꿀 수 있어요.' using errcode = '42501';
  end if;
  insert into member_skills (team_member_id, captain_level, score, locked, applied_on)
  values (p_member_id, p_level, coalesce(p_level, p_score), coalesce(p_locked, false), current_date)
  on conflict (team_member_id) do update set captain_level = coalesce(excluded.captain_level, member_skills.captain_level),
    score = coalesce(excluded.score, member_skills.score), locked = excluded.locked, applied_on = excluded.applied_on;
end;
$$;

-- 4. 평가: 끝난 경기에 정원 안에서 뛴 사람끼리, 서버가 고른 세 명까지. 8명보다 적게 뛴 경기는 묻지 않는다
create or replace function public.skill_rating_targets(p_match_id uuid)
returns table (team_member_id uuid)
language sql security definer stable set search_path = public, pg_temp as $$
  with played as (
    select x.team_member_id from (
      select v.team_member_id, row_number() over (order by v.updated_at, v.team_member_id) as n,
             m.capacity as cap
      from attendance_votes v join matches m on m.id = v.match_id
      where v.match_id = p_match_id and v.status = 'attend' and match_is_over(m.id) and now() < m.match_date + interval '52 hours'
    ) x where x.n <= x.cap
  ), me as (
    select p.team_member_id as id from played p join team_members tm on tm.id = p.team_member_id where tm.user_id = auth.uid()
  )
  select p.team_member_id from played p, me
  where p.team_member_id <> me.id and (select count(*) from played) >= 8
  order by md5(p_match_id::text || me.id::text || p.team_member_id::text) limit 3;
$$;
create or replace function public.rate_skill(p_match_id uuid, p_target_id uuid, p_value int)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from skill_rating_targets(p_match_id) t where t.team_member_id = p_target_id) then
    raise exception '지금 평가할 수 있는 팀원이 아니에요.' using errcode = '42501';
  end if;
  insert into skill_ratings (rater_id, target_id, value)
  select me.id, p_target_id, p_value from team_members me join team_members him on him.id = p_target_id and him.team_id = me.team_id where me.user_id = auth.uid()
  on conflict (rater_id, target_id) do update set value = excluded.value, rated_on = excluded.rated_on, counted = false;
end;
$$;

-- 5. 한 달에 한 번(pg_cron) 합친다. 5명 이상이고 새 답이 3개 이상 쌓였을 때만 바꿔, 한 사람의 답이 전후 차이로 드러나지 않게 한다
create or replace function public.refresh_skill_peers()
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from skill_ratings where rated_on < current_date - 180;
  delete from skill_peer_results r where (select count(*) from skill_ratings s where s.target_id = r.target_id) < 5;
  with ready as (
    select target_id, percentile_cont(0.5) within group (order by value) as middle, count(*) as answers
    from skill_ratings group by target_id having count(*) >= 5 and count(*) filter (where not counted) >= 3
  ), done as (
    insert into skill_peer_results (target_id, middle, answers) select target_id, middle, answers from ready
    on conflict (target_id) do update set middle = excluded.middle, answers = excluded.answers, made_on = current_date returning target_id
  )
  update skill_ratings s set counted = true from done where s.target_id = done.target_id;
end;
$$;

revoke execute on function public.my_skill(uuid), public.set_my_skill(uuid, int, boolean), public.team_skills(uuid), public.set_member_skill(uuid, int, numeric, boolean),
  public.skill_rating_targets(uuid), public.rate_skill(uuid, uuid, int), public.refresh_skill_peers() from public, anon, authenticated;
grant execute on function public.my_skill(uuid), public.set_my_skill(uuid, int, boolean), public.team_skills(uuid), public.set_member_skill(uuid, int, numeric, boolean),
  public.skill_rating_targets(uuid), public.rate_skill(uuid, uuid, int) to authenticated;
commit;
notify pgrst, 'reload schema';
