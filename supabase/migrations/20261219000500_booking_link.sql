-- 20261219000500_booking_link.sql
-- 예약 연결 1단계: 경기 예약 기록에 외부 예약 페이지 링크 + 팀 즐겨찾기 구장.
--   - 앱 안에서 예약·결제를 하지 않는다. 링크는 외부 브라우저로 열기만 한다.
--   - 대관비 → 정산 반영은 20261219000200_match_booking_settlement.sql 의 흐름(save_match_booking, 정산 생성 트리거)을 그대로 쓴다.
--     1인당 금액 = 정산 총액 ÷ 정산 대상 인원, 10원 단위 올림(앱 src/features/settlement/utils/split.ts 와 같은 규칙), 0명이면 0원.
--   - venues(제휴 구장)는 모든 팀이 같이 보는 공용 목록이고, favorite_venues 는 팀이 직접 적어 두는 비공개 목록이라 따로 둔다
--     (제휴 구장 데이터를 팀이 고칠 수 없게, 제휴 여부와 무관하게 쓰도록). 둘 사이 외래키는 두지 않는다.
--
-- 링크 규칙: http/https 만, 공백 없음, 500자 이하, 호스트에 점이 있어야 함 (javascript:, intent: 등 차단). 앱 isHttpUrl 과 같은 규칙.
--
-- 적용 순서: 20261219000200_match_booking_settlement.sql → 이 파일 → 앱.
-- 운영 DB 에는 아직 적용하지 않음.

alter table match_bookings add column if not exists booking_url text;
alter table match_bookings drop constraint if exists match_bookings_booking_url_check;
alter table match_bookings add constraint match_bookings_booking_url_check
  check (booking_url is null or (length(booking_url) <= 500 and booking_url ~* '^https?://[^/?#[:space:]]+\.[^/?#[:space:]]+' and booking_url !~ '[[:space:]]'));

create table if not exists favorite_venues (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  default_fee int check (default_fee is null or default_fee >= 0),
  booking_url text check (booking_url is null or (length(booking_url) <= 500 and booking_url ~* '^https?://[^/?#[:space:]]+\.[^/?#[:space:]]+' and booking_url !~ '[[:space:]]')),
  created_by uuid references team_members (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (team_id, name)
);

-- 기존 팀 테이블 패턴: 읽기는 팀 멤버, 쓰기는 총무 (matches_*_admin 과 같음)
alter table favorite_venues enable row level security;
drop policy if exists "favorite_venues_select" on favorite_venues;
create policy "favorite_venues_select" on favorite_venues for select using (is_team_member(team_id));
drop policy if exists "favorite_venues_insert_admin" on favorite_venues;
create policy "favorite_venues_insert_admin" on favorite_venues for insert with check (is_team_admin(team_id));
drop policy if exists "favorite_venues_update_admin" on favorite_venues;
create policy "favorite_venues_update_admin" on favorite_venues for update using (is_team_admin(team_id)) with check (is_team_admin(team_id));
drop policy if exists "favorite_venues_delete_admin" on favorite_venues;
create policy "favorite_venues_delete_admin" on favorite_venues for delete using (is_team_admin(team_id));

-- save_match_booking 에 p_booking_url 추가. 인자만 다른 함수를 하나 더 두면 호출이 모호해지므로 기존 것을 지우고 새로 만든다.
-- p_booking_url 은 default null 이라 예전 앱 호출도 그대로 동작한다 (단, 예전 앱이 저장하면 링크는 지워진다).
drop function if exists public.save_match_booking(uuid, text, int, text, text);

create or replace function public.save_match_booking(
  p_match_id uuid,
  p_venue_name text,
  p_fee int,
  p_booking_ref text default null,
  p_memo text default null,
  p_booking_url text default null
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_team_id uuid;
  v_creator uuid;
  s settlements%rowtype;
  v_count int;
  v_total int;
  v_per int;
begin
  select team_id into v_team_id from matches where id = p_match_id;
  if v_team_id is null or not is_team_admin(v_team_id) then
    raise exception '예약 기록은 그 팀 총무만 남길 수 있습니다.' using errcode = '42501';
  end if;
  if p_fee is null or p_fee < 0 then
    raise exception '대관비가 올바르지 않습니다.';
  end if;
  if p_venue_name is null or length(btrim(p_venue_name)) = 0 then
    raise exception '구장 이름을 입력해 주세요.';
  end if;

  select id into v_creator from team_members where team_id = v_team_id and user_id = auth.uid();

  insert into match_bookings (match_id, team_id, venue_name, fee, booking_ref, memo, booking_url, created_by)
  values (p_match_id, v_team_id, btrim(p_venue_name), p_fee, nullif(btrim(p_booking_ref), ''), nullif(btrim(p_memo), ''),
          nullif(btrim(p_booking_url), ''), v_creator)
  on conflict (match_id) do update
    set venue_name = excluded.venue_name,
        fee = excluded.fee,
        booking_ref = excluded.booking_ref,
        memo = excluded.memo,
        booking_url = excluded.booking_url,
        updated_at = now();

  -- 같은 정산을 동시에 고치지 못하게 잠근다
  select * into s from settlements where match_id = p_match_id for update;
  if not found then
    return jsonb_build_object('sync', 'no_settlement', 'settlement_id', null);
  end if;
  if s.booking_fee is null then
    return jsonb_build_object('sync', 'unlinked', 'settlement_id', s.id);
  end if;
  if s.booking_fee = p_fee then
    return jsonb_build_object('sync', 'unchanged', 'settlement_id', s.id);
  end if;
  if s.status <> 'open' or exists (
    select 1 from settlement_shares
    where settlement_id = s.id and (marked_paid_at is not null or confirmed_at is not null)
  ) then
    return jsonb_build_object('sync', 'locked', 'settlement_id', s.id);
  end if;

  select count(*) into v_count from settlement_shares where settlement_id = s.id;
  v_total := greatest(0, s.total_amount - s.booking_fee + p_fee);
  v_per := case when v_count = 0 then 0 else (ceil(v_total::numeric / v_count / 10) * 10)::int end;

  update settlements
    set total_amount = v_total,
        per_person = v_per,
        surplus = v_per * v_count - v_total,
        booking_fee = p_fee
    where id = s.id;
  update settlement_shares set amount = v_per where settlement_id = s.id;

  return jsonb_build_object('sync', 'updated', 'settlement_id', s.id);
end;
$$;

revoke execute on function public.save_match_booking(uuid, text, int, text, text, text) from public, anon;
grant execute on function public.save_match_booking(uuid, text, int, text, text, text) to authenticated;
