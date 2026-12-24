-- 10-skill-level.sql 되돌리기. 레벨과 평가 답이 모두 지워진다. 예전 상·중·하(team_members.skill_tag)는 건드린 적이 없어 그대로 남는다.
begin;
drop function if exists public.refresh_skill_peers(), public.rate_skill(uuid, uuid, int), public.skill_rating_targets(uuid), public.set_member_skill(uuid, int, numeric, boolean),
  public.team_skills(uuid), public.set_my_skill(uuid, int, boolean), public.my_skill(uuid);
drop table if exists public.skill_peer_results, public.skill_ratings, public.member_skills;
commit;
notify pgrst, 'reload schema';
