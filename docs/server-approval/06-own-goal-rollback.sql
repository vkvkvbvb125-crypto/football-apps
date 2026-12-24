-- 06-own-goal.sql 되돌리기. 이미 저장한 자책골 표시는 그대로 남고, 새로 표시할 수만 없게 된다. 여러 번 실행해도 결과가 같다.
-- 새 앱이 자책골 표시를 보내고 있으면 앱을 먼저 되돌린다 (이 함수가 없는 서버로 여겨 기록이 기기에만 쌓인다).
-- 아래 함수는 20261221000200_matchday_records.sql 의 것과 같다.
begin;
set local lock_timeout = '5s';

drop function if exists public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz, boolean);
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

revoke execute on function public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz) from public, anon;
grant execute on function public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';
