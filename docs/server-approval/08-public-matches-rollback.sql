-- 08-public-matches.sql 되돌리기. 공개 경기, 신청(하루 횟수 포함), 관심, 채팅, 신고, 차단 기록이 모두 지워진다. 팀과 팀 경기는 그대로다. 여러 번 실행해도 결과가 같다.
-- 신고 기록이 필요하면 먼저 open_match_reports 를 따로 받아 둔다.
begin;
set local lock_timeout = '5s';
drop table if exists open_match_reports, open_match_messages, open_match_likes, open_match_applies, open_match_people, open_matches, user_blocks, banned_words cascade;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname in ('om_check_text', 'om_blocked', 'om_count', 'om_promote', 'om_person_gone', 'om_in_chat', 'om_can_see', 'om_day', 'open_match_list', 'open_match_people_list', 'join_open_match', 'leave_open_match', 'like_open_match', 'publish_open_match', 'set_open_match_status', 'decide_open_match', 'open_match_chat', 'send_open_match_message', 'report_open_match', 'block_open_match_person')) loop
    execute format('drop function if exists %s', f.sig);
  end loop;
end $$;
commit;

notify pgrst, 'reload schema';
