-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 정산 계좌와 남의 납부 상태를 서버에서 막는다. 설명·권한표·적용 순서: 01-settlement-privacy.md
-- 앞서 필요한 것: 20260727_kickday_redesign, 20261218_security_rls. 여러 번 실행해도 결과가 같다.
-- 점검: node scripts/check-settlement-privacy.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s'; -- 오래 걸리는 저장 뒤에 줄 서서 모두를 막지 않게. 걸리면 아무것도 바뀌지 않으니 다시 실행한다

-- 옮기는 동안 새 계좌가 끼어들지 않게 쓰기만 잠깐 막는다 (읽기는 된다)
lock table settlements, team_settings in share row exclusive mode;

-- 1. 계좌만 따로 둔다. 행 단위로 막으려면 다른 정보와 같은 행에 있으면 안 된다.
create table if not exists settlement_accounts (
  -- 정산 행을 넣기 직전(before insert)에 계좌를 먼저 적으므로 외래 키는 커밋 때 확인한다
  settlement_id uuid primary key references settlements (id) on delete cascade deferrable initially deferred,
  bank_name text,
  account_no text,
  account_holder text
);
create table if not exists team_accounts (
  team_id uuid primary key references teams (id) on delete cascade deferrable initially deferred,
  bank_name text,
  account_no text,
  account_holder text
);
alter table settlement_accounts enable row level security;
alter table team_accounts enable row level security;
-- 직접 쓰는 길은 없다. 쓰기는 아래 트리거로만 들어온다
revoke all on settlement_accounts, team_accounts from public, anon, authenticated;
grant select on settlement_accounts, team_accounts to authenticated;

drop policy if exists "settlement_accounts_select" on settlement_accounts;
create policy "settlement_accounts_select" on settlement_accounts for select using (exists (
  select 1 from settlements s
  where s.id = settlement_accounts.settlement_id
    and (
      is_team_admin(s.team_id)
      or (s.status = 'open' and exists (
        select 1 from settlement_shares x join team_members tm on tm.id = x.team_member_id
        where x.settlement_id = s.id and tm.team_id = s.team_id and tm.user_id = auth.uid() and not x.exempt
      ))
    )
));
drop policy if exists "team_accounts_select" on team_accounts;
create policy "team_accounts_select" on team_accounts for select using (is_team_admin(team_id));

-- 2. 이미 있는 계좌를 옮기고 원래 칸을 비운다.
--    다시 실행할 때 원래 칸에 값이 있으면 트리거가 없던 사이에 쓴 더 새로운 값이다 — 버리지 않고 덮어쓴다
insert into settlement_accounts (settlement_id, bank_name, account_no, account_holder)
  select id, bank_name, account_no, account_holder from settlements
  where coalesce(bank_name, account_no, account_holder) is not null
  on conflict (settlement_id) do update set bank_name = excluded.bank_name, account_no = excluded.account_no, account_holder = excluded.account_holder;
insert into team_accounts (team_id, bank_name, account_no, account_holder)
  select team_id, bank_name, account_no, account_holder from team_settings
  where coalesce(bank_name, account_no, account_holder) is not null
  on conflict (team_id) do update set bank_name = excluded.bank_name, account_no = excluded.account_no, account_holder = excluded.account_holder;
update settlements set bank_name = null, account_no = null, account_holder = null
  where coalesce(bank_name, account_no, account_holder) is not null;
update team_settings set bank_name = null, account_no = null, account_holder = null
  where coalesce(bank_name, account_no, account_holder) is not null;

