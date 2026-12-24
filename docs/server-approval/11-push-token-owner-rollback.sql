-- 11-push-token-owner.sql 되돌리기. 이미 떼어 낸 토큰은 그 사람이 앱을 다시 열 때 등록된다.
begin;
drop trigger if exists profiles_release_push_token on public.profiles;
drop function if exists public.release_push_token();
commit;
