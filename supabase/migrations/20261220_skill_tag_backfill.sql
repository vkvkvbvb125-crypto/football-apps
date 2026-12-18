-- 20261220_skill_tag_backfill.sql
-- 팀 설정의 '실력 레벨'(skill_level)과 멤버 목록의 '실력 태그'(skill_tag)가 따로 저장돼 왔다.
-- 팀 분배는 skill_tag 로 나누므로, 팀 설정에서만 레벨을 바꾼 멤버는 분배에 반영되지 않았다.
-- 앱은 이제 두 값을 함께 저장한다. 기존 행은 레벨이 기본값(2)이 아닌 경우만 태그를 채운다
-- (2는 '설정 안 함'과 구분되지 않아 건드리지 않음). 운영 DB 에는 아직 적용하지 않음.
update public.team_members
set skill_tag = case skill_level when 3 then '상' when 1 then '하' end
where skill_tag is null and skill_level in (1, 3);
