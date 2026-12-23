# 킥데이 시스템 전체 점검 (2026-12-23, release/closed-test)

대상: `release/closed-test` (배치 개선 `design/designmd-mock` 9489279 + `fix/push-notifications` 병합 후). 코드 읽기 + 실행(tsc·검사 24개·동시성 재현 2개·expo-doctor·Android 번들·웹 캡처·EAS 환경 변수 조회·운영 웹 주소 응답). **운영 DB는 접속하지 않았다.**

심각도: **P0** 출시/동작을 막음 · **P1** 테스트 중 문제가 날 수 있음 · **P2** 정식 출시 전 · **P3** 있으면 좋음

## 이번 브랜치에서 바로 고친 것

| 무엇 | 왜 | 커밋 |
|---|---|---|
| 배치 개선안 병합 (탭바 가림·초록 과다·버튼 우선순위·중복 정보, 버튼 `#6EFF87`+어두운 글자) | CEO 지시. 충돌 1건(정산 카드 버튼 글자): 색은 최종 디자인, 크기는 type-scale 16 | 6f09306 |
| 달력 주말 색: 토 `#6FA8FF` · 일 `#FF7A7A` (일정 달력 + 정기모임 요일 칩) | CEO 추가 지시. 대비 5.40~8.16:1(아래), 선택일은 초록 원만 그리고 글자 색 유지 | 873c80b |
| `expo-asset` 추가 | `expo-audio`의 필수 peer — 없으면 개발 빌드 밖(실제 AAB)에서 휘슬 소리 재생 시 크래시 가능 | (deps 커밋) |
| expo 57.0.6→57.0.34, RN 0.86.0→0.86.3 등 SDK 맞춤, async-storage 3.1→2.2 | expo-doctor 4개 실패 → 21/21. RN 0.86.0의 Hermes V1 **메모리 회귀** 수정 포함. async-storage 3은 SDK 57 기대(2.2)와 메이저가 다름 | (deps 커밋) |
| `fix/push-notifications` 병합 | 포그라운드 푸시 무시, Android 13+ 채널 없음, 토큰 발급 실패가 처리 안 된 Promise 거부로 사라짐 | b247934 |
| 안 쓰는 권한 제거: `RECORD_AUDIO`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, 외부 저장소, `SYSTEM_ALERT_WINDOW` | 휘슬 재생만 하는데 expo-audio 기본값이 마이크·백그라운드 재생 서비스를 넣음 → Play 심사에서 **포그라운드 서비스 선언·영상 요구** 및 마이크 권한 설명 요구 | (권한 커밋) |

달력 주말 색 대비 (WCAG AA 4.5:1 기준, `scripts/check-chip-contrast.ts`에 고정):

| 글자 | 화면 배경 `#050D0B` | 화면 `#091411` | 카드 `#11211D` | 비선택 칩 `#1C322A` |
|---|---|---|---|---|
| 토 `#6FA8FF` | 8.16 | 7.79 | 6.93 | 5.67 |
| 일 `#FF7A7A` | 7.78 | 7.43 | 6.61 | 5.40 |
| 오늘 `#6EFF87` | 15.27 | 14.57 | 12.96 | — |

선택일은 배경을 칠하지 않고 초록 테두리 원만 그리므로 글자 대비는 위와 같다. 오늘이 주말이면 오늘(초록)이 우선. 캡처: `captures/schedule.png`(오늘 선택), `captures/schedule-weekend-selected.png`(일요일 27일 선택), 전: `captures/schedule-before-weekend.png`. 날짜 선택 시트(`CreateMatchSheet`·`DeadlinePicker`)는 달력 칸이 없고 선택된 날짜를 글자로만 보여 줘 해당 없음.

## P0 — 출시/동작을 막음

