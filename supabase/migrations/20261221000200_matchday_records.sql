-- 20261221000200_matchday_records.sql
-- 매치데이 기록: 득점·점수·누적 기록은 20261220000200_match_records.sql 의 표를 그대로 쓰고, 거기에 없는 것만 더한다.
--   쿼터 = match_games 한 판 (game_no = 쿼터 번호). 쿼터 종료 = match_games.ended_at
--   점수 = match_game_scores (점수의 유일한 기준). 득점자·도움 = match_goals
--   편   = group_label: 자체전 'A'~'E', 대외전 'US'/'OPP' (match_records 와 같은 규칙)
--   누적 = team_member_records 에 checkins·mvps 열만 추가
--   새 표 = match_checkins, match_mvp_votes, match_goal_removals(취소한 골 표시)
--
-- 골 하나는 match_goals 행 추가와 점수 +1 이 함께여야 한다 → record_match_goal / remove_match_goal 로만 기록한다.
-- match_goals 트리거로 점수를 올리지 않는 이유: 점수를 먼저 적고 득점자를 나중에 붙이는 기존 방식이면 두 번 세게 된다.
--
-- 앱은 이 파일이 아직 적용되지 않은 서버에서도 동작한다(기록은 기기 안에서만 유지, 화면에 안내).
-- 적용 순서: 20261220000900 다음 → 이 파일 → 앱. 20261221000100_account_deletion_handover.sql 과는 순서 무관.
-- 운영 DB 에는 아직 적용하지 않음.

-- ─────────────────────────────────────────────
-- 1. 판정 함수
--    RLS 를 건너뛰고 읽으므로(security definer) 부른 사람이 그 팀 멤버일 때만 답한다. 아니면 늘 false —
--    경기·멤버 id 를 알아낸 다른 팀 사용자가 경기 종료·소속을 확인하지 못하게.
-- ─────────────────────────────────────────────
-- 경기 팀의 멤버인지 (체크인·MVP 후보 검증용)
create or replace function public.is_match_team_member(p_match_id uuid, p_team_member_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1 from matches m join team_members tm on tm.team_id = m.team_id
    where m.id = p_match_id and tm.id = p_team_member_id and is_team_member(m.team_id)
  );
$$;

-- 경기가 그 팀 것인지
create or replace function public.match_in_team(p_match_id uuid, p_team_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (select 1 from matches where id = p_match_id and team_id = p_team_id and is_team_member(team_id));
$$;

-- 경기가 끝났는가 — 앱의 단계 판정(src/features/matchday/utils/matchday.ts isMatchOver)과 같은 기준.
--   끝남 = 총무가 종료를 눌렀거나(status = 'completed') 시작 후 4시간이 지남(AUTO_END_MS 와 같은 값)
create or replace function public.match_is_over(p_match_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1 from matches
    where id = p_match_id and is_team_member(team_id)
      and (status = 'completed' or now() >= match_date + interval '4 hours')
  );
$$;

-- 정책에서 쓰는 역할(authenticated)만 실행 — id 를 아는 비로그인 사용자가 경기·소속을 확인하지 못하게
revoke execute on function public.is_match_team_member(uuid, uuid) from public, anon;
revoke execute on function public.match_in_team(uuid, uuid) from public, anon;
revoke execute on function public.match_is_over(uuid) from public, anon;
grant execute on function public.is_match_team_member(uuid, uuid) to authenticated;
grant execute on function public.match_in_team(uuid, uuid) to authenticated;
grant execute on function public.match_is_over(uuid) to authenticated;

-- ─────────────────────────────────────────────
-- 2. 쿼터 종료 시각
-- ─────────────────────────────────────────────
-- 이미 있던 판은 끝난 판의 기록이므로 만든 시각을 종료 시각으로 채운다 (열을 처음 만들 때 한 번만)
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'match_games' and column_name = 'ended_at') then
    alter table match_games add column ended_at timestamptz;
    update match_games set ended_at = created_at;
  end if;
end;
$$;

-- ─────────────────────────────────────────────
-- 3. 팀 삭제가 골 기록에 막히지 않게 판 기록부터 지운다
-- ─────────────────────────────────────────────
-- teams 삭제 cascade 는 멤버를 먼저 지운다. 그때 득점자·도움이 모두 있는 골은 두 번 null 로 바뀌면서
-- match_goals_same_team("도움 선수가 이 팀 멤버가 아닙니다") 과 game_id 외래키 확인에 걸려 팀 삭제 전체가 실패했다.
create or replace function public.delete_team_games_first()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from match_games where match_id in (select id from matches where team_id = old.id); -- 점수·골은 cascade
  return old;
end;
$$;

revoke execute on function public.delete_team_games_first() from public, anon, authenticated;

