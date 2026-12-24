# 킥데이 (풋살모임 운영 앱)

풋살 모임을 운영하는 앱입니다. 앱 이름은 `app.json`의 `"name": "킥데이"`입니다.
React Native(Expo SDK 57) + Supabase 기반이고, 모든 데이터는 `team_id` 기준으로 나뉘며 RLS로 팀별 접근을 제한합니다.

## 기술 스택

- Expo SDK 57 (React Native 0.86, TypeScript)
- Zustand (상태관리)
- React Navigation (native-stack, bottom-tabs)
- Supabase (Postgres, Auth, Edge Functions)
- 카카오 로그인: 앱이 직접 카카오 OAuth를 열고, `kakao-login` Edge Function이 Supabase 세션용 매직링크 토큰을 발급 (아래 [카카오 로그인 구조](#카카오-로그인-구조) 참고)

## 구현된 기능

| 화면 / 기능 | 내용 | 주요 코드 |
|---|---|---|
| 온보딩 | 첫 실행 소개 화면 | `src/features/onboarding` |
| 카카오 로그인 | 카카오 OAuth + `kakao-login` Edge Function + 매직링크 | `src/features/auth`, `supabase/functions/kakao-login` |
| 팀 생성/가입 | 팀 만들기, 초대 코드로 가입, `kickday://join?code=...` 딥링크 | `src/features/team`, `App.tsx`, `supabase/functions/invite-redirect` |
| 홈 탭 | 홈 화면 | `src/features/home` |
| 일정 탭 | 달력, 경기 생성, 참석투표, 정원, 장소 검색(카카오 로컬), 장소 지도(카카오맵 WebView), 제휴구장(`venues`/`venue_slots`) 조회, 경기 날씨 | `src/features/attendance`, `supabase/functions/search-places`, `supabase/functions/fetch-weather` |
| 매치데이 탭 (가운데) | 경기 전·당일·종료 후 자동 전환: 팀 분배, 체크인, 경기 타이머(호루라기 소리), 득점·도움 기록, MVP 투표, 누적 기록 | `src/features/matchday`, `src/features/assignment`, `src/features/timer` |
| 정산 탭 | 정산 생성, 송금(은행 선택) | `src/features/settlement` |
| 팀 탭 | 팀 홈, 멤버 목록, 공지, 설문, 초대 링크 | `src/features/team`, `src/features/announcements`, `src/features/polls` |
| 팀 설정 | 팀 설정 화면 (`team_settings` 테이블) | `src/features/team/screens/TeamSettingsScreen.tsx` |
| 네이버·구글 로그인 | 네이버는 카카오와 같은 구조(`naver-login`)지만 비공개 테스트에서는 버튼을 숨김(`authService.ts`의 `SHOW_NAVER`), 구글은 Supabase 내장 provider. 키가 없거나 서버에서 꺼져 있으면 버튼이 보이지 않음 | `src/features/auth`, `supabase/functions/naver-login` |
| 푸시 알림 | Expo 푸시 토큰을 `profiles.push_token`에 저장, `notify-team` Edge Function으로 팀원에게 발송 | `src/features/notifications`, `supabase/functions/notify-team` |

## 시작하기

### 1. 의존성 설치

```bash
pnpm install
```

### 2. Supabase 설정

#### 2-1. DB 스키마

SQL Editor에서 아래 순서대로 실행합니다.

1. `supabase/schema.sql` — 기본 테이블, RLS 정책, 트리거, RPC 함수
2. `supabase/migrations/20260727_kickday_redesign.sql` — 리디자인용 보강 (경기 정원, `venues`, `venue_slots`, `waitlist`, `team_settings`, 정산 테이블 재생성 등)

> 주의: 마이그레이션은 기존 `settlements`/`payments` 테이블을 **DROP 후 다시 만듭니다**(파일 상단 주석 참고). 이미 정산 데이터가 있는 DB에서는 실행 전에 확인하세요.

#### 2-2. Edge Functions

`supabase/functions/`에 있는 함수를 배포해야 합니다. 콘솔에서 할 일은 [docs/launch-connect/ceo-console-steps.md](docs/launch-connect/ceo-console-steps.md)에 순서대로 있습니다.

| 함수 | 용도 | 필요한 시크릿 |
|---|---|---|
| `kakao-login` | 카카오 인가 코드 교환 → 사용자 생성/조회 → 매직링크 `token_hash` 반환 | `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET` |
| `naver-login` | 네이버 인가 코드 교환 → 사용자 생성/조회 → 매직링크 `token_hash` 반환 | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` |
| `search-places` | 카카오 로컬 API로 장소 검색 | `KAKAO_CLIENT_ID` (카카오 REST API 키) |
| `fetch-weather` | 기상청 예보 조회 (서울 리전 릴레이 경유) | `KMA_SERVICE_KEY`, `WEATHER_RELAY_URL`, `WEATHER_RELAY_SECRET` |
| `notify-team` | 팀원에게 Expo 푸시 발송 (`exp.host` push API) | 없음 (Supabase 기본 제공 값만 사용) |
| `notify-promotion` | 대기자 승격 알림. DB 스케줄러가 부른다 | Vault의 `project_url`, `notify_promotion_secret` |
| `invite-redirect` | 초대 링크용 HTML 페이지, 앱 딥링크로 이동 | 없음 |

```bash
supabase functions deploy kakao-login
supabase functions deploy naver-login
supabase functions deploy search-places
supabase functions deploy fetch-weather
supabase functions deploy notify-team
supabase functions deploy notify-promotion
supabase functions deploy invite-redirect

supabase secrets set KAKAO_CLIENT_ID=... KAKAO_CLIENT_SECRET=... NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... KMA_SERVICE_KEY=... WEATHER_RELAY_URL=... WEATHER_RELAY_SECRET=...
```

- 시크릿 값은 이 저장소에 적지 않습니다.
- `fetch-weather`의 릴레이(`WEATHER_RELAY_URL`)는 이 저장소에 코드가 없는 외부 서버(AWS Lambda)입니다. 코드 주석에 따르면 기상청 API가 Edge Function 발신 IP를 막아서 사용합니다.
- `invite-redirect`는 코드에서 `auth: 'none'`이고 브라우저에서 바로 열리는 링크입니다. 게이트웨이 JWT 검증(`--no-verify-jwt`) 설정이 필요한지는 **미확인**입니다 (저장소에 `supabase/config.toml` 없음).

### 3. 카카오 로그인 구조

Supabase 대시보드의 Kakao provider는 **쓰지 않습니다**. 내장 provider가 `account_email` 스코프를 강제로 넣는데, 이 스코프는 비즈 인증 없이 켤 수 없기 때문입니다(`authService.ts` 주석).

흐름 (`src/features/auth/services/authService.ts`, `supabase/functions/kakao-login/index.ts`):

1. 앱이 `https://kauth.kakao.com/oauth/authorize`를 엽니다. `client_id`는 `EXPO_PUBLIC_KAKAO_REST_API_KEY`, 스코프는 `profile_nickname profile_image`, `redirect_uri`는 앱(Android·iOS)에서 `https://kickday.app/auth/kakao`(중계 페이지 `web/auth/kakao/index.html`), 웹에서는 `Linking.createURL('auth-callback')`입니다. 무작위 `state`를 붙입니다.
   중계 페이지는 `code`·`state`·`error`·`error_description`만 골라 `kickday://auth-callback`으로 넘깁니다(네이버 `web/auth/naver`와 같은 구조). 앱은 돌아온 `state`가 보낸 값과 다르면 거부합니다.
2. 돌아온 인가 코드를 `kakao-login` 함수에 `{ code, redirect_uri }`로 보냅니다(`redirect_uri`는 1번과 같은 값).
3. 함수가 카카오 토큰 교환 → `/v2/user/me` 조회 → `profiles.kakao_id`로 기존 사용자를 찾고, 없으면 `kakao-<카카오ID>@users.futsalclub.app` 가짜 이메일로 `auth.users`를 만듭니다.
4. 함수가 `generateLink({ type: 'magiclink' })`로 만든 `hashed_token`을 반환합니다 (메일은 보내지 않음).
5. 앱이 `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })`로 세션을 만듭니다.

카카오 디벨로퍼스 설정:

- REST API 키와 Client Secret 발급 → 앱에는 REST API 키(`EXPO_PUBLIC_KAKAO_REST_API_KEY`), Edge Function 시크릿에는 `KAKAO_CLIENT_ID`(같은 REST API 키)와 `KAKAO_CLIENT_SECRET`
- 카카오 로그인 동의항목: `profile_nickname`, `profile_image`
- Redirect URI: `https://kickday.app/auth/kakao`(앱)와 웹 개발 주소(`http://localhost:8081/auth-callback` 등)를 등록합니다. 카카오 콘솔은 http/https만 받으므로 `kickday://`는 등록하지 않습니다. Expo Go(`exp://`)는 중계 페이지가 `kickday://`로만 넘기므로 카카오 로그인이 앱으로 돌아오지 않습니다 — 개발 빌드나 설치 빌드로 확인합니다.
- JavaScript 키: 구장 찾기 지도 표시용(`EXPO_PUBLIC_KAKAO_MAPS_JS_KEY`). 콘솔에서 켜고 등록할 것은 `docs/kakao-venue-map/README.md`에 있습니다. 실제로 등록돼 있는지는 **미확인**입니다.

### 4. 환경변수

`.env.example`을 복사해 `.env`를 만들고 값을 채웁니다. `.env`는 커밋하지 않습니다.

```bash
cp .env.example .env
```

| 변수 | 값 위치 | 사용처 |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 설정 > API | `src/lib/supabase.ts`, 초대 링크(`TeamHomeScreen.tsx`) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase 프로젝트 설정 > API | `src/lib/supabase.ts` |
| `EXPO_PUBLIC_KAKAO_REST_API_KEY` | Kakao Developers > 앱 키 > REST API 키 | 카카오 로그인 (`authService.ts`) |
| `EXPO_PUBLIC_KAKAO_MAPS_JS_KEY` | Kakao Developers > 앱 키 > JavaScript 키 | 구장 찾기 지도 (`VenueMap.tsx`) |
| `EXPO_PUBLIC_NAVER_CLIENT_ID` | 네이버 개발자센터 > 내 애플리케이션 > Client ID | 네이버 로그인 (`authService.ts`). `SHOW_NAVER`도 켜야 버튼이 보임 |
| `GOOGLE_SERVICES_JSON` | Firebase > 프로젝트 설정 > `google-services.json` 파일 | Android 푸시. EAS에 파일로 넣는다(`app.config.js`). 내 컴퓨터에서는 저장소 폴더에 `google-services.json`을 둔다(커밋하지 않음) |

### 5. 앱 실행

```bash
pnpm start          # 같은 Wi-Fi가 아니면 pnpm start --tunnel
```

- 대부분의 기능은 Expo Go로 확인할 수 있습니다.
- **푸시 알림은 development build가 필요합니다.** `expo-notifications`의 원격 푸시는 Expo Go(Android, SDK 53+)에서 지원되지 않습니다. Android는 `google-services.json`도 있어야 토큰을 받습니다(위 4번 표).
- Expo Go에서는 `redirect_uri`가 `exp://...` 주소가 되므로 카카오 Redirect URI 설정과 맞아야 합니다(위 3번 참고).

## 타입 검사

```bash
npx tsc --noEmit
```

## 폴더 구조

```
App.tsx              # 폰트 로드, 초대 딥링크(kickday://join) 처리
src/
  components/        # 공용 컴포넌트 (EmptyState, TabHeader, ScreenGradient 등)
  features/
    announcements/   # 공지
    assignment/      # 팀 분배 (매치데이 탭)
    attendance/      # 일정, 참석투표, 장소 검색, 제휴구장, 날씨
    auth/            # 카카오 로그인
    home/            # 홈 탭
    matchday/        # 매치데이 탭 (체크인, 득점, MVP)
    notifications/   # 푸시 토큰 등록, notify-team 호출
    onboarding/      # 온보딩
    polls/           # 설문
    settlement/      # 정산
    team/            # 팀 생성/가입, 팀 홈, 멤버, 팀 설정
    timer/           # 경기 타이머
  lib/               # Supabase 클라이언트, 폰트
  navigation/        # RootNavigator, MainTabNavigator
  theme.ts           # 색상, 간격, 폰트, 그림자 토큰
  types/             # DB 타입
supabase/
  schema.sql         # 기본 테이블, RLS, 트리거, RPC
  migrations/        # schema.sql 이후 추가 변경
  functions/         # Edge Functions
assets/              # 폰트, 이미지, 호루라기 소리
docs/                # 설계 문서(specs), 작업 계획(plans)
```

## 배포 (EAS Build)

`app.json`에 EAS `projectId`와 `owner`는 있고, 빌드 종류(development·preview·production)는 `eas.json`에 있습니다.

`EXPO_PUBLIC_*` 값은 `.env`가 EAS 빌드 서버에 올라가지 않으므로 EAS 환경변수로 따로 등록해야 합니다.