### 1. 운영 DB가 앱과 맞지 않음 (마이그레이션 미적용)
- **문제**: 운영 DB는 예전 `feature/landing-v3` 구조. 앱이 쓰는 `create_team(이름, 종목)`, 예약·정산, 경기 기록, 매치데이(체크인·MVP), 계정 삭제(`delete_my_account`) 등 16개 마이그레이션이 없다. `20261219000350` 변환 초안도 미적용. 이 상태로 새 앱을 깔면 **팀 만들기·일정 만들기(기본값 `'정기전'`이 새 check에 막힘)·계정 삭제가 실패**한다.
- **부족**: 운영 DB 읽기 전용 연결이 없어 실제 적용 이력·막는 행 수를 아직 모른다.
- **완벽해지려면**: `integration-report.md` 3-1의 SELECT 4개 실행 → 백업 → 개발 프로젝트에서 리허설 → 3-3 순서대로 적용 → Edge Function(`notify-team`, `notify-promotion`) 재배포 → Vault 값 2개. 이후 `supabase migration repair`로 CLI 이력을 맞춰 다음부터 `db push`로 관리.
- **그래서 이번엔 빌드만 하고 Play 제출은 하지 않았다.**

### 2. Android 푸시가 동작하지 않음 (FCM 미설정)
- **문제**: `google-services.json` 없음, `app.json`에 `android.googleServicesFile` 없음, EAS에 FCM V1 키 미확인 → Expo 푸시 토큰 발급 실패. 이제 실패는 조용히 `false`로 끝나 크래시는 없지만 **알림(투표 독촉·대기 승격)이 아무에게도 안 간다**.
- **완벽해지려면**: Firebase에 `com.kickday.app` 앱 → `google-services.json` 추가 + `googleServicesFile` 지정(파일은 공개돼도 되는 설정 파일이지만 저장소 정책에 맞게) → `eas credentials`로 FCM V1 서비스 계정 키 업로드 → 실기기에서 `notify-team` 발송 확인.

### 3. 웹 계정 삭제 URL 없음 (Play 데이터 보안 양식 필수)
- **문제**: 앱 안 삭제(설정 → 계정 삭제, 총무 팀 이전/삭제 포함)는 있다. 그러나 Play는 **앱을 지운 사람도 쓸 수 있는 웹 삭제 요청 URL**을 요구한다. `https://kickday.app/account-deletion`·`/delete-account`는 존재하지 않는 주소와 같은 랜딩 페이지를 돌려준다(SPA 대체 응답, 내용 해시 동일).
- **완벽해지려면**: `kickday.app/account-deletion` 페이지(삭제 방법 + `contact@kickday.app` 요청 양식, 삭제되는 데이터·보관 기간) 게시 → Play Console 데이터 보안에 입력. 비공개 테스트 단계에서도 앱 콘텐츠 양식 제출이 막힐 수 있다.

## P1 — 테스트 중 문제가 날 수 있음

### 4. 로그인 복귀
- **확인됨**: 앱 스킴은 `kickday`로 통일(`check-app-scheme`: 131개 파일, `kickday://auth-callback` 11곳). 예전 `futsalclub` 스킴은 코드에 남아 있지 않다. 중계 페이지 `kickday.app/auth/kakao`·`/auth/naver`·`/auth/confirm`·`/auth/reset`은 각자 실제 페이지(200, 다른 내용).
- **부족**: Supabase Redirect URLs 허용목록에 `kickday://auth-callback`과 위 https 4개가 있는지, 카카오·네이버·구글 콘솔에 `com.kickday.app` + **Play 앱 서명 키 SHA-1**이 등록됐는지는 콘솔에서만 확인 가능. 없으면 오류 없이 Site URL로 떨어진다.
- **남은 옛 이름**: slug `futsal-club`(EAS 프로젝트와 묶여 있어 바꾸면 안 됨), 소셜 가입 가짜 이메일 도메인 `users.futsalclub.app`, 온보딩 저장 키 `futsalclub:onboarding_seen` — 사용자에게 보이지 않고 바꾸면 기존 계정 매칭이 깨지므로 **그대로 둔다**.

