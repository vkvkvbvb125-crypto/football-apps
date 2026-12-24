-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 공개 경기(시안 73~81, 88): 찾기·관심·신청·승인·대기·채팅·신고·차단. 설명: 08-public-matches.md
-- 앞서 필요한 것: 20261218_security_rls. 01~07 과는 순서 무관. 여러 번 실행해도 결과가 같다.
-- 표는 앱이 직접 읽거나 쓸 수 없다. 모두 아래 함수로만 — 계정 번호, 팀 번호, 팀원 이름이 밖으로 나가지 않게.
-- 점검: node scripts/check-public-matches.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

create table if not exists open_matches (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id) on delete cascade,
  created_by uuid references profiles (id) on delete set null,
  title text not null check (length(btrim(title)) between 1 and 40),
  place text not null check (length(btrim(place)) between 1 and 60),
  region text not null check (region in ('서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주')),
  start_at timestamptz not null,
  size int not null check (size in (5, 6, 11)),
  host_seats int not null check (host_seats between 1 and size * 2 - 1),
  fee int not null check (fee between 0 and 9999999),
  meet_before int not null default 10 check (meet_before in (10, 20, 30)),
  note text check (length(note) <= 200),
  approval boolean not null default false,
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists open_matches_start_idx on open_matches (start_at) where status <> 'cancelled';
create index if not exists open_matches_team_idx on open_matches (team_id, created_at);