drop trigger if exists teams_delete_games_first on teams;
create trigger teams_delete_games_first
  before delete on teams
  for each row execute function public.delete_team_games_first();

-- ─────────────────────────────────────────────
-- 4. 득점·쿼터 종료 기록 (호출자 권한 → match_records 의 총무 전용 RLS 가 그대로 적용된다)
-- ─────────────────────────────────────────────
-- 취소한 골 id. 기기에 보관한 골은 일부만 올라간 뒤 다시 올라올 수 있다 — 그 사이 다른 총무가 취소한 골이 되살아나지 않게.
create table if not exists match_goal_removals (
  match_id uuid not null references matches (id) on delete cascade,
  goal_id uuid not null,
  removed_at timestamptz not null default now(),
  primary key (match_id, goal_id)
);
alter table match_goal_removals enable row level security;
drop policy if exists "match_goal_removals_select_admin" on match_goal_removals;
create policy "match_goal_removals_select_admin" on match_goal_removals for select
  using (exists (select 1 from matches m where m.id = match_id and is_team_admin(m.team_id)));
drop policy if exists "match_goal_removals_insert_admin" on match_goal_removals;
create policy "match_goal_removals_insert_admin" on match_goal_removals for insert
  with check (exists (select 1 from matches m where m.id = match_id and is_team_admin(m.team_id)));

-- 취소한 골 id 는 어떤 길로도 다시 들어가지 않는다. 기록 함수가 호출자 권한이라 총무는 match_goals 에 직접 INSERT 할 수 있어야 하므로
-- 함수 안의 확인만으로는 부족하다. (득점자 탈퇴로 이름만 비우는 갱신에는 걸리지 않게 id·game_id 가 바뀔 때만 본다)
create or replace function public.match_goals_not_removed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.id::text, 0)); -- 같은 골의 취소와 한 줄로 (remove_match_goal 과 같은 잠금)
  if exists (select 1 from match_goal_removals r join match_games g on g.match_id = r.match_id
             where g.id = new.game_id and r.goal_id = new.id) then
    raise exception '이미 취소한 골입니다.';
  end if;
  return new;
end;
$$;

revoke execute on function public.match_goals_not_removed() from public, anon, authenticated;

drop trigger if exists match_goals_not_removed on match_goals;
create trigger match_goals_not_removed
  before insert or update of id, game_id on match_goals
  for each row execute function public.match_goals_not_removed();

-- 그 쿼터의 판을 (없으면) 만들고 id 를 돌려준다. 두 편 경기는 0점 행도 같이 만들어 승패가 맞게 나오게 한다.
-- ponytail: 자체전 3팀 이상은 그 쿼터에 누가 뛰었는지 앱이 모른다 → 득점한 조만 행이 생긴다(무득점 조는 그 판 승패 없음).
--           쿼터별 대진을 입력받게 되면 그 조들을 0점으로 만든다.
create or replace function public.ensure_match_game(p_match_id uuid, p_game_no int)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_match matches;
  v_game uuid;
begin
  select * into v_match from matches where id = p_match_id;
  if not found or not is_team_admin(v_match.team_id) then
    raise exception '경기 기록은 총무만 할 수 있습니다.' using errcode = '42501';
  end if;
  insert into match_games (match_id, game_no, created_by)
  values (p_match_id, p_game_no, (select id from team_members where team_id = v_match.team_id and user_id = auth.uid()))
  on conflict (match_id, game_no) do nothing;
  select id into v_game from match_games where match_id = p_match_id and game_no = p_game_no;
  if v_match.match_type = 'external' or v_match.team_count <= 2 then
    insert into match_game_scores (game_id, group_label)
    select v_game, unnest(case when v_match.match_type = 'external' then array['US', 'OPP'] else array['A', 'B'] end)
    on conflict (game_id, group_label) do nothing;
  end if;
  return v_game;
end;
$$;

