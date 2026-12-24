-- 20261219000200_match_booking_settlement.sql
-- 경기 예약 기록(셀프 기록) + 대관비 → 정산 자동 반영
--
-- 흐름
--   1) 총무가 경기에 "구장 예약 기록"(구장명·대관비·예약번호)을 남긴다 → save_match_booking RPC
--   2) 그 경기 정산이 아직 없으면: 나중에 정산 만들 때 총 비용 기본값이 대관비로 채워지고(앱),
--      정산이 만들어지는 순간 트리거가 정산.booking_fee 에 대관비를 적어 "연결됨"으로 표시한다.
--   3) 이미 연결된 정산이 있으면: 대관비를 고친 만큼(차액만) 정산 총액·1인당 금액을 다시 계산한다.
--
-- 이중 반영 방지
--   - 경기당 예약 기록은 한 행(match_id PK) → 같은 저장을 두 번 해도 upsert.
--   - 정산에는 "지금 반영된 대관비"(settlements.booking_fee)를 저장하고 차액만 더한다 → 같은 금액 재저장은 변화 없음.
--   - 예약 기록 없이 먼저 만든 정산(booking_fee is null)은 총액에 대관비가 이미 들어 있을 수 있으므로 건드리지 않는다.
-- 확정 정산 보호
--   - 정산이 완료/건너뜀이거나, 한 명이라도 "입금했어요"/입금 확인이 있으면 금액을 바꾸지 않고 'locked' 를 돌려준다
--     (이미 송금한 금액이 바뀌면 안 되므로). 앱은 이 상태를 "자동 반영 안 됨"으로 보여 준다.
--
-- 운영 DB 에는 아직 적용하지 않음. 적용 순서: 20261218_security_rls.sql(create_settlement) → 이 파일 → 앱.

create table if not exists match_bookings (
  match_id uuid primary key references matches (id) on delete cascade,
  team_id uuid not null references teams (id) on delete cascade,
  venue_name text not null check (length(btrim(venue_name)) > 0),
  fee int not null check (fee >= 0),
  booking_ref text,
  memo text,
  created_by uuid references team_members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table match_bookings enable row level security;

drop policy if exists "match_bookings_select" on match_bookings;
create policy "match_bookings_select" on match_bookings for select using (is_team_member(team_id));
-- insert/update/delete 정책 없음: 쓰기는 정산 반영과 한 트랜잭션인 save_match_booking 으로만

-- 이 정산 총액에 들어 있는 대관비. null = 예약 기록과 연결 안 된 정산
alter table settlements add column if not exists booking_fee int check (booking_fee is null or booking_fee >= 0);

-- 정산이 만들어질 때 예약 기록이 있으면 연결 표시 (앱이 총 비용 기본값을 대관비로 채운다).
-- 총액이 대관비보다 작으면 총무가 일부러 줄인 것이라 연결하지 않는다.
create or replace function public.link_settlement_booking()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_fee int;
begin
  if new.booking_fee is null then
    select fee into v_fee from match_bookings where match_id = new.match_id;
    if v_fee is not null and new.total_amount >= v_fee then
      new.booking_fee := v_fee;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists settlements_link_booking on settlements;
create trigger settlements_link_booking
  before insert on settlements
  for each row execute function public.link_settlement_booking();

-- 예약 기록 저장 + 연결된 정산에 대관비 반영 (한 트랜잭션)
-- 돌려주는 값: { "sync": "no_settlement" | "updated" | "unchanged" | "locked" | "unlinked", "settlement_id": uuid|null }
create or replace function public.save_match_booking(
  p_match_id uuid,
  p_venue_name text,
  p_fee int,
  p_booking_ref text default null,
  p_memo text default null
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

  insert into match_bookings (match_id, team_id, venue_name, fee, booking_ref, memo, created_by)
  values (p_match_id, v_team_id, btrim(p_venue_name), p_fee, nullif(btrim(p_booking_ref), ''), nullif(btrim(p_memo), ''), v_creator)
  on conflict (match_id) do update
    set venue_name = excluded.venue_name,
        fee = excluded.fee,
        booking_ref = excluded.booking_ref,
        memo = excluded.memo,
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

revoke execute on function public.save_match_booking(uuid, text, int, text, text) from public, anon;
grant execute on function public.save_match_booking(uuid, text, int, text, text) to authenticated;

-- 실시간: 다른 총무가 예약 기록을 고치면 바로 보이게 (20261219000100_vote_order_realtime.sql 과 같은 방식)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'match_bookings'
     ) then
    alter publication supabase_realtime add table public.match_bookings;
  end if;
end;
$$;
