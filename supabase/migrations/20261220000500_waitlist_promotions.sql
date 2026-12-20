-- 20261220000500_waitlist_promotions.sql
-- 대기자 승격 알림을 서버 기록으로만 보낸다 (Codex 검수 높음: 클라이언트가 임의 대상에게 승격 알림 가능).
--
-- 1) 정원 안 참석자가 참석을 취소(attend → absent/undecided, 또는 투표 행 삭제)하면 트리거가
--    그 순간 정원 안으로 들어온 사람을 waitlist_promotions 에 남긴다.
--    - 같은 경기 취소는 advisory lock 으로 한 줄로 세운다: 두 사람이 동시에 취소해도 둘째는 첫째 결과를 보고 계산
--      (잠금 없이 READ COMMITTED 면 둘 다 같은 대기 1번을 승격자로 보고 대기 2번 승격이 빠진다)
--    - 순서는 앱 resolveCapacity 와 같다: updated_at, team_member_id 오름차순 앞에서 capacity 명
-- 2) vote_at = 승격된 사람의 참석 투표 시각(updated_at). 같은 승격은 (경기, 멤버, vote_at) 유일 제약으로 한 번만 기록.
--    그 사람이 취소 후 다시 참석하면 updated_at 이 바뀌므로(20261219000100 트리거) 새 승격으로 따로 기록된다.
-- 3) claim_waitlist_promotions(team): Edge Function(service role)만 호출. 그 팀의 아직 안 보낸 기록 중
--    "지금도 같은 참석 투표로 정원 안"이고 다른 호출이 처리 중(claimed_at 5분 안)이 아닌 것만 claimed_at 을 찍고 돌려준다.
--    동시에 두 번 불러도 같은 행은 한쪽만 가져간다(UPDATE 가 claimed_at 조건을 다시 검사).
--    그 사이 취소한 사람은 투표가 바뀌어 매칭되지 않으므로 보내지 않는다.
--    발송 뒤 finish_waitlist_promotions(done, retry): done 은 notified_at 확정 + 앱 알림함 저장(한 트랜잭션),
--    retry(푸시 티켓 error 등)는 claimed_at 을 비워 다음 실행이 그 대상만 다시 보낸다 (재검수 #06 1·3).
--    Edge 가 확정 전에 죽거나 finish 가 실패하면 5분 뒤 다시 가져가되 푸시는 생략하고 알림함만 확정한다
--    (푸시가 이미 나갔을 수 있으므로 중복 푸시 대신 at-most-once, 재검수 #06 4). 푸시 시도는 5회까지.
--    계정 삭제·내보내기 cascade 로 생긴 승격(Edge 호출 없음)은 20261220000600 의 매분 예약 실행이 전체 팀에서 수거한다.
-- 4) 본인 투표의 match_id·team_member_id 변경 금지 (Codex 재검수 중간): 투표 행을 다른 경기로 옮기면
--    updated_at 이 그대로라 새 경기 대기열 앞에 끼고, 원래 경기에서는 status 변경이 아니라 승격 기록 트리거도 안 돈다.
--    바꾸려면 삭제 후 새로 투표.
--
-- 적용 순서: 20261219000100_vote_order_realtime.sql 다음. 이 파일 → notify-promotion 배포 → 앱.
-- 운영 DB 에는 아직 적용하지 않음.

create table if not exists waitlist_promotions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches (id) on delete cascade,
  team_member_id uuid not null references team_members (id) on delete cascade,
  vote_at timestamptz not null,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  claimed_at timestamptz,
  unique (match_id, team_member_id, vote_at)
);

-- 정책 없음: 앱(anon/authenticated)은 읽기·쓰기 불가. 트리거(security definer)와 service role 만 쓴다.
alter table waitlist_promotions enable row level security;
revoke all on waitlist_promotions from anon, authenticated;

create or replace function public.record_waitlist_promotion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cap int;
  v_ahead int;
  v_member uuid;
  v_vote_at timestamptz;
