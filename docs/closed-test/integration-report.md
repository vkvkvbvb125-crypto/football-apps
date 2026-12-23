# release/closed-test 통합 보고 (2026-12-23)

`origin/master`(981c1fb)에서 만든 Android 비공개 테스트용 통합 브랜치. master 병합·PR·운영 DB·EAS 빌드/제출은 하지 않았다.

## 1. 합친 브랜치

| 요청 항목 | 사용한 브랜치 (커밋) | 비고 |
|---|---|---|
| 시스템 보완 (아이콘·계정 삭제·약관 링크·기록 저장·권한·CI) | 이미 master에 있음 (`feature/system-*` 전부 master 조상) | 추가 병합 없음 |
| 로그인 합치기 | 이미 master에 있음 (`feature/login-merge`) | 추가 병합 없음 |
| 최신 최종 디자인 | `design/designmd-mock` (63d3343) | 원래 행성 구 + 분리 배치 + Pretendard |
| 행성 매치데이 | ↑ 안에 포함 (`feature/planet-matchday` f382117이 조상) | master 구조로 통합된 최신본 |
| 분리 배치 | ↑ 안에 포함 (`feature/split-layout` 76007e2가 조상) | 양자 점 공 취소 커밋까지 포함 |
| 애플식 터치감 | ↑ 안에 포함 (7653345) | |
| 번들 ID `com.kickday.app` | `feature/bundle-id-kickday` (c5b845e) | |
| 총무 계정 삭제 시 팀 이전 | `feature/admin-delete-team-handover` (0c550f4) | |
| Face ID | `feature/biometric-login` | **넣지 않음** (지시대로) |

넣지 않은 옛/곁가지 브랜치: `design/delivery-clean-mock`(배달 앱식 시안, designmd-mock와 갈래가 다름), `design/home-planet-spin`(대륙 무늬 행성, 최종은 원래 행성 구), `design/type-scale`(글씨 키우기 단독 커밋 — 최종 디자인에 같은 취지가 반영됐는지 디자인 확인 필요), `fix/push-notifications`(아래 4절 참고), `docs/release-checklist`(문서만).

## 2. 충돌 해결

- **텍스트 충돌: 없음.** 세 병합 모두 자동 병합.
- **의미 충돌 1건 — `scripts/check-account-deletion.mjs`**: 총무 삭제 브랜치의 점검은 "팀·경기·팀원을 가리키는 모든 테이블이 목록에 있어야 한다"고 검사하는데, 매치데이가 새 테이블 3개(`match_checkins`, `match_goal_removals`, `match_mvp_votes`)를 더해 실패. 세 테이블 모두 `on delete cascade`라 삭제 로직(`delete_my_account`)은 고칠 것이 없었다. 점검의 테이블 목록과 예시 데이터 채우기에 세 테이블을 추가해, 팀 삭제 시 이 행들도 함께 지워지는지 실제로 확인하도록 했다 (eb671ad).
- **`eas.json`**: production 프로필에 `android.buildType: "app-bundle"` 명시 (기본값도 AAB지만 의도를 고정).

## 3. 운영 DB에 새로 적용해야 할 마이그레이션

**적용하지 않았다.** 운영 DB 상태는 조회 전에는 알 수 없다. 기존 기록(`docs/release-checklist` 브랜치, 각 커밋 메시지)상 운영에는 `20260727`만(또는 옛 landing-v3 계열이) 적용돼 있고 나머지는 "운영 DB 미적용"이다. 아래 15개가 새로 필요하다. 빈 DB 기준 순서대로 모두 적용되는 것은 `check-migration-order`로 확인(16개, 번호 중복 없음).

| # | 파일 | 내용 | 주의 |
|---|---|---|---|
| — | `20260727_kickday_redesign` | 리디자인 스키마 | **운영에서 다시 실행 금지** (정산 표 DROP 문 포함) |
| 1 | `20261218_security_rls` | RLS·push_token 읽기 차단 | 옛 `join_team_by_invite` 덮어씀 |
| 2 | `20261219000100_vote_order_realtime` | 투표 선착순·실시간 | |
| 3 | `20261219000200_match_booking_settlement` | 예약 기록 → 정산 | |
| 4 | `20261219000300_team_sport` | 팀 종목, `create_team(이름, 종목)` | 새 앱 팀 만들기에 필수 |
| 5 | `20261219000400_match_type` | 경기 유형 intra/external | **기존 경기가 있으면 실패**(옛 값 `정기전` 등). 앞에 변환 마이그레이션 필요 |
| 6 | `20261219000500_booking_link` | 예약 링크·즐겨찾기 구장 | |
| 7 | `20261220000100_account_deletion` | 앱 내 계정 삭제 | 스토어 정책 필수 |
| 8 | `20261220000200_match_records` | 경기·점수·득점 기록 | |
| 9 | `20261220000500_waitlist_promotions` | 승격 알림 서버 기록 | 뒤에 Vault `project_url`, `notify_promotion_secret` 넣기 |
| 10 | `20261220000600_promotion_cron` | 1분 cron 발송 | pg_cron·pg_net 필요 |
| 11 | `20261220000700_promotion_push_state` | 발송 상태 | |
| 12 | `20261220000800_promotion_claim_owner` | 수거 소유권 | 적용 직후 `notify-promotion` 배포 |
| 13 | `20261220000900_last_admin_guard` | 총무 0명 방지 | |
| 14 | `20261221000100_account_deletion_handover` | **신규(이번 통합)** 총무 삭제 시 팀 이전/삭제 | 13의 동작을 바꿈 |
| 15 | `20261221000200_matchday_records` | **신규(이번 통합)** 체크인·취소 골·MVP·쿼터 종료 | 8의 표를 그대로 씀. 예전 문서의 "match_goals 이름 충돌·번호 중복" 문제는 이 버전에서 해소 |

