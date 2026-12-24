-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 멤버를 내보내도 정산 기록(금액·납부 상태·합계)이 남게 한다. 설명·지워지는 것 표: 03-member-removal.md
-- 앞서 필요한 것: 20260727_kickday_redesign, 20261220000900_last_admin_guard. 01 과는 순서 무관. 여러 번 실행해도 결과가 같다.
-- 점검: node scripts/check-member-removal.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

-- 내보낸 사람의 계정. 팀 기록에서 이 사람의 몫을 찾아 계정 삭제 때 함께 지우기 위한 것 (이름은 guest_name 에 남긴다)
alter table settlement_shares add column if not exists former_user_id uuid references profiles (id) on delete cascade;
create index if not exists settlement_shares_former_user_idx on settlement_shares (former_user_id) where former_user_id is not null;

create or replace function public.keep_shares_of_removed_member()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  -- 계정 삭제면 프로필이, 팀 삭제면 팀이 먼저 지워진 뒤라 여기서 보이지 않는다 → 아무것도 안 하고 지금처럼 함께 지워지게 둔다
  -- (개인정보 안내 3: 회원의 정산 몫은 탈퇴 시 함께 삭제)
  if exists (select 1 from teams where id = old.team_id) then
    update settlement_shares x
      set team_member_id = null,
          former_user_id = old.user_id,
          guest_name = coalesce(nullif(btrim(p.display_name), ''), '나간 멤버')
      from profiles p
      where p.id = old.user_id and x.team_member_id = old.id;
  end if;
  return old;
end;
$$;
revoke execute on function public.keep_shares_of_removed_member() from public, anon, authenticated;

-- 누구의 몫인지(멤버·이름·계정 번호)는 서버 함수만 적는다: 정산 만들기(create_settlement)와 위의 내보내기.
-- 막지 않으면 팀장이 남의 계정 번호를 적어 두어 그 사람이 계정을 지울 때 이 팀의 기록이 함께 지워지게 하거나,
-- 계정 번호를 비워 탈퇴 뒤에도 이름이 남게 할 수 있다. RLS 는 행만 막으므로 칸은 트리거로 막는다 (20261218 의 자기 행 보호와 같은 방식).
create or replace function public.guard_share_owner()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- security invoker 라 current_user 는 부른 역할이다. 서버 함수(definer) 안에서는 주인 역할이라 걸리지 않는다
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.former_user_id is not null or (new.team_member_id is not null and new.guest_name is not null) then
      raise exception '내보낸 사람의 기록은 직접 적을 수 없어요.' using errcode = '42501';
    end if;
  elsif (new.former_user_id, new.guest_name, new.team_member_id) is distinct from (old.former_user_id, old.guest_name, old.team_member_id) then
    raise exception '누구의 몫인지는 바꿀 수 없어요.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists settlement_shares_guard_owner on settlement_shares;
create trigger settlement_shares_guard_owner before insert or update on settlement_shares
  for each row execute function public.guard_share_owner();

-- 멤버 행의 주인을 바꿔도 같은 일이 된다 (남의 계정으로 바꿔 두고 내보내면 남의 이름과 번호가 적힌다). 04 도 막지만 03 만 적용할 수도 있다
create or replace function public.guard_member_identity()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user in ('authenticated', 'anon') and (new.id, new.user_id, new.team_id) is distinct from (old.id, old.user_id, old.team_id) then
    raise exception '멤버의 계정과 팀은 바꿀 수 없어요.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists team_members_guard_identity on team_members;
create trigger team_members_guard_identity before update on team_members
  for each row execute function public.guard_member_identity();

drop trigger if exists team_members_keep_shares on team_members;
create trigger team_members_keep_shares before delete on team_members
  for each row execute function public.keep_shares_of_removed_member();

commit;

notify pgrst, 'reload schema';
