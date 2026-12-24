-- 03-member-removal.sql 되돌리기. 앞으로 내보내는 멤버의 납부 행은 다시 함께 지워진다.
-- 이미 남긴 행은 이름이 적힌 행(guest_name)으로 그대로 둔다. former_user_id 칸도 지우지 않는다:
-- 지우면 그 사람이 나중에 계정을 삭제해도 이름과 금액이 팀에 남아 개인정보 안내와 어긋난다.
begin;
drop trigger if exists team_members_keep_shares on team_members;
drop function if exists public.keep_shares_of_removed_member();
commit;
