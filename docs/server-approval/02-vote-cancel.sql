-- 승인 요청안. 운영에 적용하지 않았다.
-- 참석 투표 취소: 자기 표를, 투표가 열려 있고 마감 전일 때만 지울 수 있다 (고치기 정책 votes_update_own 과 같은 조건).
-- 앞서 필요한 것: 20261218_security_rls. 대기 승격은 attendance_votes_record_promotion 트리거가 삭제에도 걸려 있어 그대로 된다.
-- 13 을 이미 적용했으면 이 파일 뒤에 13 을 한 번 더 실행한다. 안 하면 취소만 경기가 시작된 뒤에도 된다.
-- 되돌리기: 02-vote-cancel-rollback.sql
drop policy if exists "votes_delete_own" on attendance_votes;
create policy "votes_delete_own" on attendance_votes for delete using (exists (
  select 1 from matches m join team_members tm on tm.team_id = m.team_id
  where m.id = attendance_votes.match_id
    and tm.id = attendance_votes.team_member_id
    and tm.user_id = auth.uid()
    and m.status = 'open'
    and (m.vote_deadline is null or m.vote_deadline > now())
));
