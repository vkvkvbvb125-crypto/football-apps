-- 20261221000100_account_deletion_handover.sql
-- 총무 계정 삭제 시 팀 처리 (CEO 결정 2026-12-21): 다른 운영진에게 넘기고, 운영진이 없으면 팀을 삭제한다.
-- 20261220000100 의 임시 가드(LAST_ADMIN 이면 계정 삭제 차단)를 계정 삭제 경로에서만 대체한다.
--
-- 역할: team_members.role 은 'admin'(총무)·'member' 둘뿐이고 총무는 여러 명일 수 있다. 별도 "운영진" 역할은 없으므로
--   남은 다른 총무 = 운영진으로 본다. 이미 총무라 역할을 바꿀 것은 없고 팀이 그대로 남는다.
--   이어받는 사람(heir) = 가장 먼저 가입한 다른 총무 (joined_at, 같으면 team_members.id). 일반 멤버에게는 넘기지 않는다.
--   teams.created_by 는 읽는 곳이 없는 "만든 사람" 기록이라 넘겨 적지 않고 FK(on delete set null)로 비운다.
--
-- account_deletion_plan(): 내가 지금 계정을 지우면 팀마다 어떻게 되는지. 확인 화면과 삭제가 같은 함수를 쓴다.
-- delete_my_account(p_plan): 화면이 보여 준 계획을 그대로 돌려받아, 잠근 뒤 다시 계산한 계획과 다르면
--   PLAN_CHANGED 로 아무것도 지우지 않는다 (화면을 본 뒤 총무가 바뀐 경우). p_plan 은 비교에만 쓰므로
--   다른 팀 id 를 넣어도 그 팀에는 아무 일도 없다. 인자 없는 예전 함수는 지운다: 예전 앱은 "팀이 삭제된다"는
--   안내를 하지 않으므로 조용히 지우는 대신 실패해야 한다.
--
-- 팀 탈퇴·내보내기·총무 해제의 마지막 총무 보호(guard_last_admin 트리거, 20261220000900)는 그대로다.
-- 적용 순서: 20261220000900 다음. 이 파일 → 앱. 운영 DB 에는 아직 적용하지 않음.

create or replace function public.account_deletion_plan()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(
    case when h.user_id is null
      then jsonb_build_object('team_id', t.id, 'team_name', t.name, 'action', 'delete', 'other_members', c.members)
      else jsonb_build_object('team_id', t.id, 'team_name', t.name, 'action', 'handover', 'other_admins', c.admins,
                              'heir_id', h.user_id, 'heir_name', h.display_name)
    end order by t.name, t.id), '[]'::jsonb)
  from team_members me
  join teams t on t.id = me.team_id
  cross join lateral (
    select count(*) as members, count(*) filter (where o.role = 'admin') as admins
    from team_members o where o.team_id = me.team_id and o.user_id <> me.user_id
  ) c
  left join lateral (
    select o.user_id, p.display_name
    from team_members o join profiles p on p.id = o.user_id
    where o.team_id = me.team_id and o.user_id <> me.user_id and o.role = 'admin'
    order by o.joined_at, o.id
    limit 1
  ) h on true
  where me.user_id = auth.uid()
    and (me.role = 'admin' or c.members = 0); -- 혼자 남은 팀은 역할과 상관없이 팀째 삭제 (기존 동작)
$$;

revoke execute on function public.account_deletion_plan() from public, anon;
grant execute on function public.account_deletion_plan() to authenticated;

drop function if exists public.delete_my_account();

create function public.delete_my_account(p_plan jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_plan jsonb;
  v_doomed uuid[];
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  -- 잠금 순서: 내 프로필 → 멤버 행 → 팀 행. 역할 변경·내보내기도 멤버 행 → 팀 행(트리거) 순서라 서로 엇갈리지 않는다.
  -- 1) 프로필: 다른 기기에서 동시에 팀을 만들거나 가입하는 것(profiles FK)을 막는다
  perform 1 from profiles where id = v_uid for update;
  -- 2) 내 팀들의 모든 멤버 행: 총무 임명·해제·내보내기를 막는다 (투표 등 FK 참조는 막지 않는다)
  perform 1 from team_members
  where team_id in (select team_id from team_members where user_id = v_uid)
  order by id for no key update;
  -- 3) 팀 행: 초대 가입(트리거가 팀 행을 잠근다)을 막는다
  perform 1 from teams
  where created_by = v_uid or id in (select team_id from team_members where user_id = v_uid)
  order by id for update;
  -- 4) 2)와 3) 사이에 가입한 멤버 행까지. 이제 새 멤버는 들어올 수 없다
  perform 1 from team_members
  where team_id in (select team_id from team_members where user_id = v_uid)
  order by id for no key update;

  v_plan := account_deletion_plan();
  if v_plan is distinct from p_plan then
    raise exception 'PLAN_CHANGED';
  end if;

  select coalesce(array_agg((e->>'team_id')::uuid), '{}') into v_doomed
  from jsonb_array_elements(v_plan) e where e->>'action' = 'delete';
  delete from teams where id = any (v_doomed); -- 경기·정산 등 팀 데이터는 on delete cascade

  delete from auth.users where id = v_uid; -- profiles → team_members → 내 투표·정산 몫 등 cascade
end;
$$;

revoke execute on function public.delete_my_account(jsonb) from public, anon;
grant execute on function public.delete_my_account(jsonb) to authenticated;
