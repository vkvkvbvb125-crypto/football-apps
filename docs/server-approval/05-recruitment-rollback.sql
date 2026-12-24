-- 05-recruitment.sql 되돌리기. 모집 글과 신청 기록이 지워진다. 승인으로 들어온 멤버는 그대로 남는다. 여러 번 실행해도 결과가 같다.
begin;
set local lock_timeout = '5s';
drop function if exists public.decide_application(uuid, boolean);
drop function if exists public.pending_applications(uuid);
drop function if exists public.cancel_application(uuid);
drop function if exists public.apply_to_team(uuid, text, text);
drop table if exists team_applications;
drop table if exists team_recruitments;
commit;

notify pgrst, 'reload schema';