-- 골 하나 기록. p_id 는 앱이 만든 id — 기기에 보관했다가 다시 올려도 골·점수가 두 번 들어가지 않는다.
-- 이미 취소한 골이면 아무것도 넣지 않고 null 을 돌려준다.
create or replace function public.record_match_goal(
  p_id uuid, p_match_id uuid, p_game_no int, p_group_label text,
  p_scorer_member_id uuid default null, p_assist_member_id uuid default null, p_created_at timestamptz default null
)
returns match_goals
language plpgsql
set search_path = public
as $$
declare
  v_game uuid;
  v_labels text[];
  v_goal match_goals;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0)); -- 같은 골의 기록·취소를 한 줄로
  if exists (select 1 from match_goal_removals where match_id = p_match_id and goal_id = p_id) then
    return null;
  end if;
  v_game := ensure_match_game(p_match_id, p_game_no);
  -- 화면에 나오는 편만: 대외전 US·OPP, 자체전은 지금 나눈 팀 수만큼 (앱 goalSides 와 같은 규칙)
  select case when match_type = 'external' then array['US', 'OPP']
              else array(select chr(64 + i) from generate_series(1, greatest(2, team_count)) i) end
  into v_labels from matches where id = p_match_id;
  if p_group_label is null or not (p_group_label = any (v_labels)) then
    raise exception '이 경기에 없는 편입니다: %', p_group_label;
  end if;
  if p_group_label = 'OPP' and (p_scorer_member_id is not null or p_assist_member_id is not null) then
    raise exception '상대 득점에는 우리 선수를 넣을 수 없습니다.';
  end if;

  insert into match_goals (id, game_id, group_label, scorer_member_id, assist_member_id, created_at)
  values (p_id, v_game, p_group_label, p_scorer_member_id, p_assist_member_id, coalesce(p_created_at, now()))
  on conflict (id) do nothing
  returning * into v_goal;
  if found then
    insert into match_game_scores (game_id, group_label, score) values (v_game, p_group_label, 1)
    on conflict (game_id, group_label) do update set score = match_game_scores.score + 1;
  else
    select * into v_goal from match_goals where id = p_id;
  end if;
  return v_goal;
end;
$$;

-- 골 되돌리기. 다시 불러도 점수가 두 번 내려가지 않는다. 아직 안 올라온 골도 취소로 표시해 늦게 도착한 저장이 되살리지 못하게 한다.
create or replace function public.remove_match_goal(p_id uuid, p_match_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_goal match_goals;
begin
  if not exists (select 1 from matches where id = p_match_id and is_team_admin(team_id)) then
    raise exception '경기 기록은 총무만 할 수 있습니다.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  insert into match_goal_removals (match_id, goal_id) values (p_match_id, p_id) on conflict do nothing;
  delete from match_goals
  where id = p_id and game_id in (select id from match_games where match_id = p_match_id)
  returning * into v_goal;
  if found then
    update match_game_scores set score = greatest(score - 1, 0)
    where game_id = v_goal.game_id and group_label = v_goal.group_label;
  end if;
end;
$$;

create or replace function public.end_match_game(p_match_id uuid, p_game_no int, p_ended_at timestamptz default null)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_game uuid := ensure_match_game(p_match_id, p_game_no);
begin
  update match_games set ended_at = coalesce(p_ended_at, now()) where id = v_game;
end;
$$;

revoke execute on function public.ensure_match_game(uuid, int) from public, anon;
revoke execute on function public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz) from public, anon;
revoke execute on function public.remove_match_goal(uuid, uuid) from public, anon;
revoke execute on function public.end_match_game(uuid, int, timestamptz) from public, anon;
grant execute on function public.ensure_match_game(uuid, int) to authenticated;
grant execute on function public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz) to authenticated;
grant execute on function public.remove_match_goal(uuid, uuid) to authenticated;
grant execute on function public.end_match_game(uuid, int, timestamptz) to authenticated;

