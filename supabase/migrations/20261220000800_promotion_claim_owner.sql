-- 20261220000800_promotion_claim_owner.sql
-- 대기자 승격 알림 수거 소유권 (Codex 재검수 #06 중간).
--
-- 문제: 발송 작업 A 가 5분(claimed_at 잠금)을 넘기면 작업 B 가 같은 건을 다시 수거한다.
--   그 뒤 A 가 start·finish 를 부르면 id 만 보고 처리해 B 와 함께 푸시(중복)하거나 B 의 잠금을 풀어 버린다.
-- 고침: claim 호출마다 새 claim_id 를 행에 찍어 돌려주고, start·finish 는 그 claim_id 를 가진 행만 처리한다.
--   다시 수거되면 claim_id 가 바뀌므로 앞 작업 A 의 start 는 아무 행도 돌려주지 않고(→ 푸시 안 함),
--   finish(확정·되돌리기)도 아무것도 바꾸지 않는다. 잠금이 만료됐어도 아직 아무도 다시 가져가지 않았다면 A 가 계속 소유한다.
--
-- 마이그레이션 호환: 20261220000700 까지 어느 버전을 적용한 DB 든 이 파일을 적용하면 같은 최종 상태
--   (add column if not exists, 시그니처가 바뀐 함수는 예전 것을 drop if exists 뒤 생성).
-- 적용 순서: 20261220000700 다음. 이 파일 → notify-promotion 배포(이 파일과 같은 커밋의 deliver.ts).
-- 운영 DB 에는 아직 적용하지 않음.

alter table waitlist_promotions add column if not exists claim_id uuid;

drop function if exists public.claim_waitlist_promotions(uuid);
create function public.claim_waitlist_promotions(p_team_id uuid default null)
returns table (id uuid, claim_id uuid, match_id uuid, team_id uuid, user_id uuid, push_token text, push boolean, title text, body text)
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
  ), tok as (
    select gen_random_uuid() as claim_id -- 이 호출의 소유권 표시(호출당 하나)
  ), claimed as (
    update waitlist_promotions p
    set claimed_at = now(), claim_id = tok.claim_id
    from confirmed c, tok
    where p.match_id = c.match_id
      and p.notified_at is null
      and (p.claimed_at is null or p.claimed_at < now() - interval '5 minutes')
      and p.team_member_id = c.team_member_id
      and p.vote_at = c.updated_at
    returning p.id, p.claim_id, p.match_id, p.team_member_id, (p.push_started_at is null and p.attempts < 5) as push
  )
  select claimed.id, claimed.claim_id, claimed.match_id, tm.team_id, tm.user_id, pr.push_token, claimed.push, msg.title, msg.body
  from claimed
  join team_members tm on tm.id = claimed.team_member_id
  left join profiles pr on pr.id = tm.user_id
  cross join lateral promotion_message(claimed.match_id) msg;
$$;

revoke execute on function public.claim_waitlist_promotions(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist_promotions(uuid) to service_role;

-- Expo 요청 직전 호출. 아직 이 claim 이 소유한 행만 표시하고 그 id 를 돌려준다 → Edge 는 돌려받은 행에만 푸시한다.
drop function if exists public.start_waitlist_push(uuid[]);
drop function if exists public.start_waitlist_push(uuid, uuid[]);
create function public.start_waitlist_push(p_claim_id uuid, p_ids uuid[])
returns table (id uuid)
language sql
security definer
set search_path = public
as $$
  update waitlist_promotions p
  set push_started_at = now(), attempts = p.attempts + 1
  where p.id = any (p_ids) and p.claim_id = p_claim_id and p.notified_at is null
  returning p.id;
$$;

revoke execute on function public.start_waitlist_push(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.start_waitlist_push(uuid, uuid[]) to service_role;

-- 확정·되돌리기도 이 claim 이 소유한 행만. 소유권을 잃은 행은 건드리지 않는다(새 소유자가 처리).
drop function if exists public.finish_waitlist_promotions(uuid[], boolean);
drop function if exists public.finish_waitlist_promotions(uuid[], uuid[]);
drop function if exists public.finish_waitlist_promotions(uuid, uuid[], uuid[]);
create function public.finish_waitlist_promotions(p_claim_id uuid, p_done uuid[], p_retry uuid[])
returns void
language sql
security definer
set search_path = public
as $$
  with done as (
    update waitlist_promotions
    set notified_at = now(), claimed_at = null, claim_id = null
    where id = any (p_done) and claim_id = p_claim_id and notified_at is null
    returning match_id, team_member_id
  )
  insert into notifications (team_id, user_id, title, body)
  select tm.team_id, tm.user_id, msg.title, msg.body
  from done
  join team_members tm on tm.id = done.team_member_id
  cross join lateral promotion_message(done.match_id) msg;

  update waitlist_promotions
  set claimed_at = null, push_started_at = null, claim_id = null
  where id = any (p_retry) and claim_id = p_claim_id and notified_at is null;
$$;

revoke execute on function public.finish_waitlist_promotions(uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.finish_waitlist_promotions(uuid, uuid[], uuid[]) to service_role;
