-- 20261219000100_vote_order_realtime.sql
-- 1) 참석 투표 선착순(대기 순번) 바로잡기
--    앱은 attendance_votes.updated_at 오름차순으로 정원/대기를 나눈다(src/features/attendance/utils/capacity.ts).
--    그런데 updated_at 은 insert 때 default now() 만 있고 갱신 트리거가 없어서, upsert 로 상태를 바꿔도
--    처음 투표 시각이 그대로 남았다 → "불참 → 참석"으로 바꾼 사람이 맨 앞으로 끼어들어 이미 확정된 사람을 대기로 밀어냄.
--    상태가 실제로 바뀔 때만 시각을 새로 찍는다(같은 상태로 다시 저장하면 순번 유지). 클라이언트가 보낸 값은 무시.
-- 2) 실시간 반영: 투표·경기·팀 분배·정산 변경을 Supabase Realtime(postgres_changes)으로 받도록 publication 에 추가.
--    Realtime 은 RLS 를 그대로 적용하므로 볼 권한이 있는 행의 변경만 전달된다.
--
-- 적용 순서: 이 파일 → 앱. (앱은 이 파일 없이도 동작하지만 실시간 반영과 대기 순번 보정이 빠진다)
-- 운영 DB 에는 아직 적용하지 않음.

create or replace function public.touch_vote_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at := now();
  elsif new.status is distinct from old.status then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists attendance_votes_touch_updated_at on attendance_votes;
create trigger attendance_votes_touch_updated_at
  before insert or update on attendance_votes
  for each row execute function public.touch_vote_updated_at();

-- publication 은 Supabase 프로젝트에 기본으로 있다. 이미 들어 있는 테이블을 다시 넣으면 오류라 하나씩 확인한다.
do $$
declare
  t text;
begin
  foreach t in array array['attendance_votes', 'matches', 'team_assignments', 'settlements', 'settlement_shares']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