-- 한 경기에 한 사람은 한 줄. 'host' 는 채팅에 글을 쓴 주최 팀장이고 자리를 차지하지 않는다
create table if not exists open_match_people (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references open_matches (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  position text check (position in ('FW', 'MF', 'DF', 'GK')),
  state text not null check (state in ('joined', 'waiting', 'requested', 'left', 'declined', 'host')),
  queued_at timestamptz not null default clock_timestamp(),
  chat_until timestamptz, -- 확정됐다가 나간 시각. 그때까지 본 글은 나간 뒤에도 신고할 수 있다
  unique (match_id, user_id)
);
create index if not exists open_match_people_user_idx on open_match_people (user_id, queued_at);

-- 하루 신청 횟수(한국 날짜). 신청 줄과 따로 쌓아 취소·재신청이나 경기 삭제로 줄지 않는다. 탈퇴하면 함께 지운다
create table if not exists open_match_applies (
  day date not null,
  user_id uuid not null references profiles (id) on delete cascade,
  n int not null default 1,
  primary key (day, user_id)
);
create index if not exists open_match_applies_user_idx on open_match_applies (user_id);

create table if not exists open_match_likes (
  match_id uuid not null references open_matches (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  primary key (match_id, user_id)
);

-- 탈퇴하면 그 사람의 글도 함께 지운다
create table if not exists open_match_messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references open_matches (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 300),
  hidden boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists open_match_messages_idx on open_match_messages (match_id, created_at);

create table if not exists user_blocks (
  blocker uuid not null references profiles (id) on delete cascade,
  blocked uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

-- 신고: 글이 지워져도 확인할 수 있게 그때의 내용을 옮겨 적는다. 운영자만 본다
create table if not exists open_match_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references profiles (id) on delete set null,
  kind text not null check (kind in ('match', 'person', 'message')),
  target uuid not null,
  snapshot text not null,
  reason text not null check (reason in ('욕설·괴롭힘', '음란·혐오', '광고·사기', '개인정보 노출', '그 밖의 문제')),
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter, kind, target)
);

-- 올릴 수 없는 말. 운영자가 채운다. 비어 있으면 걸러지는 말이 없다
create table if not exists banned_words (word text primary key check (length(btrim(word)) >= 2));

do $$
declare t text;
begin
  foreach t in array array['open_matches', 'open_match_people', 'open_match_applies', 'open_match_likes', 'open_match_messages', 'user_blocks', 'open_match_reports', 'banned_words'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

-- ── 안에서만 쓰는 함수 ──
create or replace function public.om_check_text(p_text text) returns void
language plpgsql stable set search_path = public, pg_temp as $$
begin
  -- 띄어쓰기로 피하지 못하게 빈칸을 빼고 본다
  if exists (select 1 from banned_words where position(lower(replace(word, ' ', '')) in lower(regexp_replace(coalesce(p_text, ''), '\s', '', 'g'))) > 0) then
    raise exception '쓸 수 없는 말이 들어 있어요. 고쳐서 다시 올려 주세요.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.om_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from user_blocks where (blocker = p_a and blocked = p_b) or (blocker = p_b and blocked = p_a));
$$;

create or replace function public.om_day(p_at timestamptz) returns date
language sql immutable set search_path = public, pg_temp as $$ select (p_at at time zone 'Asia/Seoul')::date; $$;

create or replace function public.om_count(p_match uuid) returns int
language sql stable set search_path = public, pg_temp as $$
  select m.host_seats + (select count(*)::int from open_match_people where match_id = m.id and state = 'joined') from open_matches m where m.id = p_match;
$$;

-- 빈자리를 기다린 순서대로 채운다. 부르는 쪽이 경기 행을 잠근 뒤에 부른다
create or replace function public.om_promote(p_match uuid) returns void
language plpgsql set search_path = public, pg_temp as $$
declare m open_matches;
begin
  select * into m from open_matches where id = p_match for update;
  if m.id is null or m.status = 'cancelled' or m.start_at <= now() then return; end if;
  update open_match_people set state = 'joined'
  where id in (select id from open_match_people where match_id = m.id and state = 'waiting' order by queued_at, id limit greatest(0, m.size * 2 - om_count(m.id)));
end $$;

-- 탈퇴로 줄이 지워져 난 자리도 채운다
create or replace function public.om_person_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.state = 'joined' then perform om_promote(old.match_id); end if;
  return null;
end $$;
drop trigger if exists open_match_person_gone on open_match_people;
create trigger open_match_person_gone after delete on open_match_people for each row execute function om_person_gone();

create or replace function public.om_in_chat(p_match uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from open_match_people where match_id = p_match and user_id = auth.uid() and state = 'joined')
      or exists (select 1 from open_matches where id = p_match and is_team_admin(team_id));
$$;

-- 볼 수 있는가 — 목록, 참가자, 채팅, 관심, 신고가 모두 이 조건 하나를 쓴다. p_kind: match, person, message
-- p_past 는 신고할 때만 true: 정당하게 본 뒤 나가거나 차단해서 지금은 안 보이는 것까지. 정책은 08-public-matches.md '차단과 신고'
-- ponytail: 목록도 경기마다 이 함수를 부른다. 앞으로 열릴 경기가 수천 개가 되면 목록 쪽 조건을 풀어 쓴다
create or replace function public.om_can_see(p_kind text, p_match uuid, p_id uuid, p_past boolean default false) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  with g as (
    select x.*, x.host or x.active or (not om_blocked(auth.uid(), x.created_by) and (x.liked or (x.start_at > now() and x.status <> 'cancelled'))) as sees
    from (
      select m.id, m.created_by, m.start_at, m.status, is_team_admin(m.team_id) as host, l.user_id is not null as liked, me.id is not null as applied,
        coalesce(me.state in ('joined', 'waiting', 'requested'), false) as active, coalesce(me.state = 'joined', false) as joined, me.chat_until
      from open_matches m
      left join open_match_people me on me.match_id = m.id and me.user_id = auth.uid()
      left join open_match_likes l on l.match_id = m.id and l.user_id = auth.uid()
      where auth.uid() is not null and m.id = p_match and m.start_at > now() - interval '90 days'
    ) x
  )
  select exists (select 1 from g where case p_kind
    when 'match' then p_id = g.id and (g.sees or (p_past and (g.applied or g.liked)))
    when 'person' then exists (select 1 from open_match_people p where p.id = p_id and p.match_id = g.id and p.state <> 'host' and (
      (p.state = 'joined' and g.sees)
      or (p.state in ('waiting', 'requested') and g.host)
      or (p_past and g.host)
      or (p_past and (g.joined or g.chat_until is not null) and p.chat_until is not null)
      or (p_past and p.state = 'joined' and p.queued_at <= g.chat_until)))
    when 'message' then exists (select 1 from open_match_messages x where x.id = p_id and x.match_id = g.id and not x.hidden
      and (g.host or g.joined or (p_past and x.created_at <= g.chat_until))
      and not exists (select 1 from user_blocks b where b.blocker = auth.uid() and b.blocked = x.user_id and not (p_past and x.created_at <= b.created_at)))
    else false end);
$$;

-- ── 앱이 부르는 함수 ──
-- 찾기: 앞으로 열릴 경기와 내 경기(신청·관심·우리 팀). 공개되는 것은 여기 적힌 칸뿐이다
-- host_team 은 그 팀의 팀장에게만 준다 — 앱이 지금도 팀장인지 확인하고 관리 화면을 연다
create or replace function public.open_match_list()
returns table (id uuid, title text, start_at timestamptz, place text, region text, size int, seats_taken int, capacity int, fee int, meet_before int, note text, approval boolean, status text, host_name text, host_seats int, mine text, host_team uuid, wait_position int, liked boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.id, m.title, m.start_at, m.place, m.region, m.size, om_count(m.id), m.size * 2, m.fee, m.meet_before, m.note, m.approval, m.status, t.name, m.host_seats,
    case when is_team_admin(m.team_id) then 'host' when p.state in ('joined', 'waiting', 'requested') then p.state else 'none' end,
    case when is_team_admin(m.team_id) then m.team_id end,
    case when p.state = 'waiting' then (select count(*)::int from open_match_people w where w.match_id = m.id and w.state = 'waiting' and (w.queued_at, w.id) <= (p.queued_at, p.id)) else 0 end,
    exists (select 1 from open_match_likes l where l.match_id = m.id and l.user_id = auth.uid())
  from open_matches m join teams t on t.id = m.team_id
  left join open_match_people p on p.match_id = m.id and p.user_id = auth.uid()
  where om_can_see('match', m.id, m.id)
  order by (m.start_at <= now()), m.start_at, m.id
  limit 200;
$$;

-- 참가자: 참석이 확정된 사람과 주최 팀장에게는 이름, 그 밖에는 첫 글자만. 기다리는 사람과 신청한 사람은 주최 팀장에게만
create or replace function public.open_match_people_list(p_match uuid)
returns table (id uuid, name text, "position" text, state text, me boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, case when om_in_chat(p_match) or p.user_id = auth.uid() then u.display_name else left(btrim(u.display_name), 1) || '○○' end, p.position, p.state, p.user_id = auth.uid()
  from open_match_people p join profiles u on u.id = p.user_id
  where p.match_id = p_match and om_can_see('person', p_match, p.id)
  order by p.queued_at, p.id;
$$;

-- 신청: 경기 행을 잠근 뒤 자리를 센다 — 마지막 한 자리에 둘이 함께 눌러도 한 사람만 들어간다
create or replace function public.join_open_match(p_match uuid, p_position text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m open_matches;
  v_state text;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('om:' || auth.uid()::text, 0)); -- 한 사람의 신청은 한 줄로
  select * into m from open_matches where id = p_match for update;
  -- 없는 경기와 차단한 사이는 같은 답 — 차단당한 것을 알 수 없게
  if m.id is null or om_blocked(auth.uid(), m.created_by) then return 'closed'; end if;
  if m.status = 'cancelled' then return 'cancelled'; end if;
  if exists (select 1 from team_members where team_id = m.team_id and user_id = auth.uid()) then
    raise exception '우리 팀이 연 경기예요. 팀장에게 알려 주세요.' using errcode = 'P0001';
  end if;
  select state into v_state from open_match_people where match_id = m.id and user_id = auth.uid();
  if v_state in ('joined', 'waiting', 'requested') then return 'already'; end if;
  if m.status <> 'open' or m.start_at <= now() then return 'closed'; end if;
  if v_state = 'declined' then raise exception '주최 팀이 받지 않은 신청이에요.' using errcode = 'P0001'; end if;
  v_state := case when m.approval then 'requested' when om_count(m.id) < m.size * 2 then 'joined' else 'waiting' end;
  insert into open_match_people (match_id, user_id, position, state) values (m.id, auth.uid(), p_position, v_state)
  on conflict (match_id, user_id) do update set state = excluded.state, position = excluded.position, queued_at = clock_timestamp(); -- 취소했다 다시 오면 맨 뒤
  -- 받은 신청만 센다. 넘으면 위의 신청까지 함께 취소된다. 이레가 지난 횟수는 누구의 신청이든 이때 지운다
  delete from open_match_applies where (day, user_id) in (select day, user_id from open_match_applies where day < om_day(clock_timestamp()) - 7 for update skip locked);
  insert into open_match_applies as a (day, user_id) values (om_day(clock_timestamp()), auth.uid())
  on conflict (day, user_id) do update set n = a.n + 1 where a.n < 20;
  if not found then raise exception '하루에 스무 번까지만 신청할 수 있어요.' using errcode = 'P0001'; end if;
  return v_state;
end $$;

create or replace function public.leave_open_match(p_match uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform 1 from open_matches where id = p_match and start_at > now() for update;
  if not found then raise exception '이미 시작한 경기예요.' using errcode = 'P0001'; end if;
  update open_match_people set state = 'left', chat_until = case when state = 'joined' then clock_timestamp() else chat_until end
  where match_id = p_match and user_id = auth.uid() and state in ('joined', 'waiting', 'requested');
  perform om_promote(p_match);
end $$;

create or replace function public.like_open_match(p_match uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_on then
    insert into open_match_likes (match_id, user_id) select p_match, auth.uid() where om_can_see('match', p_match, p_match) on conflict do nothing; -- 안 보이는 경기는 조용히 넘어간다
  else
    delete from open_match_likes where match_id = p_match and user_id = auth.uid();
  end if;
end $$;

create or replace function public.publish_open_match(p_team uuid, p_title text, p_place text, p_region text, p_start timestamptz, p_size int, p_host_seats int, p_fee int, p_meet_before int, p_note text, p_approval boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if not is_team_admin(p_team) then raise exception '팀장만 등록할 수 있어요.' using errcode = '42501'; end if;
  perform 1 from teams where id = p_team for update; -- 하루 횟수를 함께 넘지 못하게
  if p_start <= now() or p_start > now() + interval '90 days' then raise exception '앞으로 90일 안의 경기만 등록할 수 있어요.' using errcode = 'P0001'; end if;
  if (select count(*) from open_matches where team_id = p_team and created_at > now() - interval '1 day') >= 5 then
    raise exception '하루에 다섯 경기까지만 등록할 수 있어요.' using errcode = 'P0001';
  end if;
  perform om_check_text(concat_ws(' ', p_title, p_place, p_note));
  insert into open_matches (team_id, created_by, title, place, region, start_at, size, host_seats, fee, meet_before, note, approval)
  values (p_team, auth.uid(), btrim(p_title), btrim(p_place), p_region, p_start, p_size, p_host_seats, p_fee, p_meet_before, nullif(btrim(p_note), ''), coalesce(p_approval, false))
  returning id into v_id;
  return v_id;
end $$;

-- 마감·다시 모집·취소. 취소는 되돌릴 수 없다
create or replace function public.set_open_match_status(p_match uuid, p_status text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m open_matches;
begin
  select * into m from open_matches where id = p_match for update;
  if m.id is null or not is_team_admin(m.team_id) then raise exception '팀장만 바꿀 수 있어요.' using errcode = '42501'; end if;
  if m.status = 'cancelled' or m.start_at <= now() then raise exception '취소했거나 이미 시작한 경기예요.' using errcode = 'P0001'; end if;
  update open_matches set status = p_status where id = m.id;
end $$;

create or replace function public.decide_open_match(p_match uuid, p_person uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m open_matches;
  v_state text;
begin
  select * into m from open_matches where id = p_match for update;
  if m.id is null or not is_team_admin(m.team_id) then raise exception '팀장만 처리할 수 있어요.' using errcode = '42501'; end if;
  if p_accept is null then raise exception '승인이나 거절을 골라 주세요.' using errcode = '22004'; end if;
  if m.status = 'cancelled' or m.start_at <= now() then return 'gone'; end if;
  v_state := case when not p_accept then 'declined' when om_count(m.id) < m.size * 2 then 'joined' else 'waiting' end;
  update open_match_people set state = v_state, queued_at = case when v_state = 'waiting' then clock_timestamp() else queued_at end
  where id = p_person and match_id = m.id and state = 'requested';
  if not found then return 'gone'; end if;
  return case when v_state = 'waiting' then 'waiting' else 'done' end;
end $$;

-- 채팅 읽기: 참석이 확정된 사람과 주최 팀장만. 주최 팀장은 이름 대신 팀 이름으로 보인다
create or replace function public.open_match_chat(p_match uuid)
returns table (id uuid, sender uuid, name text, body text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select * from (
    select x.id, p.id, case when p.state = 'host' then t.name else u.display_name end, x.body, x.created_at, x.user_id = auth.uid()
    from open_match_messages x join open_matches m on m.id = x.match_id join teams t on t.id = m.team_id
    join profiles u on u.id = x.user_id join open_match_people p on p.match_id = x.match_id and p.user_id = x.user_id
    where x.match_id = p_match and om_can_see('message', p_match, x.id)
    order by x.created_at desc, x.id desc limit 200
  ) latest (id, sender, name, body, created_at, mine) order by created_at, id;
$$;

create or replace function public.send_open_match_message(p_match uuid, p_body text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not om_in_chat(p_match) then raise exception '참석이 확정된 사람만 쓸 수 있어요.' using errcode = '42501'; end if;
  if not exists (select 1 from open_matches where id = p_match and status <> 'cancelled' and start_at > now() - interval '4 hours') then
    raise exception '끝난 경기에는 쓸 수 없어요.' using errcode = 'P0001';
  end if;
  perform om_check_text(p_body);
  perform pg_advisory_xact_lock(hashtextextended('om:' || auth.uid()::text, 0));
  if (select count(*) from open_match_messages where user_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
    raise exception '잠시 뒤에 다시 보내 주세요.' using errcode = 'P0001';
  end if;
  insert into open_match_people (match_id, user_id, state) values (p_match, auth.uid(), 'host') on conflict (match_id, user_id) do nothing;
  insert into open_match_messages (match_id, user_id, body) values (p_match, auth.uid(), btrim(p_body));
end $$;

-- 신고: 볼 수 있거나 정당하게 본 것만. 안 보이는 것과 없는 것은 같은 답. 서로 다른 세 사람이 신고한 메시지는 운영자가 확인할 때까지 숨긴다
create or replace function public.report_open_match(p_kind text, p_match uuid, p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_text text;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if om_can_see(p_kind, p_match, p_id, true) then
    v_text := case p_kind
      when 'match' then (select concat_ws(' / ', title, place, note) from open_matches where id = p_id)
      when 'person' then (select coalesce(u.display_name, '') from open_match_people p join profiles u on u.id = p.user_id where p.id = p_id)
      else (select body from open_match_messages where id = p_id) end;
  end if;
  if v_text is null then raise exception '신고할 내용을 찾을 수 없어요.' using errcode = 'P0001'; end if;
  insert into open_match_reports (reporter, kind, target, snapshot, reason) values (auth.uid(), p_kind, p_id, v_text, p_reason) on conflict do nothing;
  if p_kind = 'message' and (select count(*) from open_match_reports where kind = 'message' and target = p_id) >= 3 then
    update open_match_messages set hidden = true where id = p_id;
  end if;
end $$;

create or replace function public.block_open_match_person(p_match uuid, p_person uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid;
begin
  if not om_in_chat(p_match) then raise exception '함께 뛰는 사람만 차단할 수 있어요.' using errcode = '42501'; end if;
  select user_id into v_user from open_match_people where id = p_person and match_id = p_match and user_id <> auth.uid();
  if v_user is null then raise exception '차단할 사람을 찾을 수 없어요.' using errcode = 'P0001'; end if;
  -- 두 사람이 연 경기를 먼저 잠근다 — 신청과 차단이 겹쳐도 확정 전 신청이 남지 않게. 확정된 사람은 그대로 둔다
  perform 1 from open_matches where created_by in (auth.uid(), v_user) and start_at > now() order by id for update;
  insert into user_blocks (blocker, blocked) values (auth.uid(), v_user) on conflict do nothing;
  update open_match_people p set state = 'left' from open_matches m
  where m.id = p.match_id and m.start_at > now() and p.state in ('waiting', 'requested')
    and ((p.user_id = auth.uid() and m.created_by = v_user) or (p.user_id = v_user and m.created_by = auth.uid()));
end $$;

-- 권한: 안에서만 쓰는 om_* 는 앱이 부를 수 없고, 나머지는 로그인한 사람만
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'om\_%' or p.proname in ('open_match_list', 'open_match_people_list', 'join_open_match', 'leave_open_match', 'like_open_match', 'publish_open_match', 'set_open_match_status', 'decide_open_match', 'open_match_chat', 'send_open_match_message', 'report_open_match', 'block_open_match_person')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not like 'om\_%' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
commit;

notify pgrst, 'reload schema';
