-- 승인 요청안. 운영에 적용하지 않았다. supabase/migrations 에도 넣지 않았다.
-- 한 기기의 푸시 토큰은 마지막에 로그인한 계정 하나에만 남긴다.
-- 지금은 연결이 끊긴 채 로그아웃하거나 로그인이 만료된 뒤 같은 폰에서 다른 사람이 로그인하면, 앞사람의 팀 알림이 그 폰으로 계속 간다.
-- 앱은 남의 행을 고칠 수 없어 서버가 해야 한다. 앱 변경은 필요 없다. 여러 번 실행해도 결과가 같다.
-- 점검: node scripts/check-server-10-11.mjs (로컬 pglite)
begin;
set local lock_timeout = '5s';

create or replace function public.release_push_token()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  update profiles set push_token = null where push_token = new.push_token and id <> new.id;
  return null;
end;
$$;
revoke execute on function public.release_push_token() from public, anon, authenticated;

drop trigger if exists profiles_release_push_token on public.profiles;
create trigger profiles_release_push_token
  after update of push_token on public.profiles
  for each row when (new.push_token is not null)
  execute function public.release_push_token();

commit;
