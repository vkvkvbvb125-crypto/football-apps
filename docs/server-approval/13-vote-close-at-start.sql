-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다. 설명: 13-vote-close-at-start.md
-- 마감을 정하지 않은 경기는 시작 시각이 되면 참석 투표를 받지 않는다. 마감이 있는 경기는 지금 규칙 그대로다.
-- 바뀌는 것은 투표 정책의 조건 한 줄: (마감이 없거나 마감 > 지금) → coalesce(마감, 경기 시작) > 지금
-- 앞서 필요한 것: 20261218_security_rls. 02 보다 뒤가 좋다. 02 를 나중에 적용했으면 이 파일을 한 번 더 실행한다(취소 정책에도 넣는다).
-- 지금 정책이 예상과 다르면 아무것도 바꾸지 않고 멈춘다. 여러 번 실행해도 결과가 같다. 저장된 투표와 경기는 건드리지 않는다.
-- 되돌리기: 13-vote-close-at-start-rollback.sql   점검: node scripts/check-vote-close.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;
lock table public.attendance_votes in access exclusive mode; -- 확인한 뒤 바꾸기 전에 정책이 달라지지 않게

do $$
declare
  c_rule constant text := '(exists (
    select 1 from public.matches m join public.team_members tm on tm.team_id = m.team_id
    where m.id = attendance_votes.match_id
      and tm.id = attendance_votes.team_member_id
      and tm.user_id = auth.uid()
      and m.status = ''open''
      and %s
  ))';
  v_old text := format(c_rule, '(m.vote_deadline is null or m.vote_deadline > now())');
  v_new text := format(c_rule, 'coalesce(m.vote_deadline, m.match_date) > now()');
  v_known text[];
  p record;
begin
  -- 예상한 두 조건을 이 서버가 적는 모양으로 바꿔 둔다 (Postgres 판이 달라도 글자까지 견줄 수 있게). 만든 정책은 바로 지운다
  execute 'create policy "vote_close_check" on public.attendance_votes for update using ' || v_old || ' with check ' || v_new;
  select array[pg_get_expr(polqual, polrelid), pg_get_expr(polwithcheck, polrelid)] into v_known
    from pg_policy where polrelid = 'public.attendance_votes'::regclass and polname = 'vote_close_check';
  drop policy "vote_close_check" on public.attendance_votes;

  if not (select relrowsecurity from pg_class where oid = 'public.attendance_votes'::regclass) then
    raise exception '13 멈춤: attendance_votes 의 RLS 가 꺼져 있다. 바꾼 것 없음';
  end if;
  if not exists (select 1 from pg_attribute where attrelid = 'public.matches'::regclass and attname = 'match_date' and atttypid = 'timestamptz'::regtype and attnotnull) then
    raise exception '13 멈춤: matches.match_date 가 예상(timestamptz not null)과 다르다. 바꾼 것 없음';
  end if;
  if (select count(*) from pg_policy where polrelid = 'public.attendance_votes'::regclass and polname in ('votes_insert_own', 'votes_update_own')) <> 2 then
    raise exception '13 멈춤: 투표 넣기·고치기 정책이 없다. 바꾼 것 없음';
  end if;
  for p in
    select polname, polcmd, polpermissive, polroles, pg_get_expr(polqual, polrelid) as q, pg_get_expr(polwithcheck, polrelid) as c
    from pg_policy where polrelid = 'public.attendance_votes'::regclass and polcmd <> 'r'
  loop
    if not p.polpermissive or p.polroles <> array[0::oid] or not coalesce(case
         when p.polname = 'votes_insert_own' and p.polcmd = 'a' then p.c = any (v_known)
         when p.polname = 'votes_update_own' and p.polcmd = 'w' then p.q = any (v_known) and p.c = any (v_known)
         when p.polname = 'votes_delete_own' and p.polcmd = 'd' then p.q = any (v_known)
       end, false) then
      raise exception '13 멈춤: 투표 정책 % 이(가) 예상과 다르다. 바꾼 것 없음', p.polname;
    end if;
  end loop;

  execute 'alter policy "votes_insert_own" on public.attendance_votes with check ' || v_new;
  execute 'alter policy "votes_update_own" on public.attendance_votes using ' || v_new || ' with check ' || v_new;
  if exists (select 1 from pg_policy where polrelid = 'public.attendance_votes'::regclass and polname = 'votes_delete_own') then -- 02 를 적용한 서버만
    execute 'alter policy "votes_delete_own" on public.attendance_votes using ' || v_new;
  end if;
end;
$$;
commit;
