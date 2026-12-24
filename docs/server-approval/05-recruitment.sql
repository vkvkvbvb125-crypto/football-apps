-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 팀원 모집 글(시안 83)과 가입 신청·승인(시안 84). 설명: 05-recruitment.md
-- 앞서 필요한 것: 20261218_security_rls. 01~04 와는 순서 무관. 여러 번 실행해도 결과가 같다.
-- 점검: node scripts/check-recruitment.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

-- 1. 모집 글: 팀마다 하나. 초대 코드는 넣지 않는다
create table if not exists team_recruitments (
  team_id uuid primary key references teams (id) on delete cascade,
  region text not null check (length(btrim(region)) between 1 and 40),
  position text not null default '전체' check (position in ('전체', 'FW', 'MF', 'DF', 'GK')),
  title text not null check (length(btrim(title)) between 1 and 60),
  intro text not null default '' check (length(intro) <= 500),
  is_open boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table team_recruitments enable row level security;
revoke all on team_recruitments from anon, authenticated;
grant select, insert, update, delete on team_recruitments to authenticated;
drop policy if exists "recruitments_select" on team_recruitments;
create policy "recruitments_select" on team_recruitments for select to authenticated using (is_open or is_team_member(team_id));
drop policy if exists "recruitments_insert" on team_recruitments;
create policy "recruitments_insert" on team_recruitments for insert to authenticated with check (is_team_admin(team_id));
drop policy if exists "recruitments_update" on team_recruitments;
create policy "recruitments_update" on team_recruitments for update to authenticated using (is_team_admin(team_id)) with check (is_team_admin(team_id));
drop policy if exists "recruitments_delete" on team_recruitments;
create policy "recruitments_delete" on team_recruitments for delete to authenticated using (is_team_admin(team_id));

-- 2. 가입 신청: 본인과 그 팀의 팀장만 읽는다. 쓰기는 아래 함수로만
create table if not exists team_applications (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  position text check (position in ('FW', 'MF', 'DF', 'GK')),
  note text check (length(note) <= 100),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references profiles (id) on delete set null
);
-- 기다리는 신청은 한 팀에 한 사람 하나
create unique index if not exists team_applications_one_pending on team_applications (team_id, user_id) where status = 'pending';
create index if not exists team_applications_user_idx on team_applications (user_id, created_at);
alter table team_applications enable row level security;
revoke all on team_applications from anon, authenticated;
grant select on team_applications to authenticated;
drop policy if exists "applications_select" on team_applications;
create policy "applications_select" on team_applications for select to authenticated using (user_id = auth.uid() or is_team_admin(team_id));

-- 3. 신청하기: 모집 중인 팀에만. 이미 기다리는 신청이 있으면 그 번호를 돌려준다(두 번 눌러도 하나)
create or replace function public.apply_to_team(p_team_id uuid, p_position text default null, p_note text default null)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  -- 모집 글을 잠가 '마감'과 동시에 들어온 신청이 뒤섞이지 않게
  perform 1 from team_recruitments where team_id = p_team_id and is_open for share;
  if not found then
    raise exception '지금은 모집하지 않는 팀이에요.' using errcode = 'P0001';
  end if;
  if exists (select 1 from team_members where team_id = p_team_id and user_id = auth.uid()) then
    raise exception '이미 들어가 있는 팀이에요.' using errcode = 'P0001';
  end if;
  -- 같은 사람이 동시에 여러 번 보내도 아래 횟수를 넘지 못하게 한 줄로 세운다
  perform pg_advisory_xact_lock(hashtextextended('apply:' || auth.uid()::text, 0));
  select id into v_id from team_applications where team_id = p_team_id and user_id = auth.uid() and status = 'pending';
  if v_id is not null then
    return v_id;
  end if;
  if (select count(*) from team_applications where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception '하루에 열 번까지만 신청할 수 있어요.' using errcode = 'P0001';
  end if;
  insert into team_applications (team_id, user_id, position, note)
  values (p_team_id, auth.uid(), p_position, nullif(btrim(p_note), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- 4. 신청 취소: 본인의 기다리는 신청만
create or replace function public.cancel_application(p_id uuid)
returns boolean
language sql security definer
set search_path = public, pg_temp
as $$
  with done as (
    update team_applications set status = 'cancelled', decided_at = now()
    where id = p_id and user_id = auth.uid() and status = 'pending' returning 1
  )
  select exists (select 1 from done);
$$;

-- 5. 팀장이 볼 목록: 신청자는 아직 같은 팀이 아니라 profiles 를 읽을 수 없으므로 이름만 붙여 준다
create or replace function public.pending_applications(p_team_id uuid)
returns table (id uuid, name text, "position" text, note text, created_at timestamptz)
language sql security definer stable
set search_path = public, pg_temp
as $$
  select a.id, p.display_name, a.position, a.note, a.created_at
  from team_applications a join profiles p on p.id = a.user_id
  where a.team_id = p_team_id and a.status = 'pending' and is_team_admin(p_team_id)
  order by a.created_at, a.id;
$$;

-- 6. 승인·거절: 신청 행을 잠그고 한 번만 처리한다. 먼저 처리됐거나 취소됐으면 false
create or replace function public.decide_application(p_id uuid, p_accept boolean)
returns boolean
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v team_applications;
begin
  select * into v from team_applications where id = p_id for update;
  -- 없는 신청과 남의 팀 신청은 같은 답 — 번호로 떠볼 수 없게
  if v.id is null or not is_team_admin(v.team_id) then
    raise exception '팀장만 처리할 수 있어요.' using errcode = '42501';
  end if;
  if p_accept is null then
    raise exception '승인이나 거절을 골라 주세요.' using errcode = '22004';
  end if;
  if v.status <> 'pending' then
    return false;
  end if;
  update team_applications
    set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now(), decided_by = auth.uid()
    where id = v.id;
  if p_accept then
    -- 그 사이 초대 코드로 들어왔으면 그대로 둔다(역할도 바꾸지 않는다)
    insert into team_members (team_id, user_id, role) values (v.team_id, v.user_id, 'member') on conflict (team_id, user_id) do nothing;
  end if;
  return true;
end;
$$;

revoke execute on function public.apply_to_team(uuid, text, text), public.cancel_application(uuid), public.pending_applications(uuid), public.decide_application(uuid, boolean) from public, anon;
grant execute on function public.apply_to_team(uuid, text, text), public.cancel_application(uuid), public.pending_applications(uuid), public.decide_application(uuid, boolean) to authenticated;

commit;

notify pgrst, 'reload schema';
