-- 20261220000200_matchday_match_over.sql
-- "경기가 끝났는가" 판정을 한 함수로 모은다 — 앱의 단계 판정(src/features/matchday/utils/matchday.ts isMatchOver)과 같은 기준.
--   끝남 = 총무가 종료를 눌렀거나(status = 'completed') 시작 후 4시간이 지남(AUTO_END_MS 와 같은 값).
-- 이전에는 MVP 투표 정책이 status = 'completed' 만 봐서, 시간이 지나 화면은 '종료 후'인데 투표가 RLS 에 막혔다.
-- 운영 DB 에는 아직 적용하지 않음. 적용 순서: 20261220000100_matchday_records.sql → 이 파일.

create or replace function public.match_is_over(p_match_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1 from matches
    where id = p_match_id
      and (status = 'completed' or now() >= match_date + interval '4 hours')
  );
$$;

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
    and is_match_team_member(match_id, candidate_id)
    and match_in_team(match_id, team_id)
    and match_is_over(match_id)
  );
