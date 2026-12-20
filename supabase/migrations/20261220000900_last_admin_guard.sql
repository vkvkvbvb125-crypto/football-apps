-- 20261220000600_last_admin_guard.sql
-- 총무가 동시에 빠져도 "멤버는 있는데 총무 0명"인 팀이 생기지 않게 한다 (Codex 검수 높음).
--
-- 이전: delete_my_account() 안에서 "다른 총무가 있나"를 잠금 없이 확인 → 총무 A·B 가 동시에 계정을 지우면
--       서로 상대를 보고 둘 다 통과. 멤버 내보내기(team_members delete)·총무 해제(role update)는 앱 쪽 확인뿐.
-- 이후: team_members 의 총무 행이 지워지거나(내보내기·탈퇴·계정 삭제 cascade) 총무에서 내려갈 때마다
--       트리거가 팀 행을 FOR UPDATE 로 잠근 뒤 남은 총무 수를 다시 센다 → 같은 팀 변경은 한 줄로 서고,
--       뒤에 온 쪽은 앞쪽 커밋 결과를 보고 막힌다 (LAST_ADMIN:<팀이름>, 앱 AccountLinks 문구와 같은 형식).
--       경로와 상관없이 DB 에서 막으므로 앞으로 생길 탈퇴 RPC 도 그대로 적용된다.
--   - 삭제·팀 이동: 다른 멤버가 없으면(마지막 한 명) 막지 않는다. 팀째 삭제(teams delete cascade)도 막지 않는다.
--   - 강등(role 변경): 다른 총무가 없으면 혼자 남은 팀이라도 막는다 (Codex 재검수 높음: 단독 총무가 스스로 강등 → 총무 0명,
--     이후 초대 가입자는 전부 일반 멤버). 팀을 비우려면 강등 대신 탈퇴·삭제.
--   - 가입: 멤버 0명 팀(마지막 멤버가 빠진 팀)에 처음 들어오는 사람은 역할과 상관없이 총무가 된다
--     (초대코드로 일반 멤버만 있는 팀이 생기지 않게). 같은 팀 행 FOR UPDATE 로 빠짐·가입을 한 줄로 세운다.
-- delete_my_account(): 내 팀들을 id 순서로 먼저 잠가 두 계정이 여러 팀을 서로 다른 순서로 잠그는 교착을 줄이고,
--   총무 확인은 위 트리거에 맡긴다 (기존 잠금 없는 확인 제거).
--
-- 적용 순서: 20261220000100_account_deletion.sql 다음. 운영 DB 에는 아직 적용하지 않음.

create or replace function public.guard_last_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.team_id <> old.team_id) then
    perform 1 from teams where id = new.team_id for update;
    if not exists (select 1 from team_members where team_id = new.team_id and id <> new.id) then
      new.role := 'admin'; -- 빈 팀의 첫 멤버
    end if;
  end if;
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role is distinct from 'admin' or new.team_id <> old.team_id) then
    select name into v_name from teams where id = old.team_id for update;
    if found
       and not exists (select 1 from team_members where team_id = old.team_id and id <> old.id and role = 'admin')
       and (exists (select 1 from team_members where team_id = old.team_id and id <> old.id)
            or (tg_op = 'UPDATE' and new.team_id = old.team_id)) then -- 강등은 혼자여도 막는다
      raise exception 'LAST_ADMIN:%', v_name;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke execute on function public.guard_last_admin() from public, anon, authenticated;

drop trigger if exists team_members_guard_last_admin on team_members;
create trigger team_members_guard_last_admin
  before insert or delete or update of role, team_id on team_members
  for each row execute function public.guard_last_admin();

create or replace function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  -- 내 팀들을 한 번에 같은 순서로 잠근다. 총무 0명 방지는 team_members_guard_last_admin 트리거가 한다
  -- (다른 멤버가 있는 팀의 유일한 총무면 아래 auth.users 삭제 cascade 에서 LAST_ADMIN 으로 전체 롤백).
  perform 1 from teams
  where id in (select team_id from team_members where user_id = v_uid)
  order by id
  for update;

  -- 나 혼자인 팀은 남길 사람이 없으니 팀째 지운다 (경기·정산 등 cascade)
  delete from teams t
  where exists (select 1 from team_members me where me.team_id = t.id and me.user_id = v_uid)
    and not exists (select 1 from team_members o where o.team_id = t.id and o.user_id <> v_uid);

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
