-- 계정 삭제 (스토어 정책: 앱 안에서 계정과 데이터 삭제)
-- 운영 DB 미적용. 적용은 CEO 확인 후.
--
-- 1) 작성자 FK가 "삭제 불가(no action)"라 글·경기를 만든 사람은 지울 수 없었다 → on delete set null.
--    기록(경기·공지·투표)은 팀 것이라 남기고 작성자만 비운다.
-- 2) delete_my_account(): 본인 auth.users 행 삭제 → profiles → team_members → 투표·정산 분담 등 cascade.

alter table teams alter column created_by drop not null;
alter table teams drop constraint if exists teams_created_by_fkey;
alter table teams add constraint teams_created_by_fkey
  foreign key (created_by) references profiles (id) on delete set null;

alter table matches alter column created_by drop not null;
alter table matches drop constraint if exists matches_created_by_fkey;
alter table matches add constraint matches_created_by_fkey
  foreign key (created_by) references team_members (id) on delete set null;

alter table announcements alter column author_id drop not null;
alter table announcements drop constraint if exists announcements_author_id_fkey;
alter table announcements add constraint announcements_author_id_fkey
  foreign key (author_id) references team_members (id) on delete set null;

alter table polls alter column author_id drop not null;
alter table polls drop constraint if exists polls_author_id_fkey;
alter table polls add constraint polls_author_id_fkey
  foreign key (author_id) references team_members (id) on delete set null;

create or replace function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_blocked text;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  -- ⚠ 임시 가드 (CEO 결정 대기: 계정 삭제 시 총무 팀 처리)
  -- 다른 멤버가 있는 팀의 "유일한 총무"면 삭제를 막는다. 먼저 다른 멤버를 총무로 임명해야 한다.
  select t.name into v_blocked
  from team_members me
  join teams t on t.id = me.team_id
  where me.user_id = v_uid and me.role = 'admin'
    and not exists (select 1 from team_members o
                    where o.team_id = me.team_id and o.user_id <> v_uid and o.role = 'admin')
    and exists (select 1 from team_members o
                where o.team_id = me.team_id and o.user_id <> v_uid)
  limit 1;
  if v_blocked is not null then
    raise exception 'LAST_ADMIN:%', v_blocked;
  end if;

  -- 나 혼자인 팀은 남길 사람이 없으니 팀째 지운다 (경기·정산 등 cascade)
  delete from teams t
  where exists (select 1 from team_members me where me.team_id = t.id and me.user_id = v_uid)
    and not exists (select 1 from team_members o where o.team_id = t.id and o.user_id <> v_uid);

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
