# 킥데이 Android 출시 체크리스트

- 작성·확인일: **2026-12-21** (외부 문서와 웹 페이지는 모두 이날 확인)
- 기준 코드: `master` `ad33500`
- 범위: Android 먼저 출시. iOS는 [맨 끝](#8-ios-이후-단계)에 짧게만 적었습니다.
- **배포, 스토어 제출, 운영 DB 적용은 각각 CEO가 따로 승인하기 전에는 하지 않습니다.** 이 문서를 만들면서 운영 DB에 접속하거나 콘솔을 바꾸지 않았습니다.
- 확인하지 못한 것은 **확인 필요**로 적었습니다. 모아 둔 목록은 [7-3](#7-3-확인-필요-목록)에 있습니다.

## 출시까지 남은 일

"막음"은 끝나지 않으면 출시할 수 없거나, 출시해도 주요 기능이 동작하지 않는 일입니다.

| # | 항목 | 현재 상태 | 담당 | 출시를 막나 | 먼저 끝나야 하는 일 |
|---|---|---|---|---|---|
| 1 | [운영 DB 상태 조회](#1-2-ceo가-실행할-조회-sql) | 안 함. 운영 DB가 지금 저장소와 다른 옛 구조일 가능성이 큼 | CEO | **막음** | 없음. **가장 먼저** |
| 2 | [운영 DB 정리·적용](#1-4-적용-순서-ceo-승인-뒤) | 안 함. 변환·권한 마이그레이션을 새로 만들어야 함 | 개발 (승인 CEO) | **막음** | 1, 백업, 복사본 연습 |
| 3 | [Edge Function 7개·secret·cron](#1-5-함께-배포할-것) | 운영에 배포된 버전 확인 필요 | 개발 (승인·키 입력 CEO) | **막음** | 2 |
| 4 | [번들 ID `com.kickday.app`](#2-번들-id--android-package) | **결정됨**. 코드는 `feature/bundle-id-kickday`에 있고 미병합 | 개발 | **막음** | 없음 |
| 5 | [Firebase/FCM 연결](#2-2-함께-확인할-곳) | master에 `google-services.json`이 없어 Android 푸시가 동작할 수 없음 | CEO(콘솔) + 개발 | **막음** | 4 |
| 6 | [카카오 로그인 중계 페이지](#3-1-카카오-로그인) | `kickday.app/auth/kakao`가 랜딩 페이지를 보여 줌. 앱으로 못 돌아옴 | 개발 (배포 승인 CEO) | **막음** | 웹 소스 합치기 |
| 7 | [카카오·네이버·구글 콘솔](#3-로그인지도-콘솔) | 콘솔 상태 확인 필요. 네이버는 검수 승인 필요 | CEO | **막음** | 네이버 검수는 동작하는 빌드가 먼저 |
| 8 | [메일 발송(SMTP)](#3-4-이메일-로그인) | 확인 필요. 기본 메일은 외부 사용자에게 안 감 | CEO + 개발 | **막음** | 없음 |
| 9 | [출시 전 앱 수정 묶음](#5-1-기기-확인-전에-고칠-것) | 초대 링크, 지도, 송금 앱, 알림 채널, 불필요한 권한 | 개발 | **막음** | 없음 |
| 10 | [총무 계정 삭제 시 팀 인계](#4-3-총무-계정-삭제-규칙) | **결정됨·개발 중** (`feature/admin-delete-team-handover`, 미병합) | 개발 | **막음** | DB 부분은 2와 같은 묶음으로 적용 |
| 11 | [약관·개인정보 문구](#4-약관개인정보처리방침계정-삭제) | 웹 3쪽은 열림. 앱 안 문구에 쓰지 않는 광고(AdMob)가 적혀 있음 | 개발 + CEO 검토 | **막음** | 10 |
| 12 | [실기기 검증](#5-실기기-검증) | 안 함 | CEO | **막음** | 2~10 |
| 13 | [Play 개발자 계정](#6-1-개발자-계정과-비공개-테스트) | 확인 필요 | CEO | **막음** | 없음. 본인 확인이 있으니 일찍 시작 |
| 14 | [스토어 그림·문구·양식·심사 계정](#6-play-스토어-등록) | 초안은 이 문서에 있음. 그림은 다시 만들어야 함 | 개발(초안) + CEO(입력) | **막음** | 13 |
| 15 | [AAB 빌드·서명](#6-8-빌드서명easjson) | `eas.json`은 있음. 빌드 안 함 | 개발 (승인 CEO) | **막음** | 2~11 |
| 16 | [비공개 테스트 12명·14일](#6-1-개발자-계정과-비공개-테스트) | 안 함. 2023-11-13 뒤 만든 개인 계정이면 필수 | CEO | **막음** (해당 시) | 12~15 |
| 17 | 매치데이 화면 (`feature/planet-matchday`) | 미병합. DB가 master와 충돌 | 개발 | 이번 출시에 넣을 때만 막음 | [1-6](#1-6-아직-병합-안-된-매치데이-마이그레이션) |

---

## 1. 운영 DB: 마이그레이션 이력 확인 (H-2)

### 1-1. 무엇이 문제인가

H-2는 "저장소의 마이그레이션 파일과 운영 DB에 실제로 적용된 것이 다를 수 있다"는 지적입니다. 저장소를 확인해 보니 파일 번호만 다른 문제가 아니었습니다.

- 저장소에 **서로 다른 두 계열**이 있습니다.
  - **현재 계열**: `master`의 `supabase/migrations/` 14개. 첫 파일을 뺀 13개는 "운영 DB 미적용"으로 적혀 있습니다.
  - **옛 계열**: `origin/feature/landing-v3`의 24개. 2026-07-28에 갈라졌습니다. 이 브랜치의 작업 기록 `docs/session-2026-08.md`에는 운영 DB에 이 계열을 적용했다고 적혀 있습니다.
- 같은 기록에 "`supabase db push`는 쓸 수 없다. CLI 추적 테이블이 비어 있어서"라고 적혀 있습니다. SQL Editor로 직접 실행한 변경은 이력에 남지 않기 때문입니다([Supabase 문서](https://supabase.com/docs/guides/deployment/database-migrations)). 즉 **이력이 비어 있어도 표는 있을 수 있습니다.**
- 옛 기록에는 어느 파일에도 없이 콘솔에서만 만든 것(`leave_team()`, `team_members.left_at` 등)도 나옵니다.

위 내용은 옛 기록을 읽은 것이고, 지금 운영 DB의 상태는 아래 조회로만 알 수 있습니다.

로컬 시험 DB(PGlite)에서 미리 돌려 본 결과입니다. 운영 DB는 쓰지 않았습니다.

| 시험 | 결과 |
|---|---|
| 옛 계열, 경기 0건 → master 나머지 13개 | 모두 적용됨 |
| 옛 계열, **경기 1건 이상** → master 나머지 13개 | `20261219000400_match_type.sql` **실패**. 옛 값(`정기전` 등)이 새 규칙(`intra`/`external`)에 걸림 |
| master 14개 → `feature/planet-matchday` 2개 | **둘 다 실패**. `match_goals`라는 같은 이름의 다른 표가 이미 있음 |

> **`20260727_kickday_redesign.sql`은 운영 DB에서 다시 실행하지 마세요.** 정산 표(`settlements`, `payments`)를 지우고 새로 만드는 문장이 들어 있습니다.

### 1-2. CEO가 실행할 조회 SQL

Supabase 대시보드 → 운영 프로젝트 → SQL Editor에서 **하나씩** 붙여 넣고 실행한 뒤 결과를 CSV로 내려받거나 캡처해 주세요. 모두 읽기 전용 `SELECT`이고, 이름·전화번호·계좌·키 값은 나오지 않습니다.

**조회 1. 이력 표가 있는지**

```sql
select to_regclass('supabase_migrations.schema_migrations') as 이력표;
```

**조회 2. 이력에 적힌 것** (조회 1이 `NULL`이면 건너뜁니다. 실행해도 "relation does not exist" 오류만 나고 바뀌는 것은 없습니다.)

```sql
-- 이력표가 있을 때만
select version, name
from supabase_migrations.schema_migrations
order by version;
```

**조회 3. 실제로 있는 것** (이력과 상관없이 표·컬럼·함수·정책·트리거를 직접 확인합니다)

```sql
with t(계열, 파일, 종류, 대상) as (values
  ('1 공통', '20260727_kickday_redesign', '표', 'settlement_shares'),
  ('1 공통', '20260727_kickday_redesign', '표', 'team_settings'),
  ('1 공통', '20260727_kickday_redesign', '컬럼', 'matches.capacity'),
  ('1 공통', '20260727_kickday_redesign', '정책', 'settlements.settlements_write_admin'),
  ('1 공통', '20261219000100_vote_order_realtime (옛 계열 20260828에도 있음)', '트리거', 'attendance_votes.attendance_votes_touch_updated_at'),
  ('2 master', '20261218_security_rls', '표', 'invite_attempts'),
  ('2 master', '20261218_security_rls', '함수', 'create_settlement(uuid,integer,jsonb,text,text,text,text)'),
  ('2 master', '20261218_security_rls', '트리거', 'settlement_shares.settlement_shares_guard_self_update'),
  ('2 master', '20261218_security_rls', '함수 내용', 'join_team_by_invite|invite_attempts'),
  ('2 master', '20261219000200_match_booking_settlement', '표', 'match_bookings'),
  ('2 master', '20261219000200_match_booking_settlement', '컬럼', 'settlements.booking_fee'),
  ('2 master', '20261219000200_match_booking_settlement', '정책', 'match_bookings.match_bookings_select'),
  ('2 master', '20261219000200_match_booking_settlement', '트리거', 'settlements.settlements_link_booking'),
  ('2 master', '20261219000300_team_sport', '컬럼', 'teams.sport'),
  ('2 master', '20261219000300_team_sport', '함수', 'create_team(text,text)'),
  ('2 master', '20261219000400_match_type', '컬럼', 'matches.opponent_name'),
  ('2 master', '20261219000400_match_type', '제약', 'matches.matches_opponent_name_check'),
  ('2 master', '20261219000500_booking_link', '표', 'favorite_venues'),
  ('2 master', '20261219000500_booking_link', '컬럼', 'match_bookings.booking_url'),
  ('2 master', '20261219000500_booking_link', '함수', 'save_match_booking(uuid,text,integer,text,text,text)'),
  ('2 master', '20261220000100_account_deletion', '함수', 'delete_my_account()'),
  ('2 master', '20261220000200_match_records', '표', 'match_games'),
  ('2 master', '20261220000200_match_records', '컬럼', 'match_goals.game_id'),
  ('2 master', '20261220000200_match_records', '정책', 'match_goals.match_goals_write_admin'),
  ('2 master', '20261220000200_match_records', '표', 'team_member_records'),
  ('2 master', '20261220000500_waitlist_promotions', '표', 'waitlist_promotions'),
  ('2 master', '20261220000500_waitlist_promotions', '트리거', 'attendance_votes.attendance_votes_record_promotion'),
  ('2 master', '20261220000700_promotion_push_state', '컬럼', 'waitlist_promotions.attempts'),
  ('2 master', '20261220000700_promotion_push_state', '트리거', 'attendance_votes.attendance_votes_forbid_move'),
  ('2 master', '20261220000800_promotion_claim_owner', '컬럼', 'waitlist_promotions.claim_id'),
  ('2 master', '20261220000800_promotion_claim_owner', '함수', 'finish_waitlist_promotions(uuid,uuid[],uuid[])'),
  ('2 master', '20261220000900_last_admin_guard', '트리거', 'team_members.team_members_guard_last_admin'),
  ('3 옛 계열', '20260812_announcement_reads', '표', 'announcement_reads'),
  ('3 옛 계열', '20260814_profile_fields', '컬럼', 'profiles.phone'),
  ('3 옛 계열', '20260815_board', '표', 'posts'),
  ('3 옛 계열', '20260819_match_scores', '표', 'match_scores'),
  ('3 옛 계열', '20260824_account_deletion_status', '함수', 'account_deletion_status()'),
  ('4 콘솔에서만', '(파일 없음)', '컬럼', 'team_members.left_at'),
  ('4 콘솔에서만', '(파일 없음)', '컬럼', 'team_members.removed_at'),
  ('4 콘솔에서만', '(파일 없음)', '표', 'team_members_active'),
  ('4 콘솔에서만', '(파일 없음)', '함수 이름', 'leave_team'),
  ('4 콘솔에서만', '(파일 없음)', '함수 이름', 'remove_member'),
  ('4 콘솔에서만', '(파일 없음)', '함수 이름', 'rotate_invite_code'),
  ('5 미병합 매치데이', 'planet-matchday 20261220000100', '표', 'match_checkins'),
  ('5 미병합 매치데이', 'planet-matchday 20261220000100', '컬럼', 'match_goals.match_id'),
  ('5 미병합 매치데이', 'planet-matchday 20261220000100', '표', 'match_mvp_votes'),
  ('5 미병합 매치데이', 'planet-matchday 20261220000200', '함수', 'match_is_over(uuid)')
)
select 계열, 파일, 종류, 대상,
  case when (case 종류
    when '표' then to_regclass('public.' || 대상) is not null
    when '함수' then to_regprocedure('public.' || 대상) is not null
    when '함수 이름' then exists (
      select 1 from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname = 대상)
    when '함수 내용' then exists (
      select 1 from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname = split_part(대상, '|', 1)
        and strpos(p.prosrc, split_part(대상, '|', 2)) > 0)
    when '컬럼' then exists (
      select 1 from pg_attribute a
      where a.attrelid = to_regclass('public.' || split_part(대상, '.', 1))
        and a.attname = split_part(대상, '.', 2) and a.attnum > 0 and not a.attisdropped)
    when '정책' then exists (
      select 1 from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = split_part(대상, '.', 1)
        and p.policyname = split_part(대상, '.', 2))
    when '트리거' then exists (
      select 1 from pg_trigger g
      where g.tgrelid = to_regclass('public.' || split_part(대상, '.', 1))
        and g.tgname = split_part(대상, '.', 2))
    when '제약' then exists (
      select 1 from pg_constraint c
      where c.conrelid = to_regclass('public.' || split_part(대상, '.', 1))
        and c.conname = split_part(대상, '.', 2))
  end) then '있음' else '없음' end as 상태
from t
order by 계열, 파일, 종류, 대상;
```

**조회 4. 적용할 때 걸릴 것** (건수와 설정만 나옵니다)

```sql
select '경기 종류 "' || coalesce(to_jsonb(m) ->> 'match_type', '(컬럼 없음)') || '" 건수' as 항목,
       count(*)::text as 값
from public.matches m group by 1
union all
select 'match_type 기본값', coalesce((
  select pg_get_expr(d.adbin, d.adrelid) from pg_attrdef d
  join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
  where d.adrelid = to_regclass('public.matches') and a.attname = 'match_type'), '(없음)')
union all select '팀 수', count(*)::text from public.teams
union all select '회원 수', count(*)::text from public.profiles
union all select '정산 수', count(*)::text from public.settlements
union all
select '총무의 멤버 삭제 정책(team_members_delete_admin)', case when exists (
  select 1 from pg_policies where schemaname = 'public'
    and tablename = 'team_members' and policyname = 'team_members_delete_admin')
  then '있음' else '없음' end
union all
select '확장 ' || x.n, case when e.extname is null then '꺼짐' else '켜짐' end
from (values ('pg_cron'), ('pg_net'), ('supabase_vault')) x(n)
left join pg_extension e on e.extname = x.n
union all
select '앱 읽기 권한: ' || c.relname,
       case when has_table_privilege('authenticated', c.oid, 'SELECT') then '있음' else '없음' end
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
order by 1;
```

**조회 5. 예약 작업과 보관 키 이름** (조회 4에서 `pg_cron`과 `supabase_vault`가 둘 다 켜짐일 때만. 키 **값**은 나오지 않습니다)

```sql
-- pg_cron, supabase_vault 가 켜져 있을 때만
select '예약 작업' as 종류, jobname::text as 이름, schedule || ' / 켜짐=' || active::text as 상태
from cron.job
union all
select '보관 키 이름', name, '있음' from vault.secrets
order by 1, 2;
```

SQL로 볼 수 없는 것은 대시보드에서 캡처해 주세요: Edge Functions 목록(이름·마지막 배포일), Edge Function Secrets **이름만**, Authentication → URL Configuration, 현재 요금제와 Backups 화면.

### 1-3. 결과별 판단

이력(조회 2)과 실제(조회 3)를 파일 단위로 맞춰 봅니다. `20261220000600_promotion_cron`은 표를 만들지 않으므로 조회 5의 `notify-promotion-sweep`으로 확인합니다.

| 이력 | 실제 | 뜻 | 다음 할 일 |
|---|---|---|---|
| 있음 | 모두 있음 | 정상 적용 | 손대지 않음 |
| 없음 | 모두 있음 | SQL Editor로 직접 적용함 | 내용이 파일과 같은지 비교한 뒤, 승인받아 이력만 "적용됨"으로 고침 |
| 있음 | 없음·일부만 | 중간 실패했거나 나중에 지워짐 | 멈춤. 빠진 것만 채우는 새 마이그레이션을 만듦 |
| 없음 | 일부만 | 직접 일부만 실행함 | 멈춤. 위와 같음 |
| 없음 | 없음 | 미적용 | 1-4 순서로 적용할 대상 |

"있음"은 이름이 있다는 뜻일 뿐, 내용까지 같다는 보장은 아닙니다. 이력을 고치기 전에 개발이 스키마를 내려받아 비교해야 합니다.

전체 모습에 따라 갈 길이 달라집니다.

| 조회 3·4 결과 | 판단 | 갈 길 |
|---|---|---|
| `1 공통`만 있고 나머지는 없음 | 저장소 설명과 같음 | 1-4 그대로 |
| `3 옛 계열`이나 `4 콘솔에서만`이 하나라도 있음 | **옛 계열 DB**. 가능성이 가장 큼 | **그대로 적용 금지.** 변환 마이그레이션부터 만듦. 새 프로젝트로 시작할지도 결정 ([7-2](#7-2-ceo-결정이-필요한-것)) |
| 경기 종류에 `intra`·`external`이 아닌 값이 있음 (`(컬럼 없음)`은 괜찮음) | `20261219000400`이 실패함 | 그 전에 값과 기본값을 바꾸는 마이그레이션 필요 |
| `left_at`·`removed_at`이 있음 | 탈퇴 기록을 남기는 방식 | master 앱은 이 컬럼을 모름. 나간 사람이 다시 보이고 `join_team_by_invite`가 덮여 강퇴 차단이 풀릴 수 있음 → 통합 설계 필요 |
| 멤버 삭제 정책 "없음" | 앱의 멤버 내보내기(`src/features/team/services/teamService.ts`)가 오류 없이 0건 처리됨 | 정책 복구나 함수 방식으로 통일 |
| `5 미병합 매치데이`가 있음 | 미병합 코드가 운영에 들어감 | 멈추고 개발에 알림 |

"앱 읽기 권한"이 `없음`인 표는 앱에서 열리지 않습니다. master의 새 표 5개(`match_bookings`, `favorite_venues`, `match_games`, `match_game_scores`, `match_goals`)에는 `GRANT` 문이 없습니다. Supabase는 2026-10-30부터 기존 프로젝트에서도 새 표에 권한을 자동으로 주지 않으므로([변경 공지](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically)) **권한 마이그레이션을 추가해야 합니다.** 단, `invite_attempts`와 `waitlist_promotions`는 일부러 막아 둔 표라 `없음`이 맞습니다.

### 1-4. 적용 순서 (CEO 승인 뒤)

1. **백업**. 자동 백업은 유료 요금제(Pro 이상)에서만 매일 되고, 무료는 `supabase db dump`로 직접 받아야 합니다. Storage의 사진 파일은 DB 백업에 들어가지 않습니다([백업 문서](https://supabase.com/docs/guides/platform/backups)). 역할·스키마·데이터를 각각 받고, 파일이 열리는지 확인합니다. 회원 정보가 들어 있으니 저장소에 올리지 않습니다.
2. **복사본에서 연습**. 별도 개발 프로젝트에 백업을 복원하고 아래 순서를 끝까지 돌려 봅니다.
3. **새 마이그레이션 준비**(개발). 경기 종류 변환, 새 표 권한, 옛 계열 통합, 총무 삭제 규칙.
4. **이력 정리**. 1-3에서 "실제로 다 있음"으로 확인된 파일만 `supabase migration repair --status applied <번호>`로 맞춥니다. 이 명령은 이력만 바꾸고 표는 바꾸지 않습니다. 이력을 맞추기 전에 `supabase db push`를 실행하면 `20260727`부터 다시 돌리려고 합니다. 옛 계열 파일은 8자리 날짜가 겹치는 것이 많아(예: `20260814` 5개) 그대로 이력에 올릴 수 없으니 개발이 하나로 합친 기준 파일을 만듭니다. CLI v3부터는 원격 DB에 쓰려면 `--remote`를 붙여야 합니다.
5. **번호 순서대로 적용**. 새로 만들 파일의 번호도 이 순서에 맞춥니다.

   | 순서 | 파일 | 주의 |
   |---|---|---|
   | 1 | `20261218_security_rls` | 옛 `join_team_by_invite`를 덮어씀 |
   | 2 | `20261219000100`, `000200`, `000300` | 새 앱의 팀 만들기는 `000300`의 `create_team(이름, 종목)`이 필요 |
   | 3 | **(새로 만들 것) 경기 종류 변환** | `000400` 앞에 와야 함. 기본값도 바꿈 |
   | 4 | `20261219000400`, `000500` | |
   | 5 | `20261220000100`, `000200` | 계정 삭제, 경기 기록 |
   | 6 | `20261220000500` | 이어서 Vault 값 2개를 넣음 (1-5) |
   | 7 | `20261220000600` ~ `000900` | 한 번에 끝내고 바로 `notify-promotion` 배포. 현재 함수 코드는 `000800`의 새 함수 모양에 맞춰져 있음 |
   | 8 | **(새로 만들 것) 새 표 권한**, 총무 삭제 규칙 | 총무 삭제 규칙은 `000900`의 동작을 바꿈 |

6. **조회 3·4를 다시 실행**해 `2 master`가 모두 "있음"인지 확인합니다.
7. 새 앱을 설치해 [5절](#5-실기기-검증)을 확인합니다. DB를 바꾸면 **이미 설치된 옛 앱은 일부 기능이 안 될 수 있으니** 쓰는 사람이 있으면 먼저 알립니다.

문제가 생기면 멈추고 1의 백업으로 되돌립니다. `DROP`으로 하나씩 되돌리지 않습니다.

### 1-5. 함께 배포할 것

| Edge Function | 필요한 secret (이름만) | 호출할 수 있는 쪽 (`index.ts`) | 배포 때 주의 |
|---|---|---|---|
| `kakao-login` | `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET` | publishable/secret 키 | |
| `naver-login` | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | publishable/secret 키 | README 목록에 없음 |
| `search-places` | `KAKAO_CLIENT_ID` | 로그인 사용자 | |
| `fetch-weather` | `KMA_SERVICE_KEY`, `WEATHER_RELAY_URL`, `WEATHER_RELAY_SECRET` | 로그인 사용자 | AWS 서울 중계 서버도 살아 있어야 함 |
| `notify-team` | 없음 | 로그인 사용자 (총무만) | |
| `notify-promotion` | 없음 | 로그인 사용자 또는 secret 키 | **JWT 검사 끔**. cron이 키로 부름. README 목록에 없음 |
| `invite-redirect` | 없음 | 누구나 | **JWT 검사 끔** |

- 저장소에 `supabase/config.toml`이 없어서 "JWT 검사 끔"은 배포할 때 직접 지정해야 합니다([함수 인증 문서](https://supabase.com/docs/guides/functions/auth)). 로그인 함수 2개도 배포 뒤 로그인 전 상태에서 호출되는지 확인합니다.
- 앱의 `EXPO_PUBLIC_SUPABASE_ANON_KEY`에는 이름이 `default`인 **publishable 키**를 넣어야 합니다. 함수가 새 키 방식만 받습니다([키 전환 문서](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)).
- **cron**: `notify-promotion-sweep`이 1분마다 대기자 승격 알림을 보냅니다(`supabase/migrations/20261220000600_promotion_cron.sql`). 먼저 [Vault](https://supabase.com/docs/guides/database/vault)에 `project_url`과 `notify_promotion_secret`을 넣습니다. 값은 문서나 채팅에 적지 않습니다.
- 배포 순서: DB → 함수 → 새 앱.

### 1-6. 아직 병합 안 된 매치데이 마이그레이션

`feature/planet-matchday`의 두 파일은 **위 적용 순서에 넣지 않습니다.**

| 파일 | 문제 |
|---|---|
| `20261220000100_matchday_records.sql` | master의 `20261220000100_account_deletion.sql`과 **번호가 같음**. `match_goals` 표 이름도 같은데 구조가 다름 |
| `20261220000200_matchday_match_over.sql` | master의 `20261220000200_match_records.sql`과 **번호가 같음**. 위 파일이 먼저 성공해야 함 |

병합하기 전에 개발이 번호를 새로 매기고 골 기록 표를 하나로 합쳐야 합니다.

---

## 2. 번들 ID / Android package

**결정됨 (CEO, 2026-12-21): Android·iOS 모두 `com.kickday.app`**

### 2-1. 현재 값

| 항목 | master (`app.json`) | 상태 |
|---|---|---|
| `android.package`, `ios.bundleIdentifier` | `com.futsalclub.app` | `feature/bundle-id-kickday`(`c5b845e`)에서 바꿈. 미병합 |
| `scheme` | `kickday` | **예전 불일치는 해결됨.** 중계 페이지도 `kickday://`이고 `scripts/check-app-scheme.mjs`가 검사함 |
| `slug` | `futsal-club` | EAS 내부 이름. 바꿀 필요 없음 |

Play에 **처음 올린 뒤에는 패키지 이름을 바꿀 수 없고**, 한 번 쓴 이름은 지우거나 다시 쓸 수 없습니다([Play 도움말](https://support.google.com/googleplay/android-developer/answer/9859152)). 폰에서는 패키지 이름이 다르면 다른 앱입니다. `com.futsalclub.app`으로 설치한 시험 앱은 직접 지워야 합니다.

### 2-2. 함께 확인할 곳

| 곳 | 할 일 | 담당 |
|---|---|---|
| `app.json` | 위 브랜치 병합 | 개발 |
| Firebase / FCM | `com.kickday.app` Android 앱을 등록하고 `google-services.json`을 받아 `android.googleServicesFile`에 연결. 옛 브랜치 `feature/landing-v3`에 이 패키지용 파일이 있으니 같은 프로젝트를 계속 쓸지 확인 | CEO + 개발 |
| EAS 푸시 키 | FCM V1 서비스 계정 키를 EAS에 등록([Expo 문서](https://docs.expo.dev/push-notifications/fcm-credentials/)). 저장소에는 넣지 않음 | CEO |
| EAS 서명 키 | 패키지별로 따로 있음. 옛 기록에는 `com.kickday.app` 키가 EAS에 있다고 적힘 → 확인하고 백업 | 개발 + CEO |
| `kickday.app/.well-known/assetlinks.json` | 이미 `com.kickday.app`으로 열림. **Play 앱 서명 키 지문을 추가**해야 함 | 개발 |
| https 링크로 앱 열기 | master `app.json`에 `intentFilters`가 없어 https 링크가 앱을 바로 열지 않음. 로그인은 `kickday://`를 써서 상관없음. 초대 링크에 쓸지 결정 | 개발 |
| Supabase 리다이렉트 | Redirect URLs에 `kickday://auth-callback`, `https://kickday.app/auth/confirm`, `https://kickday.app/auth/reset`. 목록에 없으면 Site URL로 보내짐([문서](https://supabase.com/docs/guides/auth/redirect-urls)) | CEO |
| 카카오·네이버·구글 콘솔 | 지금 로그인 방식은 패키지 이름을 쓰지 않음. 바꿀 것 없음 ([3절](#3-로그인지도-콘솔)) | – |
| **바꾸면 안 되는 것** | `kakao-login`, `naver-login`의 `@users.futsalclub.app`. 소셜 회원을 구분하는 내부 값이라 바꾸면 **기존 회원이 새 회원이 됨** | – |

---

## 3. 로그인·지도 콘솔

모든 소셜 로그인은 폰 브라우저를 열었다가 앱으로 돌아오는 방식입니다(`src/features/auth/services/authService.ts`). 카카오·네이버·구글의 Android SDK는 쓰지 않습니다.

### 3-1. 카카오 로그인

| 항목 | 필요한 값 | 필요한가 |
|---|---|---|
| 카카오 로그인 사용 | ON (꺼져 있으면 KOE004) | 필요 |
| Redirect URI | `https://kickday.app/auth/kakao` (다르면 KOE006). 앱 → 플랫폼 키 → REST API 키에서 등록 | 필요 |
| Client Secret | 켜고 Supabase secret `KAKAO_CLIENT_SECRET`에 저장 | 필요 |
| 동의항목 | 닉네임(`profile_nickname`), 프로필 사진(`profile_image`) | 필요 |
| 비즈앱 | 이메일 등 추가 정보를 받지 않으므로 필요 없음 | 불필요 |
| **Android 키 해시** (디버그·업로드·Play 서명 키) | 카카오 Android SDK를 쓸 때만 필요 | **지금은 불필요** |
| **Android 패키지명** | 위와 같음 | **지금은 불필요** |

- 나중에 카카오톡 앱 로그인 같은 SDK 기능을 넣으면 `com.kickday.app`과 **키 해시 세 종류**(디버그, 업로드, Play 앱 서명)를 모두 등록해야 합니다. Play가 다시 서명하므로 업로드 키만 등록하면 스토어 설치본에서 실패합니다. Play 서명 키 값은 첫 업로드 뒤 Play Console에서 볼 수 있습니다.
- 공식 문서: [설정](https://developers.kakao.com/docs/ko/kakaologin/prerequisite), [REST API](https://developers.kakao.com/docs/ko/kakaologin/rest-api), [Android 키 해시](https://developers.kakao.com/docs/ko/android/getting-started), [앱·비즈앱](https://developers.kakao.com/docs/ko/app-setting/app)

> **지금 master로 만든 앱은 카카오 로그인이 끝까지 되지 않습니다.** 2026-12-21에 `https://kickday.app/auth/kakao`를 열어 보니 중계 페이지가 아니라 랜딩 페이지가 나왔습니다. 네이버용(`/auth/naver`)은 정상입니다.
>
> 고칠 때 **master의 `web/`만 배포하면 안 됩니다.** master에는 카카오 페이지 하나만 있고, 약관·개인정보·계정 삭제 등 나머지 사이트는 `feature/landing-v3`에 있습니다. 하나만 올리면 나머지가 사라집니다. 두 소스를 합친 뒤 배포합니다.

### 3-2. 네이버 로그인

| 항목 | 필요한 값 |
|---|---|
| 사용 API | 네이버 로그인. 앱이 저장하는 정보는 별명(없으면 이름)과 프로필 사진(`supabase/functions/naver-login/index.ts`) |
| 서비스 환경 | 웹. 서비스 URL `https://kickday.app`, Callback URL `https://kickday.app/auth/naver` |
| Android 패키지명 | 불필요 (SDK 미사용) |
| 앱 환경 변수 | `EXPO_PUBLIC_NAVER_CLIENT_ID`. `.env.example`과 README에 빠져 있으니 EAS에 잊지 말고 넣기 |
| **검수** | **필수.** 승인 전에는 콘솔에 등록한 아이디만 로그인할 수 있음 |

공식 문서: [개발 가이드](https://developers.naver.com/docs/login/devguide/devguide.md), [검수 안내](https://developers.naver.com/docs/login/verify/verify.md). 앱에서 네이버 로그인이 동작하면 바로 신청합니다. 소요 기간은 확인 필요.

### 3-3. 구글 로그인

| 항목 | 필요한 값 |
|---|---|
| Google Cloud OAuth 클라이언트 | **웹 애플리케이션** 유형. Android 유형과 SHA-1은 지금 불필요 |
| 승인된 리디렉션 URI | Supabase 대시보드의 Google 제공자 화면에 나오는 콜백 URL |
| Supabase | Google 제공자 ON, 클라이언트 ID·비밀번호 입력 |
| 동의 화면 게시 상태 | **프로덕션**. "테스트"면 등록한 100명까지만 됨([Google 도움말](https://support.google.com/cloud/answer/15549945)) |

### 3-4. 이메일 로그인

가입 확인과 비밀번호 재설정 메일이 필요합니다. Supabase 기본 메일은 **프로젝트 팀원에게만, 시간당 2통**만 보냅니다. 외부 메일 서비스를 [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)로 연결해야 합니다. 연결 직후 한도는 시간당 30통이니 필요하면 올립니다. 현재 연결 여부는 확인 필요.

### 3-5. 카카오맵

| 항목 | 할 일 |
|---|---|
| 카카오맵 사용 설정 | ON |
| JavaScript 키 | SDK 도메인에 `https://kickday.app` 등록 |
| 앱 환경 변수 | `EXPO_PUBLIC_KAKAO_MAPS_JS_KEY` |
| 코드 | 지도 화면(`src/features/attendance/components/PlaceDetailModal.tsx`)에 `baseUrl`이 없어 도메인을 등록해도 지도가 안 뜰 수 있음. 옛 브랜치는 `baseUrl`을 `https://kickday.app`으로 넣어 해결했다고 기록함 → master에도 필요 |
| 무료 사용량 | 개발자 계정에서 처음 켠 앱에만 제공([문서](https://developers.kakao.com/docs/ko/getting-started/quota)) |

---

## 4. 약관·개인정보처리방침·계정 삭제

### 4-1. 링크와 페이지

앱 안 위치: 팀 탭 맨 아래와 팀이 없을 때의 첫 화면(`src/features/account/AccountLinks.tsx`). 이메일 가입 화면에는 전문(`src/features/auth/terms.ts`)이 뜹니다. 로그인 화면의 안내 문장은 눌러지지 않습니다.

| 주소 | 2026-12-21 확인 |
|---|---|
| `https://kickday.app/terms/` | 열림 |
| `https://kickday.app/privacy/` | 열림. 시행일 2026-10-01 |
| `https://kickday.app/delete-account/` | 열림. 앱 없이 메일로 삭제를 요청할 수 있음 → Play의 **웹 삭제 경로 요건**([문서](https://support.google.com/googleplay/android-developer/answer/13327111))에 맞음. Play에는 이 주소를 입력 |

### 4-2. 실제 앱과 다른 점

| 문서에 적힌 것 | 실제 (master) | 고칠 곳 |
|---|---|---|
| 앱 안 전문: Google AdMob, 광고 ID 수집 | 광고 SDK 없음. 웹 방침도 광고 ID를 쓰지 않는다고 함 | `terms.ts`. **꼭 고침** (데이터 보안 답안과 충돌) |
| 앱 안 전문: 마케팅 수신을 앱 설정에서 끌 수 있음 | 그런 설정이 없음 | `terms.ts` 문구를 고치거나 동의 항목 삭제 |
| 삭제 안내: "설정 > 회원 탈퇴", 게시글·댓글·등번호 | 팀 탭 맨 아래 "계정 삭제". 게시판·등번호 없음 | 웹 삭제 페이지 |
| (빠짐) 정산에 적는 비회원 이름 | `guest_name`으로 저장 | 개인정보처리방침 |
| (빠짐) 공지·설문 내용, 예약 메모 | 저장함 | 개인정보처리방침 |
| 외부 서비스 | Supabase, 카카오(로그인·장소·지도), 네이버, 구글, Expo·Google FCM(푸시), 기상청(AWS 서울 중계로 좌표 전달) | 처리방침의 위탁·국외 이전 항목과 하나씩 대조 |

추가로 볼 것:

- 소셜 로그인 사용자는 약관 동의와 만 14세 확인 화면을 거치지 않고, 동의 기록도 저장되지 않습니다.
- `terms.ts` 머리말에 법률 검토 전 초안이라고 적혀 있습니다. 법률 검토 여부와 위치기반서비스 신고 대상인지는 확인 필요입니다. 법률 판단이라 이 문서에서 결론을 내리지 않았습니다.

### 4-3. 총무 계정 삭제 규칙

**결정됨 (CEO, 2026-12-21), 개발 중**: 총무가 계정을 삭제하면 팀은 다른 운영진에게 넘기고, 운영진이 없으면 팀을 삭제합니다. `feature/admin-delete-team-handover`에서 작업 중이고 아직 병합되지 않았습니다.

병합할 때 함께 바꿀 것:

- 앱의 "총무가 나뿐이에요" 안내, 약관 4조 ④, 웹 삭제 페이지. 지금은 "먼저 총무를 넘겨야 한다", "만든 팀은 남는다"는 내용이라 새 규칙과 반대입니다.
- 삭제 전 확인창에 **팀과 기록이 함께 지워질 수 있다**는 점을 알려야 합니다.

---

## 5. 실기기 검증

기존 [Android 실기기 확인 체크리스트](./android-device-checklist.md)를 먼저 합니다(아이콘, 약관, 푸시, 알림 탭 이동, 대기자 승격, 타이머, 로그아웃 정리). 그 문서의 "유일한 총무 삭제 차단" 항목은 [4-3](#4-3-총무-계정-삭제-규칙) 결정으로 옛 내용이 됐습니다. 여기에는 **빠진 것과 더 확인할 것만** 적습니다.

### 5-1. 기기 확인 전에 고칠 것

코드를 읽어 찾은 것입니다. 먼저 고쳐야 같은 확인을 두 번 하지 않습니다.

| 문제 | 근거 | 영향 |
|---|---|---|
| 초대 링크가 앱을 열지 못할 가능성 | `invite-redirect`가 HTML을 보내는데, Supabase는 자체 도메인이 아니면 HTML을 일반 글자로 바꿔 보냄([제한 문서](https://supabase.com/docs/guides/functions/limits)). 링크는 `src/features/team/screens/TeamHomeScreen.tsx`에서 만듦 | 초대받은 사람에게 코드 글자만 보임. `kickday.app`으로 옮기는 것을 추천 |
| 송금 앱 버튼 | `SendMoneySheet.tsx`가 설치 여부를 묻지만 Android 11 이상에 필요한 [`<queries>` 선언](https://reactnative.dev/docs/linking)이 없음 | 토스·은행 앱이 있어도 없다고 나옴. 계좌 복사는 됨 |
| 알림 채널 없음 | `pushService.ts`가 채널을 만들지 않고 권한을 요청. Android 13 이상은 채널이 먼저 있어야 함([Expo 문서](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/)) | 권한 창이 안 뜰 수 있음 |
| 쓰지 않는 권한 | `app.json`의 `expo-audio`를 기본값으로 써서 **마이크**와 **백그라운드 재생** 권한이 들어감 | 스토어에 마이크 권한이 보이고, 백그라운드 재생은 Play에 별도 신고([문서](https://support.google.com/googleplay/android-developer/answer/13392821))가 필요. `recordAudioAndroid`와 `enableBackgroundPlayback`을 끄는 것을 추천 |
| 지도 `baseUrl` 없음 | [3-5](#3-5-카카오맵) | 지도가 안 뜰 수 있음 |
| `expo-asset`이 `package.json`에 없음, `expo` 57.0.6 | 2026-12 시스템 점검 보고서. 57.0.9 이상 권장 | 스토어용 빌드에서 충돌·메모리 문제 가능 |

### 5-2. 준비

- `com.kickday.app` 빌드, 폰 2대(총무 A, 멤버 B). 가능하면 Android 13 이상 1대와 Android 11 이하 또는 느린 폰 1대.
- 소셜 로그인은 콘솔에 개발자·테스터로 등록되지 않은 계정으로도 한 번 확인합니다. 네이버는 검수 승인 뒤에 확인합니다.
- 마지막 확인은 **Play에서 설치한 앱**으로 합니다. 직접 설치한 APK와 서명이 다릅니다.

### 5-3. 확인 순서

시간 기준(5분, 1분 등)은 이 문서에서 정한 목표값입니다.

| 순서 | 할 일 | 통과 기준 |
|---|---|---|
| 1 | 새로 설치하고 첫 실행 | 충돌 없이 소개 화면 → 로그인 화면. 행성이 보임 |
| 2 | **카카오** 로그인 (카카오톡 있는 폰 / 없는 폰) | 브라우저가 닫히고 앱으로 돌아옴. 이름이 맞음 |
| 3 | **네이버** 로그인 | 위와 같음 |
| 4 | **구글** 로그인 | 위와 같음 |
| 5 | **이메일** 가입 → 메일 확인 → 로그인 | 메일이 5분 안에 오고, 링크를 누른 뒤 로그인됨 |
| 6 | 이메일 비밀번호 재설정 | 새 비밀번호로 로그인되고 옛 비밀번호는 거절됨 |
| 7 | 로그인 도중 취소하고 다시 시도 | 버튼이 멈추지 않고 다시 눌림 |
| 8 | 앱을 완전히 끄고 다시 켬 | 로그인이 유지됨 |
| 9 | 팀 만들기 → 카카오톡으로 **초대 링크** 보내기 → B가 누름 | B의 앱이 열리고 팀에 들어갈 수 있음. 앱이 없는 폰에서도 안내 화면이 제대로 보임 |
| 10 | 알림 권한 창 | Android 13 이상에서 창이 뜸. "거부"해도 앱은 계속 쓸 수 있음 |
| 11 | **푸시**: 기존 체크리스트 3·4절 | 앱을 최근 앱 목록에서 닫아도 1분 안에 옴 |
| 12 | **계정 전환**: 한 폰에서 A 로그아웃 → B 로그인 → A와 B에게 각각 알림 | A의 팀·정산이 보이지 않음. 이 폰에는 B 알림만 옴. A로 다시 로그인하면 A 알림이 다시 옴 |
| 13 | **타이머**: 1분 시작 → 화면 끔 | 알림이 옴. 늦으면 몇 초인지 기록(정확한 알람 권한이 없어 늦을 수 있음). 돌아왔을 때 남은 시간이 맞음 |
| 14 | 배터리 절약을 켜고 13 반복 | 알림이 옴. 몇 분 늦는지 기록 |
| 15 | **위치 권한** 허용 | 가까운 구장이 거리와 함께 나옴 |
| 16 | 위치 권한 "대략적 위치만", "거부", 두 번 거부 | 멈추지 않고 이름 검색을 쓸 수 있음 |
| 17 | GPS를 끄거나 실내에서 구장 찾기 | 15초쯤 안에 안내가 나옴. 계속 돌지 않음 |
| 18 | 구장 상세 **지도** | 지도와 표시가 맞는 위치에 보임 |
| 19 | 정산 → 송금 앱 열기 | 설치된 은행 앱이 열림. 없으면 계좌 복사가 됨. **실제 송금은 하지 않음** |
| 20 | 경기 기록 입력 → 앱 끄고 다시 켬 | 점수·골·도움이 그대로임 |
| 21 | **매치데이 기록 복원** *(planet-matchday 병합 뒤에만)*: 비행기 모드에서 기록 → 앱 강제 종료 → 다시 켬 → 인터넷 연결 | 기록이 남아 있고 서버에 **한 번만** 올라감. B 폰에서도 같게 보임. 다른 팀 계정으로 로그인하면 보이지 않음 |
| 22 | **블러**: 하단 탭 뒤로 목록을 빠르게 넘김 | Android 12 이상은 흐림 효과, 11 이하는 반투명(`src/navigation/MainTabNavigator.tsx`). 글자가 읽히고 깜빡이지 않음 |
| 23 | **행성**: 행성이 나오는 화면을 각각 1분 보고 앱 전환 10번 | 검은 화면·충돌 없음. 눈에 띄는 끊김이나 심한 발열 없음. 느린 폰에서도 확인 |
| 24 | 글자 크기 최대, 폰의 "애니메이션 삭제" 켬 | 버튼이 잘리지 않고 모든 화면을 쓸 수 있음 |
| 25 | 비행기 모드로 주요 화면 열기 | 오류 안내가 나오고, 연결하면 다시 불러올 수 있음 |
| 26 | **총무 계정 삭제** *(규칙 병합 뒤)*: 운영진이 있는 팀 / 없는 팀 | 있으면 넘어가고 기록 유지. 없으면 팀이 지워짐. 미리 안내가 나옴 |
| 27 | Play에서 설치한 앱으로 2~6, 9, 11 반복 | 모두 같음 |

충돌 기록 도구가 없어 사용자의 앱이 꺼져도 자세한 원인을 받기 어렵습니다. 도구 도입은 [7-2](#7-2-ceo-결정이-필요한-것)에 적었습니다.

---

## 6. Play 스토어 등록

### 6-1. 개발자 계정과 비공개 테스트

| 항목 | 요건 |
|---|---|
| 가입 | 한 번 US$25, 만 18세 이상, 본인 확인([문서](https://support.google.com/googleplay/android-developer/answer/6112435)) |
| 개인 계정 기기 확인 | 실제 Android 폰의 Play Console 앱으로 확인([문서](https://support.google.com/googleplay/android-developer/answer/14316361)) |
| **비공개 테스트** | **2023-11-13 이후 만든 개인 계정**은 테스터 **12명 이상이 14일 연속** 참여해야 정식 출시를 신청할 수 있음([문서](https://support.google.com/googleplay/android-developer/answer/14151465)) |

- 중간에 나가는 사람을 생각해 15명 이상을 모으는 것이 좋습니다. 동호회 팀원에게 부탁하면 실제로 쓰면서 확인할 수 있습니다.
- 받은 의견과 고친 점을 적어 두세요. 정식 출시를 신청할 때 테스트에 관한 질문에 답해야 합니다.
- 순서: 내부 테스트(설치·서명 확인) → 비공개 테스트 14일 → 정식 출시 신청 → 심사.

### 6-2. 그림

규격: [Play 미리보기 자산](https://support.google.com/googleplay/android-developer/answer/9866151)

| 항목 | 규격 | 상태 |
|---|---|---|
| 앱 아이콘 | 512×512, 32비트 PNG, 1024KB 이하 | 만들기. 원본 `assets/icon.png`(1024×1024) |
| 그래픽 이미지 | 1024×500, JPEG 또는 투명 없는 24비트 PNG | 만들기 |
| 폰 스크린샷 | 2~8장, 각 변 320~3840px, 9:16 또는 16:9, 장당 8MB 이하 | 만들기. **1080×1920, 5장** 추천 |

`feature/landing-v3`의 `assets/store/`에 옛 그림이 있지만 화면과 아이콘이 지금과 달라 그대로 쓸 수 없습니다. 스크린샷에는 실제 회원 이름·계좌가 보이지 않게 가짜 팀을 씁니다. 추천 화면은 홈, 참석 투표, 팀 나누기, 경기 기록, 정산입니다.

### 6-3. 설명 문구 초안

길이 제한: 이름 30자, 짧은 설명 80자, 자세한 설명 4000자([문서](https://support.google.com/googleplay/android-developer/answer/9859152)). 카테고리는 스포츠를 추천합니다.

**이름**: `킥데이 - 풋살·축구 동호회 관리`

**짧은 설명**: `참석 투표부터 팀 나누기, 경기 기록, 회비 정산까지. 우리 풋살·축구 동호회를 한곳에서.`

**자세한 설명**:

```text
킥데이는 풋살·축구 동호회가 함께 쓰는 팀 관리 앱입니다.
단톡방에서 흩어지던 참석 확인, 팀 나누기, 회비 정산을 한곳에 모았습니다.

■ 일정과 참석 투표
경기를 등록하면 팀원이 참석 여부를 투표합니다. 정원이 차면 대기 순번을 주고, 자리가 나면 알려 드립니다.

■ 팀 나누기와 타이머
참석한 사람으로 팀을 나누고, 쿼터 타이머로 경기 시간을 잽니다.

■ 경기 기록
점수와 골, 도움을 남기고 팀원별 기록을 봅니다.

■ 회비 정산
구장비를 나누고 누가 냈는지 확인합니다. 송금은 각자의 은행 앱에서 하며, 킥데이는 돈을 받거나 보관하지 않습니다.

■ 공지와 설문
중요한 소식을 알리고 의견을 모읍니다.

■ 구장 찾기와 날씨
가까운 구장과 경기 날 날씨를 확인합니다.

초대 코드로 우리 팀끼리만 씁니다.

[선택 권한]
· 알림: 공지, 일정, 정산 소식
· 위치: 가까운 구장 찾기
허용하지 않아도 앱을 쓸 수 있습니다.

문의: contact@kickday.app
개인정보처리방침: https://kickday.app/privacy/
```

### 6-4. 데이터 보안 양식 답안 초안

[데이터 보안 양식 안내](https://support.google.com/googleplay/android-developer/answer/10787469)를 기준으로 `master` 코드에서 뽑았습니다. 제출하기 전에 실제 빌드와 다시 맞춥니다.

| 질문 | 답 |
|---|---|
| 사용자 데이터를 수집하나 | 예 |
| 전송할 때 암호화하나 | 예 (HTTPS) |
| 삭제를 요청할 수 있나 | 예. 앱 안과 `https://kickday.app/delete-account/` |
| 광고·분석에 쓰나 | 아니요 (광고·분석 SDK 없음) |

| 데이터 종류 | 수집 | 필수/선택 | 목적 | 코드 근거 |
|---|---|---|---|---|
| 이름 | 예 | 필수 | 앱 기능, 계정 관리 | `supabase/schema.sql` `profiles` |
| 이메일 | 예 | 선택 (이메일·구글 로그인) | 계정 관리 | `src/features/auth/services/authService.ts` |
| 사용자 ID | 예 | 필수 | 계정 관리 | `supabase/functions/kakao-login`, `naver-login` |
| 사진 (소셜 프로필 사진 주소) | 예 | 선택 | 앱 기능 | 위와 같음 |
| 기타 금융 정보 (총무 계좌, 정산 금액·납부 여부) | 예 | 선택 | 앱 기능 | `supabase/migrations/20260727_kickday_redesign.sql` |
| 정확한 위치·대략적 위치 | 예. 저장하지 않지만 서버와 카카오로 보냄 | 선택 | 앱 기능 | `supabase/functions/search-places` |
| 기타 사용자 제작 콘텐츠 (공지·설문) | 예 | 선택 | 앱 기능 | `supabase/schema.sql` |
| 앱 활동 (투표·경기 기록) | 예 | 선택 | 앱 기능 | `supabase/migrations/20261220000200_match_records.sql` |
| 기기 또는 기타 ID (푸시 토큰) | 예 | 선택 | 앱 기능(알림) | `src/features/notifications/services/pushService.ts` |
| 연락처, 메시지, 건강, 웹 기록, 오디오 | 아니요 | – | – | 마이크 권한은 5-1에서 제거 |

"제3자와 공유"를 답할 때, 우리를 대신해 처리하는 업체(Supabase, Expo 등)에 보내는 것은 공유에 넣지 않습니다. 카카오 장소 검색에 위치를 보내는 것이 "공유"인지는 확인 필요입니다. 판단이 서지 않으면 공유로 신고하는 쪽이 안전합니다.

### 6-5. 나머지 신고 항목

| 항목 | 답안 초안 | 근거 |
|---|---|---|
| 광고 | 없음 | 광고 SDK 없음 |
| [콘텐츠 등급](https://support.google.com/googleplay/android-developer/answer/9859655) | 폭력·성·도박·약물 없음. 팀 안에서 공지·설문을 쓰므로 사용자끼리 콘텐츠를 나누는지 물으면 **"예"**. 위치를 다른 사용자에게 보여 주지 않음 | 등급이 없으면 앱이 내려갈 수 있음 |
| [대상 연령](https://support.google.com/googleplay/android-developer/answer/9867159) | **16~17세, 18세 이상** 추천 | 약관이 만 14세 미만을 받지 않는데 Play의 "13~15세" 칸에는 13세가 들어 있음 |
| [금융 기능](https://support.google.com/googleplay/android-developer/answer/13849271) | 비공개 테스트만 해도 신고 필수. "금융 기능 없음" 추천. 양식 문구를 보고 최종 판단 | 은행 앱을 열거나 계좌를 복사할 뿐 돈을 다루지 않음(`src/features/settlement/`) |
| 건강, 뉴스, 정부 앱 | 해당 없음 | 해당 기능 없음 |
| 광고 ID | 쓰지 않음 | 광고 SDK 없음. AAB에 `AD_ID` 권한이 없는지 확인 |

### 6-6. 심사용 로그인 계정

로그인해야 쓸 수 있는 앱이라 [앱 액세스](https://support.google.com/googleplay/android-developer/answer/9859455)에 심사용 계정을 꼭 적어야 합니다.

- 소셜 로그인은 추가 인증에서 막힐 수 있으니 **이메일 계정**으로 만듭니다. 옛 계획은 `reviewer@kickday.app`이고, 지금 있는지는 확인 필요입니다.
- 총무 권한과 가짜 팀(멤버 8명쯤, 다가오는 경기, 끝난 경기 기록, 정산, 공지)을 넣습니다. 제출 직전에 경기 날짜를 앞으로 고칩니다.
- 비밀번호는 Play Console에만 적고 저장소에는 적지 않습니다.
- 메일 인증 없이 바로 로그인되는지 새 폰에서 한 번 확인합니다.

### 6-7. target API

| 요건 | 상태 |
|---|---|
| 2026-08-31부터 새 앱은 **API 36** 이상([문서](https://support.google.com/googleplay/android-developer/answer/11926878)) | Expo SDK 57 기본값이 36이라 충족. 빌드된 AAB에서 다시 확인 |
| 16KB 메모리 페이지 지원([문서](https://developer.android.com/guide/practices/page-sizes)) | 확인 필요. 빌드한 AAB로 확인 |

### 6-8. 빌드·서명·`eas.json`

| 항목 | 상태와 할 일 |
|---|---|
| `production` 프로필 | 있음. 형식을 정하지 않으면 AAB로 만듦([문서](https://docs.expo.dev/build-reference/apk/)). 버전 번호는 자동 증가. README의 "`eas.json` 없음"은 옛 내용 |
| 버전 번호 | 같은 EAS 프로젝트에서 옛 앱이 22까지 만들어진 기록이 있음. **23 이상**에서 시작하는지 확인 |
| 환경 변수 | EAS `production`에 `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_KAKAO_REST_API_KEY`, `EXPO_PUBLIC_KAKAO_MAPS_JS_KEY`, `EXPO_PUBLIC_NAVER_CLIENT_ID`. `preview`는 개발 DB를 보게 따로 넣기 |
| 서명 | 새 앱은 Play 앱 서명에 자동 등록됨([문서](https://support.google.com/googleplay/android-developer/answer/9842756)). 우리는 업로드 키로 서명. EAS의 업로드 키를 백업 |
| 첫 업로드 뒤 | Play Console에 나오는 **앱 서명 키 지문을 모두** `assetlinks.json`에 추가. 키가 최대 3개 나올 수 있음 |
| 자동 제출 | `submit.production`이 비어 있음. 첫 업로드는 직접 해도 됨. 자동으로 하려면 Google 서비스 계정 키가 필요([문서](https://docs.expo.dev/submit/android/)) |
| AAB 권한 검사 | `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `AD_ID`가 없어야 함 |

---

## 7. CEO가 할 일

### 7-1. 순서대로

1. **[1-2](#1-2-ceo가-실행할-조회-sql)의 조회 1~5를 실행**하고 결과와 대시보드 캡처를 개발에 전달
2. Play 개발자 계정 확인. 없으면 가입과 본인 확인 시작. 있으면 개인/조직과 만든 날짜 확인
3. 비공개 테스터 15명쯤 모으기 (Google 계정 메일 필요)
4. 7-2의 결정
5. 콘솔 확인: 카카오(3-1, 3-5), 구글(3-3), Supabase 리다이렉트 주소(2-2), 메일 발송(3-4)
6. Firebase에서 `com.kickday.app` 앱을 확인하고 FCM 키를 EAS에 등록 (2-2)
7. 백업 확인 → 운영 DB 적용 승인 → 함수·웹 배포 승인
8. 시험 빌드 승인 → 실기기 검증 (5절)
9. 네이버 로그인 검수 신청 (3-2)
10. 약관·개인정보 수정본 검토
11. Play 양식 입력, 심사 계정 등록 → AAB 업로드 승인 → 내부 테스트 → 비공개 테스트 14일
12. 정식 출시 신청 승인

### 7-2. CEO 결정이 필요한 것

| 결정 | 선택지 | 추천 |
|---|---|---|
| 운영 DB를 어떻게 이어 갈까 | ① 지금 DB를 변환해서 계속 씀 ② 새 Supabase 프로젝트로 시작 | **조회 결과를 본 뒤 결정.** 지켜야 할 회원·정산 기록이 없으면 ②가 단순하고 안전. 있으면 ① |
| 매치데이 화면을 첫 출시에 넣을까 | ① 다음 업데이트 ② 이번에 포함 | **①.** DB 충돌을 푸는 일이 남아 있음. 경기 기록 기능은 이미 master에 있음 |
| 네이버 검수가 늦어지면 | ① 네이버 버튼을 숨기고 먼저 출시 ② 승인까지 기다림 | **①.** 단, 이미 네이버로 가입한 회원이 있으면 ② |
| 가입 승인 설정 | ① 화면에 내지 않음 ② 승인 기능을 만듦 | **①.** 설정값만 있고 실제로는 동작하지 않음 |
| 초대 코드를 누가 볼까 | ① 총무만 + 재발급 ② 지금처럼 팀원 모두 | **①.** 출시를 막지는 않음 |
| 미납자가 있을 때 정산 완료 | ① 막음 ② 허용하고 미납 표시 | **②.** 출시를 막지는 않음 |
| 충돌 기록 도구 | ① Sentry 추가 ② Play Console 기본 기능만 | **①.** 넣으면 개인정보처리방침과 데이터 보안 답안에 추가. 출시를 막지는 않음 |

이미 결정된 것: 번들 ID `com.kickday.app`, 총무 계정 삭제 때 팀 인계 (둘 다 2026-12-21).

### 7-3. 확인 필요 목록

- 운영 DB의 실제 구조·이력·회원 수, 배포된 Edge Function 버전, secret, 요금제와 백업
- Play 개발자 계정이 있는지, 개인/조직과 만든 날짜, 패키지 이름을 이미 쓴 적이 있는지
- 카카오·네이버·구글 콘솔의 현재 설정, 네이버 검수 기간
- Custom SMTP 연결 여부
- Firebase 프로젝트와 EAS의 FCM 키·서명 키 상태
- 초대 링크·지도·송금 앱·알림 권한 창의 실제 동작 (코드와 문서로만 판단함)
- 심사용 계정이 있는지
- 빌드된 AAB의 권한과 16KB 지원
- 카카오에 위치를 보내는 것이 Play 기준 "공유"인지
- 약관 법률 검토와 위치기반서비스 신고 대상 여부

---

## 8. iOS (이후 단계)

- Apple Developer 계정, `com.kickday.app` 등록, APNs 키
- Apple 로그인: 화면에 코드는 있으나 꺼져 있음(`src/features/auth/screens/LoginScreen.tsx`의 `APPLE_LOGIN_ENABLED = false`). 소셜 로그인을 쓰는 앱에 적용되는 [심사 지침 4.8](https://developer.apple.com/app-store/review/guidelines/#login-services)을 확인
- `kickday.app` 링크로 앱 열기(Associated Domains), 개인정보 라벨, 스크린샷
