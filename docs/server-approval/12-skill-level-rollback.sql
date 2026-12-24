-- 12-skill-level.sql 되돌리기. 다섯 단계 레벨(본인 신고·팀장 결정)이 모두 지워진다.
-- 예전 상·중·하(team_members.skill_tag)는 건드린 적이 없어 12 를 적용하던 때의 값으로 돌아간다. 골키퍼(position)는 남는다.
begin;
drop function if exists public.set_member_skill(uuid, int), public.team_skills(uuid), public.set_my_skill(uuid, int, boolean), public.my_skill(uuid);
drop table if exists public.member_skills;
commit;
notify pgrst, 'reload schema';
