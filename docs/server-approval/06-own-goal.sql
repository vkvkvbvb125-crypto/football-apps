-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 자책골을 구분해 저장한다. 설명: 06-own-goal.md
-- 앞서 필요한 것: 20261221000200_matchday_records. 01~05·07 과는 순서 무관. 여러 번 실행해도 결과가 같다.
-- 표에는 이미 칸(match_goals.is_own_goal)이 있고 누적 득점도 자책골을 뺀다. 저장 함수에 인자 하나만 더한다.
-- 같은 이름의 함수를 둘 두면 예전 앱의 호출이 어느 것인지 모호해지므로 지우고 새로 만든다. 새 인자는 맨 끝, 기본값 false → 예전 앱은 그대로 동작한다.
-- 점검: node scripts/check-server-06-07.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

drop function if exists public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz);
create or replace function public.record_match_goal(
  p_id uuid, p_match_id uuid, p_game_no int, p_group_label text,
  p_scorer_member_id uuid default null, p_assist_member_id uuid default null, p_created_at timestamptz default null,
  p_is_own_goal boolean default false
)
returns match_goals
language plpgsql
set search_path = public
as $$
declare
  v_game uuid;
  v_labels text[];
  v_goal match_goals;
  v_own boolean := coalesce(p_is_own_goal, false);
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
  -- p_group_label 은 점수가 올라가는 편, 득점자는 자책골을 넣은 사람. 그래서 우리 선수의 자책골은 상대(OPP) 점수다
  if v_own and p_assist_member_id is not null then
    raise exception '자책골에는 도움을 넣을 수 없습니다.';
  end if;
  if v_own and p_group_label = 'US' and p_scorer_member_id is not null then
    raise exception '우리 선수의 자책골은 상대 점수로 기록합니다.';
  end if;
  if not v_own and p_group_label = 'OPP' and (p_scorer_member_id is not null or p_assist_member_id is not null) then
    raise exception '상대 득점에는 우리 선수를 넣을 수 없습니다.';
  end if;

  insert into match_goals (id, game_id, group_label, scorer_member_id, assist_member_id, created_at, is_own_goal)
  values (p_id, v_game, p_group_label, p_scorer_member_id, p_assist_member_id, coalesce(p_created_at, now()), v_own)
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

revoke execute on function public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz, boolean) from public, anon;
grant execute on function public.record_match_goal(uuid, uuid, int, text, uuid, uuid, timestamptz, boolean) to authenticated;

commit;

notify pgrst, 'reload schema';
