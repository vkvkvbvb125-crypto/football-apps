-- supabase/migrations/20261218_security_rls.sql
-- 2026-12-18 점검 보고서 보안 항목 수정: H1, H2, H3, H5, M4.
-- 여러 번 실행해도 같은 결과가 나오도록 작성 (drop ... if exists / create or replace).

-- ─────────────────────────────────────────────
-- H1. settlement_shares: 멤버는 자기 행의 marked_paid_at만 바꿀 수 있다.
--     RLS는 행만 막으므로, 총무가 아닌 사용자의 다른 컬럼 변경은 트리거로 거부한다.
-- ─────────────────────────────────────────────
create or replace function settlement_shares_guard_self_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- security invoker라 current_user는 호출한 역할. service_role/postgres 경로는 막지 않는다.
  if current_user in ('authenticated', 'anon')
     and not exists (
       select 1 from settlements s where s.id = old.settlement_id and is_team_admin(s.team_id)
     )
     and (new.id, new.settlement_id, new.team_member_id, new.guest_name, new.amount, new.exempt, new.confirmed_at)
         is distinct from
         (old.id, old.settlement_id, old.team_member_id, old.guest_name, old.amount, old.exempt, old.confirmed_at)
  then
    raise exception '입금 표시(marked_paid_at)만 바꿀 수 있습니다.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists settlement_shares_guard_self_update on settlement_shares;
create trigger settlement_shares_guard_self_update
  before update on settlement_shares
  for each row execute function settlement_shares_guard_self_update();

-- ─────────────────────────────────────────────
-- H2. 참석투표·설문응답: 내 멤버십의 팀 = 경기/설문의 팀, 마감 전, 선택지 범위 안
-- ─────────────────────────────────────────────
drop policy if exists "votes_insert_own" on attendance_votes;
drop policy if exists "votes_update_own" on attendance_votes;

create policy "votes_insert_own" on attendance_votes for insert
  with check (exists (
    select 1 from matches m join team_members tm on tm.team_id = m.team_id
    where m.id = attendance_votes.match_id
      and tm.id = attendance_votes.team_member_id
      and tm.user_id = auth.uid()
      and m.status = 'open'
      and (m.vote_deadline is null or m.vote_deadline > now())
  ));
create policy "votes_update_own" on attendance_votes for update
  using (exists (
    select 1 from matches m join team_members tm on tm.team_id = m.team_id
    where m.id = attendance_votes.match_id
      and tm.id = attendance_votes.team_member_id
      and tm.user_id = auth.uid()
      and m.status = 'open'
      and (m.vote_deadline is null or m.vote_deadline > now())
  ))
  with check (exists (
    select 1 from matches m join team_members tm on tm.team_id = m.team_id
    where m.id = attendance_votes.match_id
      and tm.id = attendance_votes.team_member_id
      and tm.user_id = auth.uid()
      and m.status = 'open'
      and (m.vote_deadline is null or m.vote_deadline > now())
  ));

drop policy if exists "poll_responses_insert_own" on poll_responses;
drop policy if exists "poll_responses_update_own" on poll_responses;

create policy "poll_responses_insert_own" on poll_responses for insert
  with check (exists (
    select 1 from polls p join team_members tm on tm.team_id = p.team_id
    where p.id = poll_responses.poll_id
      and tm.id = poll_responses.team_member_id
      and tm.user_id = auth.uid()
      and (p.deadline is null or p.deadline > now())
      and poll_responses.option_index between 0 and jsonb_array_length(p.options) - 1
  ));
create policy "poll_responses_update_own" on poll_responses for update
  using (exists (
    select 1 from polls p join team_members tm on tm.team_id = p.team_id
    where p.id = poll_responses.poll_id
      and tm.id = poll_responses.team_member_id
      and tm.user_id = auth.uid()
      and (p.deadline is null or p.deadline > now())
  ))
  with check (exists (
    select 1 from polls p join team_members tm on tm.team_id = p.team_id
    where p.id = poll_responses.poll_id
      and tm.id = poll_responses.team_member_id
      and tm.user_id = auth.uid()
      and (p.deadline is null or p.deadline > now())
      and poll_responses.option_index between 0 and jsonb_array_length(p.options) - 1
  ));

-- ─────────────────────────────────────────────
-- H3. profiles.push_token / kakao_id 를 클라이언트(anon/authenticated)가 읽지 못하게 한다.
--     컬럼 단위 권한: push_token, kakao_id를 뺀 나머지 컬럼만 select 허용.
--     쓰기는 본인 행(RLS)의 display_name, avatar_url, push_token만 허용 (kakao_id 위조 방지).
--     profiles 행 생성은 handle_new_user 트리거(security definer)가 하므로 insert 권한은 필요 없다.
--     service_role(Edge Function)은 영향 없음.
--     주의: 앞으로 profiles에 컬럼을 추가하면 grant select (새컬럼) 도 같이 해야 클라이언트가 읽을 수 있다.
-- ─────────────────────────────────────────────
do $$
declare
  readable text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into readable
    from information_schema.columns
   where table_schema = 'public' and table_name = 'profiles'
     and column_name not in ('push_token', 'kakao_id');

  execute 'revoke select, insert, update on public.profiles from anon, authenticated';
  execute 'revoke select (push_token, kakao_id), insert (push_token, kakao_id), update (push_token, kakao_id, id) on public.profiles from anon, authenticated';
  execute format('grant select (%s) on public.profiles to authenticated', readable);
  execute 'grant update (display_name, avatar_url, push_token) on public.profiles to authenticated';
end;
$$;