-- 3. 앞으로 원래 칸에 쓰는 계좌도 저장되기 전에 새 표로 돌린다.
--    앱·create_settlement 를 고치지 않아도 되고, 저장된 적이 없으니 실시간 알림(postgres_changes)에도 실리지 않는다.
--    쓰는 사람의 권한은 원래 표의 정책이 확인한다 — 거부되면 문장 전체가 취소돼 새 표에도 남지 않는다.
create or replace function public.stash_settlement_account()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(new.bank_name, new.account_no, new.account_holder) is not null then
    -- 이미 있는 정산 id 로 insert ... on conflict do nothing 을 보내면 행은 안 들어가도 이 트리거는 돈다.
    -- 막지 않으면 다른 팀 팀장이 남의 정산 계좌를 자기 계좌로 바꿔 놓을 수 있다. (고치기는 update 로만, 원래 표의 정책이 확인한다)
    if tg_op = 'INSERT' and exists (select 1 from settlements where id = new.id) then
      raise exception '이미 있는 정산이에요.' using errcode = '42501';
    end if;
    insert into settlement_accounts as a values (new.id, new.bank_name, new.account_no, new.account_holder)
    on conflict (settlement_id) do update set
      bank_name = coalesce(excluded.bank_name, a.bank_name),
      account_no = coalesce(excluded.account_no, a.account_no),
      account_holder = coalesce(excluded.account_holder, a.account_holder);
    new.bank_name := null; new.account_no := null; new.account_holder := null;
  end if;
  return new;
end;
$$;
-- 빈 값은 무시한다: 옛 앱은 계좌가 빈 것으로 읽으므로, 다른 설정만 저장해도 계좌를 지우게 된다
create or replace function public.stash_team_account()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(new.bank_name, new.account_no, new.account_holder) is not null then
    insert into team_accounts as a values (new.team_id, new.bank_name, new.account_no, new.account_holder)
    on conflict (team_id) do update set
      bank_name = coalesce(excluded.bank_name, a.bank_name),
      account_no = coalesce(excluded.account_no, a.account_no),
      account_holder = coalesce(excluded.account_holder, a.account_holder);
    new.bank_name := null; new.account_no := null; new.account_holder := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.stash_settlement_account(), public.stash_team_account() from public, anon, authenticated;

drop trigger if exists settlements_stash_account on settlements;
create trigger settlements_stash_account before insert or update on settlements
  for each row execute function public.stash_settlement_account();
drop trigger if exists team_settings_stash_account on team_settings;
create trigger team_settings_stash_account before insert or update on team_settings
  for each row execute function public.stash_team_account();

-- 4. 납부 행: 팀장은 전원(기존 settlement_shares_write_admin 이 조회도 포함), 팀원은 자기 행만
drop policy if exists "settlement_shares_select" on settlement_shares;
drop policy if exists "settlement_shares_select_own" on settlement_shares;
-- to authenticated 를 빼면 안 된다: 04 가 로그인 안 한 역할(anon)의 team_members 읽기를 막은 뒤, 공개 키만으로 이 표를 구독한 사람이 하나라도 있으면
-- 실시간 서버의 권한 확인(realtime.apply_rls)이 permission denied 로 끝나 모든 팀의 실시간이 멈출 수 있다
create policy "settlement_shares_select_own" on settlement_shares for select to authenticated using (exists (
  select 1 from team_members tm where tm.id = settlement_shares.team_member_id and tm.user_id = auth.uid()
));
-- 팀장이 다른 팀 사람을 자기 정산에 넣지 못하게 (create_settlement 는 이미 확인하지만 표에 직접 쓰는 길이 있었다)
drop policy if exists "settlement_shares_write_admin" on settlement_shares;
create policy "settlement_shares_write_admin" on settlement_shares for all
  using (exists (select 1 from settlements s where s.id = settlement_shares.settlement_id and is_team_admin(s.team_id)))
  with check (exists (
    select 1 from settlements s where s.id = settlement_shares.settlement_id and is_team_admin(s.team_id)
      and (settlement_shares.team_member_id is null
        or exists (select 1 from team_members tm where tm.id = settlement_shares.team_member_id and tm.team_id = s.team_id))
  ));

commit;

-- PostgREST 가 새 표를 바로 알게 한다
notify pgrst, 'reload schema';