-- ─────────────────────────────────────────────
-- 5. 체크인: 본인이 하거나 총무가 대신
--    team_id 는 match_bookings 처럼 행에 같이 둔다(Realtime 필터·RLS 를 단순하게). 경기의 팀과 다르면 정책에서 거부한다.
-- ─────────────────────────────────────────────
create table if not exists match_checkins (
  match_id uuid not null references matches (id) on delete cascade,
  team_id uuid not null references teams (id) on delete cascade,
  team_member_id uuid not null references team_members (id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  primary key (match_id, team_member_id)
);

alter table match_checkins enable row level security;
drop policy if exists "match_checkins_select" on match_checkins;
create policy "match_checkins_select" on match_checkins for select using (is_team_member(team_id));
drop policy if exists "match_checkins_insert" on match_checkins;
create policy "match_checkins_insert" on match_checkins for insert with check (
  match_in_team(match_id, team_id)
  and is_match_team_member(match_id, team_member_id)
  and (is_team_admin(team_id)
       or team_member_id in (select id from team_members where user_id = auth.uid()))
);
drop policy if exists "match_checkins_delete" on match_checkins;
create policy "match_checkins_delete" on match_checkins for delete using (
  is_team_admin(team_id) or team_member_id in (select id from team_members where user_id = auth.uid())
);

-- ─────────────────────────────────────────────
-- 6. MVP 투표: 끝난 경기에서 1인 1표, 본인 표만 쓰고 바꾼다. 자기 자신은 못 뽑는다.
-- ─────────────────────────────────────────────
create table if not exists match_mvp_votes (
  match_id uuid not null references matches (id) on delete cascade,
  team_id uuid not null references teams (id) on delete cascade,
  voter_id uuid not null references team_members (id) on delete cascade,
  candidate_id uuid not null references team_members (id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (match_id, voter_id),
  check (voter_id <> candidate_id)
);
create index if not exists match_mvp_votes_team_idx on match_mvp_votes (team_id);

alter table match_mvp_votes enable row level security;
drop policy if exists "match_mvp_votes_select" on match_mvp_votes;
create policy "match_mvp_votes_select" on match_mvp_votes for select using (is_team_member(team_id));
drop policy if exists "match_mvp_votes_insert_own" on match_mvp_votes;
create policy "match_mvp_votes_insert_own" on match_mvp_votes for insert with check (
  voter_id in (select id from team_members where user_id = auth.uid())
  and is_match_team_member(match_id, voter_id)
  and is_match_team_member(match_id, candidate_id)
  and match_in_team(match_id, team_id)
  and match_is_over(match_id)
);
drop policy if exists "match_mvp_votes_update_own" on match_mvp_votes;
create policy "match_mvp_votes_update_own" on match_mvp_votes for update
  using (voter_id in (select id from team_members where user_id = auth.uid()))
  with check (
    voter_id in (select id from team_members where user_id = auth.uid())
    and is_match_team_member(match_id, voter_id) -- 내 다른 팀 회원 id 로 표를 옮기고 한 번 더 투표하지 못하게
    and is_match_team_member(match_id, candidate_id)
    and match_in_team(match_id, team_id)
    and match_is_over(match_id)
  );

-- 앱 역할의 표 권한 (행은 위 RLS 가 거른다). Supabase 는 새 표에 anon·authenticated 전체 권한을 자동으로 주기도 하고 안 주기도 한다 →
-- 먼저 모두 거두고, 앱과 기록 함수(호출자 권한)가 실제로 쓰는 것만 준다. 계정·팀 삭제의 cascade 는 표 주인 권한이라 영향이 없다.
revoke all on match_games, match_game_scores, match_goals, match_goal_removals, match_checkins, match_mvp_votes from public, anon, authenticated;
grant select, insert, update (ended_at) on match_games to authenticated;
grant select, insert, update (score) on match_game_scores to authenticated;
grant select, insert, delete on match_goals to authenticated;
grant select, insert on match_goal_removals to authenticated;
grant select, insert, delete on match_checkins to authenticated;
grant select, insert, update on match_mvp_votes to authenticated;

-- ─────────────────────────────────────────────
-- 7. 멤버 누적 기록: 기존 열은 정의까지 그대로, 끝에 checkins·mvps 만 추가
-- ─────────────────────────────────────────────
create or replace view team_member_records
  with (security_invoker = true)
as
with played as (
  select tm.id as team_member_id, r.result
  from match_game_results r
  join matches m on m.id = r.match_id
  join team_members tm on tm.team_id = m.team_id
  where (m.match_type = 'intra' and exists (
           select 1 from team_assignments a
           where a.match_id = m.id and a.team_member_id = tm.id and a.group_label = r.group_label))
     or (m.match_type = 'external' and r.group_label = 'US' and exists (
           select 1 from attendance_votes v
           where v.match_id = m.id and v.team_member_id = tm.id and v.status = 'attend'))
)
select
  tm.id as team_member_id,
  tm.team_id,
  (select count(*) from match_goals gl where gl.scorer_member_id = tm.id and not gl.is_own_goal)::int as goals,
  (select count(*) from match_goals gl where gl.assist_member_id = tm.id)::int as assists,
  (select count(*) from played p where p.team_member_id = tm.id and p.result = 'win')::int as wins,
  (select count(*) from played p where p.team_member_id = tm.id and p.result = 'draw')::int as draws,
  (select count(*) from played p where p.team_member_id = tm.id and p.result = 'loss')::int as losses,
  (select count(*) from attendance_votes v join matches m on m.id = v.match_id
    where v.team_member_id = tm.id and v.status = 'attend' and m.status = 'completed')::int as attend_count,
  (select count(*) from match_checkins c where c.team_member_id = tm.id)::int as checkins,
  -- 경기별 최다 득표자(동표면 모두)
  (select count(*) from (
     select v.match_id
     from match_mvp_votes v
     group by v.match_id, v.candidate_id
     having v.candidate_id = tm.id
        and count(*) = (select max(c) from (select count(*) c from match_mvp_votes v2
                                           where v2.match_id = v.match_id group by v2.candidate_id) t)
   ) w)::int as mvps
from team_members tm;

grant select on team_member_records to authenticated;

-- 실시간 반영 (publication 이 있는 서버에서만)
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['match_games', 'match_game_scores', 'match_goals', 'match_checkins', 'match_mvp_votes'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table %I', t);
      end if;
    end loop;
  end if;
end;
$$;