begin
  if old.status <> 'attend' or (tg_op = 'UPDATE' and new.status = 'attend') then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('waitlist:' || old.match_id::text, 0));

  select capacity into v_cap from matches where id = old.match_id;
  if not found then
    return null; -- 경기 삭제로 투표가 함께 지워지는 중
  end if;

  -- 빠진 사람 앞에 있던 참석자 수. capacity 이상이면 빠진 사람은 대기자였다 → 승격 없음
  select count(*) into v_ahead
  from attendance_votes
  where match_id = old.match_id and status = 'attend'
    and (updated_at, team_member_id) < (old.updated_at, old.team_member_id);
  if v_ahead >= v_cap then
    return null;
  end if;

  -- 빠진 뒤 정원 마지막 자리(capacity 번째)에 들어온 사람
  select team_member_id, updated_at into v_member, v_vote_at
  from attendance_votes
  where match_id = old.match_id and status = 'attend'
  order by updated_at, team_member_id
  offset v_cap - 1
  limit 1;
  if v_member is null then
    return null; -- 대기자 없음
  end if;

  insert into waitlist_promotions (match_id, team_member_id, vote_at)
  values (old.match_id, v_member, v_vote_at)
  on conflict do nothing;
  return null;
end;
$$;

revoke execute on function public.record_waitlist_promotion() from public, anon, authenticated;

drop trigger if exists attendance_votes_record_promotion on attendance_votes;
create trigger attendance_votes_record_promotion
  after update of status or delete on attendance_votes
  for each row execute function public.record_waitlist_promotion();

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

-- 재검수 #06: attempts = claim 횟수(푸시 재시도 상한용). 이미 이 파일을 적용한 개발 DB 를 위해 add column if not exists.
alter table waitlist_promotions add column if not exists attempts int not null default 0;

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

-- p_team_id null = 모든 팀(예약 실행 20261220000600). 돌려주는 push:
--   true  = 처음 가져갔거나 finish 가 재시도로 되돌린 건(claimed_at 이 비어 있던 건)이고 시도 5회 이하 → 푸시 보냄
--   false = 앞 실행이 확정 전에 멈춘 건(claimed_at 이 5분 넘게 남아 있음: 푸시가 나갔는지 모름) 또는 시도 5회 초과
--           → 중복 푸시 대신 푸시 없이 알림함만 확정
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
    set claimed_at = now(), attempts = p.attempts + 1
    from confirmed c, waitlist_promotions prev -- prev = 갱신 전 행 (claimed_at 이 남아 있었는지 보려고)
    where prev.id = p.id
      and p.match_id = c.match_id
      and p.notified_at is null
      and (p.claimed_at is null or p.claimed_at < now() - interval '5 minutes')
      and p.team_member_id = c.team_member_id
      and p.vote_at = c.updated_at
    returning p.id, p.match_id, p.team_member_id, (prev.claimed_at is null and p.attempts <= 5) as push
  )
  select claimed.id, claimed.match_id, tm.team_id, tm.user_id, pr.push_token, claimed.push, msg.title, msg.body
  from claimed
  join team_members tm on tm.id = claimed.team_member_id
  left join profiles pr on pr.id = tm.user_id
  cross join lateral promotion_message(claimed.match_id) msg;
$$;

revoke execute on function public.claim_waitlist_promotions(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist_promotions(uuid) to service_role;

-- p_done: 발송 확정(푸시 성공·토큰 없음·푸시 생략). notified_at 과 앱 알림함(notifications) 저장을 한 트랜잭션으로 →
--   알림함 저장이 실패하면 확정도 안 되고, 행은 claimed_at 이 남아 5분 뒤 push=false 로 다시 수거돼 알림함만 다시 저장된다.
-- p_retry: 푸시 실패 → claimed_at 을 비워 다음 실행이 다시 보낸다.
-- 이 RPC 자체가 실패하면(Edge 는 error 를 확인해 500) 역시 claimed_at 이 남아 5분 뒤 push=false 로 수거 → 중복 푸시 없음.
drop function if exists public.finish_waitlist_promotions(uuid[], boolean);
create or replace function public.finish_waitlist_promotions(p_done uuid[], p_retry uuid[])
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
  set claimed_at = null
  where id = any (p_retry) and notified_at is null;
$$;

revoke execute on function public.finish_waitlist_promotions(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.finish_waitlist_promotions(uuid[], uuid[]) to service_role;
