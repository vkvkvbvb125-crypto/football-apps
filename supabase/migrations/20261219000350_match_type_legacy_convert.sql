-- 20261219000350_match_type_legacy_convert.sql
-- 옛 계열(feature/landing-v3 20260806_home_redesign_fields) 운영 DB 를 20261219000400_match_type 앞에서 변환한다.
-- 옛 계열: matches.match_type text default '정기전', check in ('정기전','친선전','연습')
-- 새 규칙: 'intra' | 'external' (external 이면 opponent_name 필수)
--
-- 1) 옛 값을 지우기 전에 matches_match_type_legacy 에 경기별 원래 값을 남긴다 (되돌리기·나중 재분류용).
-- 2) 옛 check 를 지우고 모든 옛 값을 'intra'(자체전)로 바꾼다. '친선전'도 상대 팀 이름이 없어 external 로 못 바꾼다.
-- 3) 기본값을 'intra' 로 바꾼다. 000400 은 'add column if not exists' 라 기존 기본값 '정기전'을 그대로 두므로,
--    이걸 안 하면 match_type 을 안 보내는 일정 만들기가 전부 check 위반으로 실패한다.
-- 새 DB(옛 계열 아님, match_type 컬럼 없음)에서는 아무것도 하지 않는다.
-- 운영 DB 미적용. 적용은 CEO 확인 후, 000300 다음·000400 바로 앞에.

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'matches' and column_name = 'match_type') then
    return;
  end if;

  create table if not exists public.matches_match_type_legacy (
    match_id uuid primary key references public.matches (id) on delete cascade,
    old_type text not null,
    converted_at timestamptz not null default now()
  );
  alter table public.matches_match_type_legacy enable row level security; -- 정책 없음 = 클라이언트 접근 불가
  revoke all on public.matches_match_type_legacy from anon, authenticated;

  insert into public.matches_match_type_legacy (match_id, old_type)
  select id, match_type from public.matches
  where match_type not in ('intra', 'external')
  on conflict (match_id) do nothing;

  alter table public.matches drop constraint if exists matches_match_type_check;
  update public.matches set match_type = 'intra' where match_type not in ('intra', 'external');
  alter table public.matches alter column match_type set default 'intra';
end $$;
