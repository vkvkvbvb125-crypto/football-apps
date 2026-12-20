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
-- 3) claim_waitlist_promotions(match): Edge Function(service role)만 호출. 아직 안 보낸 기록 중
--    "지금도 같은 참석 투표로 정원 안"인 것만 notified_at 을 찍고 user_id 를 돌려준다.
--    동시에 두 번 불러도 같은 행은 한쪽만 가져간다(UPDATE ... notified_at is null 재검사).
--    그 사이 취소한 사람은 투표가 바뀌어 매칭되지 않으므로 보내지 않는다.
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

create or replace function public.claim_waitlist_promotions(p_match_id uuid)
returns table (user_id uuid)
language sql
security definer
set search_path = public
as $$
  with confirmed as (
    select v.team_member_id, v.updated_at
    from attendance_votes v
    where v.match_id = p_match_id and v.status = 'attend'
    order by v.updated_at, v.team_member_id
    limit (select capacity from matches where id = p_match_id)
  ), claimed as (
    update waitlist_promotions p
    set notified_at = now()
    from confirmed c
    where p.match_id = p_match_id
      and p.notified_at is null
      and p.team_member_id = c.team_member_id
      and p.vote_at = c.updated_at
    returning p.team_member_id
  )
  select tm.user_id from claimed join team_members tm on tm.id = claimed.team_member_id;
$$;

revoke execute on function public.claim_waitlist_promotions(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist_promotions(uuid) to service_role;