### 5. 크래시 위험
- **문제**: 최상위 오류 경계(ErrorBoundary) 없음 → 화면 하나의 렌더 오류가 앱 전체 흰 화면/종료로 이어진다. 크래시 수집(Sentry 등)도 없어 테스터 크래시 원인을 알 수 없다.
- **고친 것**: expo-asset 누락(휘슬 재생), Hermes 메모리 회귀, 푸시 등록 미처리 거부.
- **완벽해지려면**: 루트 ErrorBoundary(“다시 시도” 화면) + `sentry-expo`/EAS Observe로 크래시·JS 오류 수집. Play Console의 비정상 종료(ANR) 보고서도 함께 본다.
- 환경 변수가 없으면 `src/lib/supabase.ts`가 시작 시 throw — EAS production 환경에 `EXPO_PUBLIC_SUPABASE_URL`·`ANON_KEY`·카카오 2개·네이버 1개 **모두 있음** 확인(값은 표시하지 않음).

### 6. 오프라인·오류·빈 상태
- **있는 것**: 홈·일정에 오류 문구 + 다시 시도, 당겨서 새로고침, 스켈레톤, 빈 상태(`EmptyState`), 로그아웃은 네트워크 없어도 이 기기에서는 성공, 매치데이 기록은 서버 표가 없을 때 기기 보관 모드.
- **부족**: 네트워크 상태 감지(NetInfo) 없음 → 오프라인에서 각 화면이 요청 실패 후 오류를 따로 보여 준다. 투표·정산 같은 쓰기 요청의 오프라인 대기열 없음.
- **완벽해지려면**: 상단 “오프라인” 띠 + 복귀 시 자동 새로고침, 쓰기 실패 시 재시도 토스트.

## P2 — 정식 출시 전

### 7. 보안·RLS
- **확인됨**: 스키마·마이그레이션의 모든 테이블에 RLS 켬. `push_token` 클라이언트 읽기 차단(`20261218_security_rls`). security definer 함수(30곳)가 있는 마이그레이션 파일 모두 `search_path` 지정(파일 단위 확인). 저장소에 서비스 키·JWT·`google-services`·키스토어 없음(`git grep`, `.env.example`만 있음). 앱 번들에 들어가는 값은 공개 전제 값(anon/publishable 키, 카카오 JS·REST 키, 네이버 클라이언트 ID)뿐.
- **부족**: 카카오 REST 키가 앱에 들어간다 — 카카오 콘솔에서 **허용 IP/플랫폼 제한**을 걸어 두는 것이 좋다. 운영 DB에는 아직 `20261218_security_rls`가 없어 **운영의 현재 RLS 상태는 옛 계열 그대로**(P0-1과 함께 해결).
- **완벽해지려면**: Supabase Security Advisor 실행, Edge Function에 요청 속도 제한, 운영 적용 후 `check-*-sql` 시나리오를 운영 복제본에 한 번 더.

### 8. 권한
- 남은 Android 권한: 위치(대략·정확, 주변 구장 찾기), 인터넷, 오디오 설정 변경(휘슬), 알림(Android 13+ 실행 중 요청), 진동. 위치는 “사용 중에만”.
- **완벽해지려면**: Play 데이터 보안 양식에 위치(대략, 앱 기능)·이름/이메일·사용자 ID 신고. `terms.ts` 개인정보 문서에 “광고 요청” 항목이 있는데 앱에 광고 SDK가 없다 → 문서와 데이터 보안 양식을 실제와 맞출 것.

### 9. 아이콘·스플래시
- 적응형 아이콘(전경·배경·단색), 알림 아이콘, 스플래시(`#07100D` + 전경 이미지) 있음.
- **부족**: 알림 아이콘 색이 예전 민트 `#39D98A`(앱 초록은 `#6EFF87`). 스플래시 배경 `#07100D` ≠ 앱 배경 `#050D0B`(거의 같아 눈에 띄지 않음). 사소하므로 고치지 않음.

### 10. 버전·패키지
- `com.kickday.app`(Android·iOS), `version 1.0.0`, `appVersionSource: remote` + production `autoIncrement` → versionCode는 EAS가 관리. production은 AAB. EAS 계정 `qiawns00`, projectId 설정됨.
- **부족**: `submit.production`에 Play 서비스 계정 키 경로·트랙이 없다(아래 배포 결과). `runtimeVersion`/`expo-updates` 없음 → 테스트 중 JS 수정도 매번 새 빌드 필요.
- **완벽해지려면**: `expo-updates` + EAS Update 채널(preview/production)로 비공개 테스트 중 빠른 수정.

