-- 20261220000700_promotion_push_state.sql
-- 대기자 승격 알림 발송 상태 (Codex 재검수 #06 이후 높음 1·중간 2).
--
-- 마이그레이션 호환: 20261220000500 은 처음 커밋(b02a9f5) 내용으로 되돌리고, 그 뒤 바뀐 것은 전부 이 파일이 맡는다.
--   20261220000500 을 어느 버전으로 적용한 DB(b02a9f5·512c0a0·9b59c2d)든 이 파일을 적용하면 같은 최종 상태가 된다
--   (add column if not exists, create or replace, 시그니처가 바뀐 함수는 drop if exists 뒤 생성).
--
-- 발송 상태 (행 단위):
--   claimed_at      = 처리 중 잠금(5분). 5분 넘게 남아 있으면 앞 실행이 멈춘 것 → 다시 가져간다.
--   push_started_at = 이 행의 Expo 요청을 보내기 직전에 찍는다(start_waitlist_push). 찍힌 뒤 결과를 모르면 푸시가 나갔을 수 있다.
--   attempts        = 푸시 요청 횟수(start 때 +1). 5회 넘으면 푸시 없이 알림함만.
-- claim 이 돌려주는 push:
--   true  = push_started_at 이 비어 있고 attempts < 5 → 보낸다
--           (처음 가져감·티켓 실패로 되돌림·Edge 가 이 행의 요청 전에 멈춤 — 중간 2: 아직 시도 안 한 건은 푸시가 생략되지 않는다)
--   false = 요청을 보낸 뒤 결과를 기록하지 못한 건 → 중복 푸시 대신 알림함만 확정
-- finish_waitlist_promotions(done, retry):
--   retry 는 claimed_at·push_started_at 을 비워 다음 실행이 다시 보낸다. done 은 notified_at + 알림함 저장(한 트랜잭션).
--   Edge 는 티켓 실패분을 Expo 응답 직후 finish(빈 배열, 실패분) 으로 따로 되돌리고, 성공분 확정은 마지막에 따로 부른다
--   → 성공분 확정(알림함 저장)이 실패해도 실패분 재시도는 이미 되돌려져 있다 (높음 1).
--
-- 적용 순서: 20261220000600 다음. 이 파일 → notify-promotion 배포.
-- 운영 DB 에는 아직 적용하지 않음.

alter table waitlist_promotions add column if not exists claimed_at timestamptz;
alter table waitlist_promotions add column if not exists attempts int not null default 0;
alter table waitlist_promotions add column if not exists push_started_at timestamptz;

-- 본인 투표의 match_id·team_member_id 변경 금지: 다른 경기로 옮기면 updated_at 이 그대로라 새 경기 대기열 앞에 끼고,
-- 원래 경기에서는 status 변경이 아니라 승격 기록 트리거도 안 돈다. 바꾸려면 삭제 후 새로 투표.
create or replace function public.forbid_vote_move()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.match_id <> old.match_id or new.team_member_id <> old.team_member_id then
    raise exception 'VOTE_MOVE_FORBIDDEN';
  end if;
  return new;
end;
$$;

drop trigger if exists attendance_votes_forbid_move on attendance_votes;
create trigger attendance_votes_forbid_move
  before update of match_id, team_member_id on attendance_votes
  for each row execute function public.forbid_vote_move();

-- 알림 문구는 서버 한 곳에서 만든다(푸시·알림함 같은 문구)
create or replace function public.promotion_message(p_match_id uuid, out title text, out body text)
language sql
stable
set search_path = public
as $$
  select t.name || ' 참석 확정',
         to_char(m.match_date at time zone 'Asia/Seoul', 'FMMM"월" FMDD"일"') || ' 경기 대기에서 참석으로 확정됐어요'
  from matches m join teams t on t.id = m.team_id
  where m.id = p_match_id;
$$;

revoke execute on function public.promotion_message(uuid) from public, anon, authenticated;

-- p_team_id null = 모든 팀(예약 실행 20261220000600). 그 팀의 아직 안 보낸 기록 중 "지금도 같은 참석 투표로 정원 안"이고
-- 다른 호출이 처리 중(claimed_at 5분 안)이 아닌 것만 claimed_at 을 찍고 돌려준다. 동시 호출은 UPDATE 재검사로 한쪽만 가져간다.
drop function if exists public.claim_waitlist_promotions(uuid);
create function public.claim_waitlist_promotions(p_team_id uuid default null)
returns table (id uuid, match_id uuid, team_id uuid, user_id uuid, push_token text, push boolean, title text, body text)
language sql
security definer
set search_path = public
as $$
  with confirmed as (
    select match_id, team_member_id, updated_at
    from (
      select v.match_id, v.team_member_id, v.updated_at, m.capacity,
             row_number() over (partition by v.match_id order by v.updated_at, v.team_member_id) as rn
      from attendance_votes v
      join matches m on m.id = v.match_id
      where (p_team_id is null or m.team_id = p_team_id) and v.status = 'attend'
    ) ranked
    where rn <= capacity
  ), claimed as (
    update waitlist_promotions p
    set claimed_at = now()
    from confirmed c
    where p.match_id = c.match_id
      and p.notified_at is null
      and (p.claimed_at is null or p.claimed_at < now() - interval '5 minutes')
      and p.team_member_id = c.team_member_id
      and p.vote_at = c.updated_at
    returning p.id, p.match_id, p.team_member_id, (p.push_started_at is null and p.attempts < 5) as push
  )
  select claimed.id, claimed.match_id, tm.team_id, tm.user_id, pr.push_token, claimed.push, msg.title, msg.body
  from claimed
  join team_members tm on tm.id = claimed.team_member_id
  left join profiles pr on pr.id = tm.user_id
  cross join lateral promotion_message(claimed.match_id) msg;
$$;

revoke execute on function public.claim_waitlist_promotions(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist_promotions(uuid) to service_role;

-- Expo 요청 직전(요청 묶음마다) 호출. 이게 실패하면 Edge 는 그 묶음을 보내지 않는다.
create or replace function public.start_waitlist_push(p_ids uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  update waitlist_promotions
  set push_started_at = now(), attempts = attempts + 1
  where id = any (p_ids) and notified_at is null;
$$;

revoke execute on function public.start_waitlist_push(uuid[]) from public, anon, authenticated;
grant execute on function public.start_waitlist_push(uuid[]) to service_role;

drop function if exists public.finish_waitlist_promotions(uuid[], boolean);
drop function if exists public.finish_waitlist_promotions(uuid[], uuid[]);
create function public.finish_waitlist_promotions(p_done uuid[], p_retry uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  with done as (
    update waitlist_promotions
    set notified_at = now(), claimed_at = null
    where id = any (p_done) and notified_at is null
    returning match_id, team_member_id
  )
  insert into notifications (team_id, user_id, title, body)
  select tm.team_id, tm.user_id, msg.title, msg.body
  from done
  join team_members tm on tm.id = done.team_member_id
  cross join lateral promotion_message(done.match_id) msg;

  update waitlist_promotions
  set claimed_at = null, push_started_at = null
  where id = any (p_retry) and notified_at is null;
$$;

revoke execute on function public.finish_waitlist_promotions(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.finish_waitlist_promotions(uuid[], uuid[]) to service_role;
