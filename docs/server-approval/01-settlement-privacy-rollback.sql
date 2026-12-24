-- 01-settlement-privacy.sql 되돌리기. 계좌를 원래 칸으로 되돌리고 조회 범위를 예전(팀원 전체)으로 돌린다.
-- 되돌리면 계좌·납부 상태가 다시 팀원 전체에게 열린다.
begin;

lock table settlements, team_settings in share row exclusive mode;

-- 트리거를 먼저 지워야 원래 칸에 다시 적을 수 있다
drop trigger if exists settlements_stash_account on settlements;
drop trigger if exists team_settings_stash_account on team_settings;
drop function if exists public.stash_settlement_account();
drop function if exists public.stash_team_account();

update settlements s set bank_name = a.bank_name, account_no = a.account_no, account_holder = a.account_holder
  from settlement_accounts a where a.settlement_id = s.id;
update team_settings t set bank_name = a.bank_name, account_no = a.account_no, account_holder = a.account_holder
  from team_accounts a where a.team_id = t.team_id;

drop policy if exists "settlement_shares_select_own" on settlement_shares;
drop policy if exists "settlement_shares_select" on settlement_shares;
create policy "settlement_shares_select" on settlement_shares for select
  using (exists (
    select 1 from settlements s where s.id = settlement_id and is_team_member(s.team_id)
  ));

drop table if exists settlement_accounts;
drop table if exists team_accounts;

commit;

notify pgrst, 'reload schema';