### 11. 푸시 품질 (FCM 설정 뒤)
- 토큰이 사용자당 1개(`profiles.push_token`) → 두 기기면 마지막 기기만 받음. Expo 푸시 receipt 확인·무효 토큰 정리 없음.

## P3 — 있으면 시스템적으로 완벽해지는 것
- **CI**: 지금 typecheck + 검사 24개. 여기에 expo-doctor, `expo export -p android`, 동시성 재현 2개(`race-*`), 웹 캡처 픽셀 비교를 추가하면 이번 점검이 매 PR 자동이 된다.
- **린트**: 저장소에 ESLint 설정이 없다(`npx expo lint`로 `eslint-config-expo` 도입 권장 — 이번엔 의존성·설정 추가라 하지 않음).
- **스테이징 Supabase 프로젝트**: 운영과 같은 마이그레이션 이력을 가진 개발 DB가 있으면 P0-1 같은 차이를 출시 전에 바로 잡는다.
- **분석·로그**: 화면 진입·투표·정산 완료 같은 핵심 이벤트 지표, Edge Function 실패 알림.
- **E2E**: Maestro로 로그인→팀 만들기→일정→투표→정산 한 바퀴를 실기기/에뮬레이터에서 자동 확인.

## 검사 결과 (2026-12-23)

| 검사 | 결과 |
|---|---|
| `tsc --noEmit` | 통과 |
| `scripts/checks.mjs` (CI와 동일) | 24/24 통과 |
| `race-last-admin.mjs`, `race-promotion.mjs` (임시 Postgres) | 2/2 통과 |
| `expo-doctor` | 고치기 전 17/21 → 고친 뒤 21/21 |
| `expo export --platform android` | 성공 (Hermes 번들 5.1MB) |
| 린트 | 설정 없음 (위 P3) |
| 웹 캡처 390×844 @2x | `captures/home.png`, `matchday.png`, `schedule.png`, `team.png`, `schedule-weekend-selected.png`, `schedule-before-weekend.png` |

캡처는 `scripts/matchday-preview`(가짜 데이터 진입점, `scripts/` 아래라 앱 번들 `index.ts` 경로에 안 들어감)를 웹으로 내보내 헤드리스 Chromium으로 찍었다. 앱 실제 경로(`src/`)에 목업 데이터·캡처 전용 코드가 없는 것은 병합 diff에서 `mock|preview|sample|demo|예시` 검색으로 확인.

## 배포 결과 (2026-12-23)

- EAS 로그인: `qiawns00` (Owner). production 환경 변수 5개 있음, Android 키스토어는 EAS 원격 자격 증명(default).
- **빌드 성공**: `eas build -p android --profile production` → AAB, 1.0.0 (versionCode 2, 원격 관리 시작), 커밋 0d88fd8.
  빌드: https://expo.dev/accounts/qiawns00/projects/futsal-club/builds/fa81ecca-3dbf-4f5a-a505-7166fbeba7aa
- **Play 제출 안 함.** 이유: (1) 운영 DB에 마이그레이션이 없어 앱 핵심 기능이 동작하지 않는다(P0-1). (2) `eas.json` `submit.production`에 Play 서비스 계정 키·트랙 설정이 없다. (3) 웹 계정 삭제 URL이 없어 데이터 보안 양식을 못 채운다(P0-3).
- 제출에 필요한 것: P0-1 운영 DB 적용 → Play Console에서 `com.kickday.app` 앱 생성 + 첫 AAB는 Console에서 직접 업로드(API 제출은 첫 업로드 뒤에만 가능) → Google Cloud 서비스 계정 JSON을 `eas credentials`(Android → Google Service Account)에 올리고 `submit.production.android.track: "internal"` 지정 → `eas submit -p android --profile production --latest`.
