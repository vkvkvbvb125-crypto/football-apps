-- 02-vote-cancel.sql 되돌리기. 이미 취소한 투표는 돌아오지 않는다.
drop policy if exists "votes_delete_own" on attendance_votes;