적용 전: 운영 DB 조회(`docs/release-checklist` 브랜치 1-2절 SQL)로 옛 계열 여부 확인 → 백업 → 복사본에서 순서대로 연습. 옛 계열이면 변환 마이그레이션부터 만들어야 한다.

## 4. 푸시 알림 준비 상태

있는 것:
- `expo-notifications` 플러그인(`app.json`, 아이콘·색), 권한 요청 + Expo 푸시 토큰 발급(`pushService.registerForPushNotifications`, 로그인 시 호출), 로그아웃 시 토큰 삭제
- 토큰 저장: `profiles.push_token` (클라이언트 읽기 차단 RLS)
- 발송 경로: Edge Function `notify-team`(총무만, Expo push API), `notify-promotion` + cron(대기자 승격)
- 알림 탭 → 화면 이동(`usePushNavigation`)

없는 것 / 해야 할 것:
1. **`google-services.json` 없음, `app.json`에 `android.googleServicesFile` 없음** → Android에서 Expo 푸시 토큰 발급 실패(FCM 필수). 옛 `feature/landing-v3`(a1cc921)에 `com.kickday.app`용 파일이 있으니 같은 Firebase 프로젝트인지 확인 후 추가
2. **FCM V1 서비스 계정 키를 EAS credentials에 업로드** (`eas credentials` → Android → Push Notifications) — 없으면 Expo가 FCM으로 못 보냄
3. **Android 알림 채널·포그라운드 표시 핸들러 없음** (`setNotificationChannelAsync`, `setNotificationHandler` 호출 0곳). 이 수정은 `fix/push-notifications`(ccb733c, 미병합)에 있음 → 병합 권장. Android 13+는 채널이 있어야 권한 요청이 뜬다
4. 토큰이 사용자당 1개(`profiles.push_token`) — 두 기기 쓰면 마지막 기기만 받음 (테스트 단계에선 허용 가능)
5. Expo push receipt 확인(무효 토큰 정리) 없음 — `notify-team`은 보내고 끝
6. 운영에 Edge Function 배포·Vault 값·마이그레이션 9~12가 적용돼야 승격 알림 동작

## 5. 검사 결과

- `npx tsc --noEmit`: 통과
- `node scripts/checks.mjs` (CI와 동일, 24개): **24개 모두 통과** (병합 직후 1개 실패 → 2절대로 수정)
- lint: 저장소에 lint 설정·스크립트 없음 (CI도 typecheck+checks만)

## 6. 화면 캡처 (390×844, @2x)

`scripts/matchday-preview` 웹 미리보기(실제 화면 + 가짜 데이터, `phase=day`)를 `expo export -p web`으로 만들어 헤드리스 Chromium으로 찍음. 최종 목업 `docs/design/captures/final/*.png`과 픽셀 비교 차이 0.00~0.03%(움직이는 행성 구 부분뿐) — 통합 결과가 최종 목업과 같다.

- `docs/closed-test/captures/home.png`
- `docs/closed-test/captures/matchday.png`
- `docs/closed-test/captures/schedule.png`
- `docs/closed-test/captures/team.png`

실서버 로그인 화면은 아님(운영 DB를 쓰지 않기 위해). 실기기 확인은 `docs/android-device-checklist.md`.

## 7. 남은 문제

- 푸시: 4절 1~3 (google-services.json, FCM 키, 알림 채널 — `fix/push-notifications` 병합 여부 결정)
- 운영 DB: 상태 조회 후 3절 적용 (경기 유형 변환 마이그레이션이 필요할 수 있음)
- `design/type-scale` 이 최종 디자인에 이미 반영됐는지 디자인 확인
- Play: 웹 계정 삭제 요청 URL, 심사용 테스트 계정, 카카오·네이버·구글 콘솔에 Play 앱 서명 SHA-1 등록
- 예전 미병합 버그 수정 브랜치(`fix/realtime`, `fix/error-display`, `fix/settlement-complete`, `fix/queue-team-timer`)가 master에 다른 경로로 들어갔는지 확인 안 함 — 출시 전 점검 권장
