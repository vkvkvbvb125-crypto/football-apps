-- 20261220000100_matchday_records.sql
-- 매치데이 기록 저장: 체크인 · 득점/도움 · 쿼터 종료 · MVP 투표 + 멤버별 누적 기록 뷰.
--   - 기존 팀 멤버십 RLS 패턴을 따른다: 읽기 = 팀 멤버(is_team_member), 경기 기록 쓰기 = 총무(is_team_admin),
--     본인 행(체크인·MVP 투표)은 내 멤버십일 때만.
--   - team_id 는 match_bookings 처럼 행에 같이 둔다(Realtime 필터·RLS 를 단순하게). 경기의 팀과 다르면 정책에서 거부한다.
--   - 득점 side: 자체전은 팀 분배 라벨 'A'~'E', 대외전은 우리 'A' / 상대 'OPP'.
--   - 점수는 득점 행을 세어 계산한다(따로 저장하지 않음). 쿼터 종료 행의 scores 는 그 시점 스냅샷.
--
-- 앱은 이 테이블이 아직 없는 서버에서도 동작한다(기록은 기기 안에서만 유지, 화면에 안내).
-- 적용 순서: 앞선 마이그레이션 → 이 파일 → 앱. 운영 DB 에는 아직 적용하지 않음.

-- 경기 팀의 멤버인지 (득점자·도움·MVP 후보 검증용)
create or replace function public.is_match_team_member(p_match_id uuid, p_team_member_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1 from matches m join team_members tm on tm.team_id = m.team_id
    where m.id = p_match_id and tm.id = p_team_member_id
  );
$$;

-- 경기가 그 팀 것인지
create or replace function public.match_in_team(p_match_id uuid, p_team_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (select 1 from matches where id = p_match_id and team_id = p_team_id);
$$;

-- ─────────────────────────────────────────────
-- 1. 체크인: 본인이 하거나 총무가 대신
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
-- 2. 득점 · 도움 (총무만 기록)
-- ─────────────────────────────────────────────
create table if not exists match_goals (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches (id) on delete cascade,
  team_id uuid not null references teams (id) on delete cascade,
  quarter smallint not null check (quarter between 1 and 12),
  side text not null check (side in ('A', 'B', 'C', 'D', 'E', 'OPP')),
  -- 상대 득점이나 게스트 득점은 null
  scorer_id uuid references team_members (id) on delete set null,
  assist_id uuid references team_members (id) on delete set null,
  created_by uuid references team_members (id) on delete set null,
  created_at timestamptz not null default now(),
  check (assist_id is null or assist_id <> scorer_id),
  check (side <> 'OPP' or (scorer_id is null and assist_id is null))
);
create index if not exists match_goals_match_idx on match_goals (match_id);
create index if not exists match_goals_team_idx on match_goals (team_id);

alter table match_goals enable row level security;
drop policy if exists "match_goals_select" on match_goals;
create policy "match_goals_select" on match_goals for select using (is_team_member(team_id));
drop policy if exists "match_goals_insert_admin" on match_goals;
create policy "match_goals_insert_admin" on match_goals for insert with check (
  is_team_admin(team_id)
  and match_in_team(match_id, team_id)
  and (scorer_id is null or is_match_team_member(match_id, scorer_id))
  and (assist_id is null or is_match_team_member(match_id, assist_id))
);
-- 잘못 기록한 골은 지우고 다시 넣는다 (수정 정책 없음)
drop policy if exists "match_goals_delete_admin" on match_goals;
create policy "match_goals_delete_admin" on match_goals for delete using (is_team_admin(team_id));

-- ─────────────────────────────────────────────
-- 3. 쿼터 종료 (총무만)
-- ─────────────────────────────────────────────
create table if not exists match_quarters (
  match_id uuid not null references matches (id) on delete cascade,
  team_id uuid not null references teams (id) on delete cascade,
  quarter smallint not null check (quarter between 1 and 12),
  -- 종료 시점 누적 점수 스냅샷 {"A":2,"B":1}
  scores jsonb not null default '{}'::jsonb check (jsonb_typeof(scores) = 'object'),
  ended_at timestamptz not null default now(),
  primary key (match_id, quarter)
);

alter table match_quarters enable row level security;
drop policy if exists "match_quarters_select" on match_quarters;
create policy "match_quarters_select" on match_quarters for select using (is_team_member(team_id));
drop policy if exists "match_quarters_write_admin" on match_quarters;
create policy "match_quarters_write_admin" on match_quarters for all
  using (is_team_admin(team_id))
  with check (is_team_admin(team_id) and match_in_team(match_id, team_id));

-- ─────────────────────────────────────────────
-- 4. MVP 투표: 종료된 경기에서 1인 1표, 본인 표만 쓰고 바꾼다. 자기 자신은 못 뽑는다.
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
  and exists (select 1 from matches m where m.id = match_id and m.status = 'completed')
);
drop policy if exists "match_mvp_votes_update_own" on match_mvp_votes;
create policy "match_mvp_votes_update_own" on match_mvp_votes for update
  using (voter_id in (select id from team_members where user_id = auth.uid()))
  with check (
    voter_id in (select id from team_members where user_id = auth.uid())
    and is_match_team_member(match_id, candidate_id)
    and match_in_team(match_id, team_id)
    and exists (select 1 from matches m where m.id = match_id and m.status = 'completed')
  );

-- ─────────────────────────────────────────────
-- 5. 멤버별 누적 기록 (security_invoker → 위 RLS 그대로 적용)
-- ─────────────────────────────────────────────
create or replace view member_match_records
  with (security_invoker = true)
as
select
  tm.id as team_member_id,
  tm.team_id,
  (select count(*) from match_goals g where g.scorer_id = tm.id)::int as goals,
  (select count(*) from match_goals g where g.assist_id = tm.id)::int as assists,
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
from team_members tm
where is_team_member(tm.team_id);

-- 실시간 반영 (publication 이 있는 서버에서만)
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['match_checkins', 'match_goals', 'match_quarters', 'match_mvp_votes'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
        execute format('alter publication supabase_realtime add table %I', t);
      end if;
    end loop;
  end if;
end;
$$;
