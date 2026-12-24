-- 01-settlement-privacy.sql 되돌리기. 계좌를 원래 칸으로 되돌리고 조회 범위를 예전(팀원 전체)으로 돌린다.
-- 되돌리면 계좌·납부 상태가 다시 팀원 전체에게 열린다. 두 번 실행해도 두 번째는 아무 일도 하지 않는다.
begin;
set local lock_timeout = '5s';

lock table settlements, team_settings in share row exclusive mode;

-- 트리거를 먼저 지워야 원래 칸에 다시 적을 수 있다
drop trigger if exists settlements_stash_account on settlements;
drop trigger if exists team_settings_stash_account on team_settings;
drop function if exists public.stash_settlement_account();
drop function if exists public.stash_team_account();

do $$
declare
  v_lost int;
begin
  if to_regclass('public.settlement_accounts') is null then return; end if;
  -- 원래 칸에 값이 있으면 트리거가 없던 사이에 쓴 새 값이므로 그대로 둔다
  update settlements s set bank_name = a.bank_name, account_no = a.account_no, account_holder = a.account_holder
    from settlement_accounts a where a.settlement_id = s.id and coalesce(s.bank_name, s.account_no, s.account_holder) is null;
  -- 팀 설정 행이 그새 지워졌어도 계좌를 잃지 않게 행을 만들어 적는다
  insert into team_settings as t (team_id, bank_name, account_no, account_holder)
    select team_id, bank_name, account_no, account_holder from team_accounts
    on conflict (team_id) do update set bank_name = excluded.bank_name, account_no = excluded.account_no, account_holder = excluded.account_holder
    where coalesce(t.bank_name, t.account_no, t.account_holder) is null;
  -- 하나라도 못 옮겼으면 표를 지우지 않고 전체를 취소한다
  select (select count(*) from settlement_accounts a left join settlements s on s.id = a.settlement_id where s.account_no is null and a.account_no is not null)
       + (select count(*) from team_accounts a left join team_settings t on t.team_id = a.team_id where t.account_no is null and a.account_no is not null) into v_lost;
  if v_lost > 0 then raise exception '되돌리지 못한 계좌가 %건 있어 취소했습니다.', v_lost; end if;
  drop table settlement_accounts;
  drop table team_accounts;
end;
$$;

drop policy if exists "settlement_shares_select_own" on settlement_shares;
drop policy if exists "settlement_shares_select" on settlement_shares;
create policy "settlement_shares_select" on settlement_shares for select
  using (exists (
    select 1 from settlements s where s.id = settlement_id and is_team_member(s.team_id)
  ));
-- settlement_shares_write_admin 의 '같은 팀 사람만' 확인은 보안 보완이라 되돌리지 않는다

commit;

notify pgrst, 'reload schema';
