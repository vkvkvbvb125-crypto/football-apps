-- 20261220000200_match_records.sql
-- 스코어·경기 기록 저장 구조: 판(게임)별 점수, 득점·도움, 승패·출석 누적 뷰.
-- 운영 DB 미적용. 앱 연결(타이머 스코어보드 → 저장)은 별도 작업.
--
-- 구조
--   matches 1 ── n match_games (판: 1판, 2판 …)
--   match_games 1 ── n match_game_scores (그 판에 뛴 조마다 1행 → 2팀·3팀 이상 모두 같은 구조)
--   match_games 1 ── n match_goals (득점자·도움, 선택 입력)
--
-- group_label
--   자체전(intra): team_assignments.group_label 과 같은 값 (A/B/C…)
--   대외전(external): 우리 팀 'US', 상대 팀 'OPP'
--
-- 점수의 기준은 match_game_scores 다. 득점자 없이 점수만 적는 팀도 있어서 match_goals 는 상세 기록일 뿐
-- 점수를 대신하지 않는다.
-- 쓰기는 총무만 (경기 일정과 같은 규칙), 읽기는 팀 멤버.

create table if not exists match_games (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches (id) on delete cascade,
  game_no int not null check (game_no > 0),
  created_by uuid references team_members (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (match_id, game_no)
);

create table if not exists match_game_scores (
  game_id uuid not null references match_games (id) on delete cascade,
  group_label text not null check (length(btrim(group_label)) between 1 and 10),
  score int not null default 0 check (score between 0 and 99),
  primary key (game_id, group_label)
);

create table if not exists match_goals (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references match_games (id) on delete cascade,
  group_label text not null,          -- 골이 들어간 쪽(득점한 조)
  scorer_member_id uuid references team_members (id) on delete set null,
  scorer_guest_name text,
  assist_member_id uuid references team_members (id) on delete set null,
  assist_guest_name text,
  is_own_goal boolean not null default false,
  minute smallint check (minute between 0 and 200),
  created_at timestamptz not null default now(),
  -- 득점자는 멤버 또는 게스트 이름 중 하나만 (둘 다 비면 "득점자 모름")
  check (scorer_member_id is null or scorer_guest_name is null),
  check (assist_member_id is null or assist_guest_name is null),
  check (assist_member_id is null or assist_member_id is distinct from scorer_member_id)
);

create index if not exists match_games_match_idx on match_games (match_id);
create index if not exists match_goals_game_idx on match_goals (game_id);
create index if not exists match_goals_scorer_idx on match_goals (scorer_member_id);
create index if not exists match_goals_assist_idx on match_goals (assist_member_id);

-- 득점자·도움은 그 경기 팀 멤버여야 한다 (다른 팀 member id 차단)
create or replace function public.match_goals_same_team()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_team uuid;
begin
  select m.team_id into v_team
  from match_games g join matches m on m.id = g.match_id
  where g.id = new.game_id;
  if new.scorer_member_id is not null
     and not exists (select 1 from team_members where id = new.scorer_member_id and team_id = v_team) then
    raise exception '득점자가 이 팀 멤버가 아닙니다.';
  end if;
  if new.assist_member_id is not null
     and not exists (select 1 from team_members where id = new.assist_member_id and team_id = v_team) then
    raise exception '도움 선수가 이 팀 멤버가 아닙니다.';
  end if;
  return new;
end;
$$;

drop trigger if exists match_goals_same_team on match_goals;
create trigger match_goals_same_team
  before insert or update on match_goals
  for each row execute function public.match_goals_same_team();

alter table match_games enable row level security;
alter table match_game_scores enable row level security;
alter table match_goals enable row level security;

drop policy if exists "match_games_select" on match_games;
create policy "match_games_select" on match_games for select
  using (exists (select 1 from matches m where m.id = match_id and is_team_member(m.team_id)));
drop policy if exists "match_games_write_admin" on match_games;
create policy "match_games_write_admin" on match_games for all
  using (exists (select 1 from matches m where m.id = match_id and is_team_admin(m.team_id)))
  with check (exists (select 1 from matches m where m.id = match_id and is_team_admin(m.team_id)));

drop policy if exists "match_game_scores_select" on match_game_scores;
create policy "match_game_scores_select" on match_game_scores for select
  using (exists (select 1 from match_games g join matches m on m.id = g.match_id
                 where g.id = game_id and is_team_member(m.team_id)));
drop policy if exists "match_game_scores_write_admin" on match_game_scores;
create policy "match_game_scores_write_admin" on match_game_scores for all
  using (exists (select 1 from match_games g join matches m on m.id = g.match_id
                 where g.id = game_id and is_team_admin(m.team_id)))
  with check (exists (select 1 from match_games g join matches m on m.id = g.match_id
                      where g.id = game_id and is_team_admin(m.team_id)));

drop policy if exists "match_goals_select" on match_goals;
create policy "match_goals_select" on match_goals for select
  using (exists (select 1 from match_games g join matches m on m.id = g.match_id
                 where g.id = game_id and is_team_member(m.team_id)));
drop policy if exists "match_goals_write_admin" on match_goals;
create policy "match_goals_write_admin" on match_goals for all
  using (exists (select 1 from match_games g join matches m on m.id = g.match_id
                 where g.id = game_id and is_team_admin(m.team_id)))
  with check (exists (select 1 from match_games g join matches m on m.id = g.match_id
                      where g.id = game_id and is_team_admin(m.team_id)));

-- 판별 조 결과: 그 판 최고 점수와 같으면 승(단독) / 무(공동), 아니면 패. 3팀 이상도 같은 규칙.
create or replace view match_game_results
  with (security_invoker = true)
as
select
  s.game_id,
  g.match_id,
  s.group_label,
  s.score,
  case
    when count(*) over w = 1 then null                                  -- 상대 없는 판은 승패 없음
    when s.score < max(s.score) over w then 'loss'
    when count(*) over (partition by s.game_id, s.score) > 1 then 'draw'
    else 'win'
  end as result
from match_game_scores s
join match_games g on g.id = s.game_id
window w as (partition by s.game_id);

-- 멤버 누적 기록 (저장하지 않고 계산)
--   played: 그 판에 뛴 조 = 자체전은 team_assignments, 대외전은 참석 투표자가 'US'
--   attend_count: 완료(completed)된 경기 중 참석 투표 수
--   ponytail: 참석 투표 기준이라 정원 초과 대기자도 출석으로 셈. 실제 출석 체크가 생기면 그걸로 바꾼다.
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
    where v.team_member_id = tm.id and v.status = 'attend' and m.status = 'completed')::int as attend_count
from team_members tm;

grant select on match_game_results, team_member_records to authenticated;