-- profiles_update_own에 WITH CHECK가 없어 USING이 그대로 쓰이지만, 명시해 둔다.
drop policy if exists "profiles_update_own" on profiles;
create policy "profiles_update_own" on profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- ─────────────────────────────────────────────
-- H5-1. security definer 함수에 search_path 고정 + 초대코드 무차별 대입 완화
--   - 새 초대코드: 12자리 소문자 16진수(48비트). 기존 팀의 8자리 코드는 공유 링크가 깨지지 않도록 그대로 둔다.
--   - 실패 기록: 10분 안에 5번 틀리면 잠시 막는다.
--     예외를 던지면 실패 기록까지 롤백되므로, 틀린 코드는 예외 대신 null을 돌려준다.
--   - 이미 가입한 팀이면 기존 멤버십 행을 돌려준다(전에는 null).
-- ─────────────────────────────────────────────
alter table teams
  alter column invite_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);

create table if not exists invite_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists invite_attempts_user_idx on invite_attempts (user_id, attempted_at);
-- 정책 없음 = 클라이언트 직접 접근 불가. join_team_by_invite(security definer)만 쓴다.
alter table invite_attempts enable row level security;
revoke all on invite_attempts from anon, authenticated;

create or replace function create_team(p_name text)
returns teams
language plpgsql security definer
set search_path = public
as $$
declare
  new_team teams;
begin
  insert into teams (name, created_by) values (p_name, auth.uid()) returning * into new_team;
  insert into team_members (team_id, user_id, role) values (new_team.id, auth.uid(), 'admin');
  return new_team;
end;
$$;

create or replace function join_team_by_invite(p_invite_code text)
returns team_members
language plpgsql security definer
set search_path = public
as $$
declare
  target_team teams;
  v_member team_members;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if (select count(*) from invite_attempts
       where user_id = auth.uid() and attempted_at > now() - interval '10 minutes') >= 5 then
    raise exception '초대코드를 너무 많이 틀렸어요. 10분 뒤에 다시 시도해주세요.';
  end if;

  select * into target_team from teams where invite_code = trim(p_invite_code);
  if target_team.id is null then
    insert into invite_attempts (user_id) values (auth.uid());
    return null; -- 클라이언트는 null을 "코드가 틀림"으로 처리
  end if;

  insert into team_members (team_id, user_id, role)
  values (target_team.id, auth.uid(), 'member')
  on conflict (team_id, user_id) do nothing
  returning * into v_member;

  if v_member.id is null then
    select * into v_member from team_members where team_id = target_team.id and user_id = auth.uid();
  end if;
  return v_member;
end;
$$;

-- ─────────────────────────────────────────────
-- H5-2. settlements: 총무가 다른 팀 경기 id로 정산을 만들지 못하게 match의 팀까지 확인
-- ─────────────────────────────────────────────
drop policy if exists "settlements_write_admin" on settlements;
create policy "settlements_write_admin" on settlements for all
  using (is_team_admin(team_id))
  with check (
    is_team_admin(team_id)
    and exists (select 1 from matches m where m.id = settlements.match_id and m.team_id = settlements.team_id)
  );

-- ─────────────────────────────────────────────
-- M4. 정산 생성을 트랜잭션 하나로 (settlements + settlement_shares)
--   p_targets: [{ "team_member_id": uuid } | { "guest_name": text }, ...]  (면제자는 클라이언트가 이미 뺀 목록)
--   1인당 금액(10원 올림)·차액·team_id·created_by는 서버에서 정한다.
-- ─────────────────────────────────────────────
create or replace function create_settlement(
  p_match_id uuid,
  p_total_amount int,
  p_targets jsonb,
  p_memo text,
  p_bank_name text,
  p_account_no text,
  p_account_holder text
)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_team_id uuid;
  v_creator uuid;
  v_count int;
  v_per_person int;
  v_settlement_id uuid;
begin
  select team_id into v_team_id from matches where id = p_match_id;
  if v_team_id is null or not is_team_admin(v_team_id) then
    raise exception '정산은 그 팀 총무만 만들 수 있습니다.' using errcode = '42501';
  end if;
  if p_total_amount is null or p_total_amount < 0 then
    raise exception 'invalid total amount';
  end if;
  if jsonb_typeof(p_targets) is distinct from 'array' then
    raise exception 'p_targets must be an array';
  end if;

  -- 대상 멤버는 모두 이 팀 소속이어야 한다
  if exists (
    select 1 from jsonb_array_elements(p_targets) t
    where t->>'team_member_id' is not null
      and not exists (
        select 1 from team_members tm
        where tm.id = (t->>'team_member_id')::uuid and tm.team_id = v_team_id
      )
  ) then
    raise exception '다른 팀 멤버는 정산 대상에 넣을 수 없습니다.';
  end if;

  select id into v_creator from team_members where team_id = v_team_id and user_id = auth.uid();

  v_count := jsonb_array_length(p_targets);
  v_per_person := case when v_count = 0 then 0 else (ceil(p_total_amount::numeric / v_count / 10) * 10)::int end;

  insert into settlements (
    match_id, team_id, total_amount, per_person, surplus, memo,
    bank_name, account_no, account_holder, created_by
  ) values (
    p_match_id, v_team_id, p_total_amount, v_per_person, v_per_person * v_count - p_total_amount, p_memo,
    p_bank_name, p_account_no, p_account_holder, v_creator
  )
  returning id into v_settlement_id;

  insert into settlement_shares (settlement_id, team_member_id, guest_name, amount)
  select v_settlement_id, (t->>'team_member_id')::uuid, t->>'guest_name', v_per_person
  from jsonb_array_elements(p_targets) t;

  return v_settlement_id;
end;
$$;

revoke execute on function create_settlement(uuid, int, jsonb, text, text, text, text) from public, anon;
grant execute on function create_settlement(uuid, int, jsonb, text, text, text, text) to authenticated;
