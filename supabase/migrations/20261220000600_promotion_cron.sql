-- 20261220000600_promotion_cron.sql
-- 대기자 승격 알림 예약 발송 (Codex 재검수 #06 중간 2).
-- 계정 삭제·탈퇴·내보내기 cascade 로 생긴 승격은 앱이 notify-promotion 을 부르지 않는다.
-- pg_cron 이 매분, 아직 확정 안 된 승격이 있을 때만 pg_net 으로 notify-promotion 을 secret 키로 부르고,
-- Edge 는 secret 호출이면 모든 팀의 승격을 수거한다(claim_waitlist_promotions(null)).
--
-- 지연 상한: 정상이면 승격 기록 뒤 1분 이내(+ Edge 실행 시간) 푸시·알림함.
--   푸시 실패 건은 매분 재시도(최대 5회). Edge 가 확정 전에 멈추면 5분 잠금이 풀린 뒤 다음 분에 알림함만 확정 → 최대 약 6분.
--
-- 적용 전 운영자가 Vault 에 두 값을 넣어야 한다(값은 저장소에 두지 않음):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<sb_secret_... 키>', 'notify_promotion_secret');
-- 순서: 20261220000500 → notify-promotion 배포(auth: user|secret) → Vault 값 → 이 파일.
-- pg_cron·pg_net 이 없는 로컬 점검 DB(pglite·embedded-postgres)에서는 경고만 남기고 건너뛴다.
-- 운영 DB 에는 아직 적용하지 않음.

do $do$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise warning 'pg_cron/pg_net 없음: notify-promotion 예약 실행을 만들지 않음';
    return;
  end if;

  create extension if not exists pg_cron with schema pg_catalog;
  create extension if not exists pg_net with schema extensions;

  -- 같은 이름이면 덮어쓴다(재적용 안전)
  perform cron.schedule(
    'notify-promotion-sweep',
    '* * * * *',
    $cron$
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/notify-promotion',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_promotion_secret')
        ),
        body := '{}'::jsonb
      )
      where exists (
        -- 취소·재투표로 영영 못 보낼 기록(투표 시각이 바뀜)은 빼서 불필요한 호출을 막는다
        select 1 from public.waitlist_promotions p
        join public.attendance_votes v
          on v.match_id = p.match_id and v.team_member_id = p.team_member_id and v.updated_at = p.vote_at and v.status = 'attend'
        where p.notified_at is null
      )
    $cron$
  );
end
$do$;
