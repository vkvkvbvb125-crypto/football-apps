# 앱 화면 20개 기준 — 킥데이 대조표

브랜치 `feature/screens-20-baseline` (기준 `origin/release/closed-test` 46be2c3). 정렬 규칙 3줄 결과는 [alignment.md](alignment.md).

상태: **있음** · **일부 있음→채움** · **새로 만듦** · **해당 없음**

| # | 이름 | 상태 | 위치 (진입 경로 · 파일) | 근거 |
|---|---|---|---|---|
| 01 | 스플래시 | 있음 | 앱 시작 · `app.json` `expo-splash-screen` 플러그인(배경 #07100D + 앱 아이콘) → `src/navigation/RootNavigator.tsx` `LoadingScreen`(세션·온보딩 확인 중 행성 배경 + 로딩 표시) | 네이티브 스플래시가 첫 화면이 그려질 때 자동으로 닫히고, 세션 확인이 끝날 때까지 로딩 화면이 이어진다 |
| 02 | 온보딩 | 있음 | 첫 실행 · `src/features/onboarding/screens/OnboardingScreen.tsx` | 6장 슬라이드, 다 보면 기기에 저장(`onboardingStore`)해 다시 안 뜬다 |
| 03 | 권한 요청(알림·위치) | **새로 만듦** | 첫 실행: 온보딩 → **권한 요청** → 로그인 · `src/features/permissions/PermissionsScreen.tsx`, `permissions.ts` | 전에는 로그인 직후 알림 시스템 창이 설명 없이 바로 떴고(`registerForPushNotifications`), 위치는 구장 찾기 때만 물었다. 이제 이유를 먼저 보여 주고 누를 때만 시스템 창을 띄운다. 거절해도 앱을 쓸 수 있다. 이미 온보딩을 본 기존 사용자에게는 다시 뜨지 않는다 |
| 04 | 로그인 | 있음 | `src/features/auth/screens/LoginScreen.tsx` (+ `ForgotPasswordScreen`, `ResetPasswordScreen`) | 카카오·이메일 로그인, 비밀번호 찾기 |
| 05 | 회원가입 | 있음 | 로그인 › 회원가입 · `src/features/auth/screens/SignUpScreen.tsx` | 이메일 가입 + 약관 동의 |
| 06 | 홈 | 있음 | 탭 '홈' · `src/features/home/screens/HomeScreen.tsx` | 다음 경기·참석 투표·팀 소식·이후 일정 |
| 07 | 검색 | 있음 + **채움** | ① 장소 검색: 일정 › 경기 만들기 › 장소, 팀 › 팀 대표 지역 · `src/features/attendance/components/PlaceSearchModal.tsx` (서버 검색) ② **멤버 이름 검색(채움)**: 팀 › 멤버 › 전체보기 · `src/features/team/components/MemberListModal.tsx` | 앱 전체 통합 검색은 없다. 찾을 대상이 장소·멤버뿐이라 각 목록 안의 검색으로 충분하다고 봤다. 멤버 검색은 기기에 이미 받은 목록을 거르기만 한다(서버 호출 없음) |
| 08 | 목록 | 있음 | 일정 탭 경기 목록 `src/features/attendance/components/ScheduleRow.tsx`, 팀 › 멤버 `MemberListModal.tsx`, 공지 `src/features/announcements/components/AnnouncementListModal.tsx`, 정산 › 지난 정산 | 모두 실제 서버 데이터 |
| 09 | 상세 | 있음 | 일정 › 날짜 선택 `src/features/attendance/components/MatchDetailCard.tsx`, 공지 `AnnouncementDetailModal.tsx`, 구장 `PlaceDetailModal.tsx` | |
| 10 | 알림 | 있음 + **채움** | 모든 탭 머리 종 아이콘 → 알림 패널 · `src/components/TabHeader.tsx`, `src/features/notifications/stores/notificationsStore.ts` | 서버 `notifications` 테이블에서 최근 30개를 실제로 불러온다(샘플 아님). **채움:** 불러오기에 실패해도 '알림이 없어요'로 보이던 것을 오류 문구 + 다시 시도로 구분했고, 빈 상태 안내 문구를 넣었다. 따로 된 알림함 화면은 없고 패널이 그 역할을 한다 |
| 11 | 장바구니 | 해당 없음 | — | 앱 안에서 사고파는 기능이 없다 |
| 12 | 결제 | 해당 없음 | 대신: 정산 탭 › 내 몫 › 송금 · `src/features/settlement/components/SendMoneySheet.tsx` | 앱 안 결제는 없다. 송금은 토스·은행 앱을 계좌·금액을 채워 여는 것뿐이다. 구장 예약(`src/features/booking/BookingSheet.tsx`)도 외부 링크만 연다 |
| 13 | 주문 완료 | 해당 없음 | 대신: 정산 탭 '입금했어요' 표시 → 총무 입금 확인 · `src/features/settlement/screens/SettlementScreen.tsx` | |
| 14 | 주문 내역 | 해당 없음 | 대신: 탭 '정산'(4번째) › **지난 정산** 목록 · `SettlementScreen.tsx` (`past`) | 회비·구장비 정산 내역이 그 자리를 대신한다 |
| 15 | 마이페이지 | **새로 만듦** | 탭 '팀' › 머리의 사람 아이콘 · `src/features/account/MyPageScreen.tsx` | 전에는 팀 탭에 로그아웃 아이콘과 약관 링크만 있었다. 이름·이메일·로그인 방법, 내 팀 목록(역할·지금 보는 팀), 설정·팀 설정(총무)·로그아웃. 모두 실제 세션·팀 데이터다. 프로필 편집·팀 전환은 앱에 없는 기능이라 넣지 않았다 |
| 16 | 설정 | **새로 만듦** (팀 설정은 있음) | 마이페이지 › 설정 · `src/features/account/SettingsScreen.tsx` / 팀 운영 설정은 기존 `src/features/team/screens/TeamSettingsScreen.tsx` | 알림·위치 권한 상태(허용하기 또는 휴대폰 설정 열기, 돌아오면 다시 읽음), 앱 버전, 이용약관·개인정보처리방침·계정 삭제(기존 `AccountLinks` 재사용) |
| 17 | 로딩 뼈대 | 있음 (연결 확인) | 공용 `src/components/Skeleton.tsx` (`SkeletonCards`, `LoadingState`) | 연결됨: 홈(`HomeScreen` 다음 경기), 일정(`AttendanceScreen` 상세 카드), 팀(공지·투표), 매치데이·정산·팀 설정(`LoadingState`), 알림 패널 |
| 18 | 빈 화면 | 있음 (연결 확인) + 채움 | 공용 `src/components/EmptyState.tsx` (홈은 자체 빈 상태 '예정된 경기가 없어요 → 경기 만들기') | 연결됨: 일정(`AttendanceScreen`), 매치데이, 정산, 공지 목록. **채움:** 멤버 검색 결과 없음, 알림 없음 안내 문구 |
| 19 | 오류 화면 | 있음(부분) → **채움** | 부분 오류: 공용 `src/components/ErrorRetry.tsx` · `EmptyState`(다시 시도) — 홈·매치데이·정산·팀(공지·투표)·팀 설정에 연결됨. **앱 전체 오류(새로 만듦):** `src/components/ErrorBoundary.tsx`, `App.tsx` 에서 감쌈 | 전에는 화면을 그리다 예외가 나면 흰 화면이 됐다. 이제 오류 화면 + 다시 시도. 알림 패널 불러오기 실패도 `ErrorRetry` 로 연결 |
| 20 | 오프라인 화면 | **새로 만듦** | 모든 화면 위 상단 띠 · `src/components/OfflineBanner.tsx`, `App.tsx` | `expo-network` `useNetworkState()` 의 `isConnected === false` 일 때. 이미 불러온 내용은 가리지 않는다. 각 화면 '다시 시도'는 기존 오류 상태가 맡는다 |

## 새로 만들거나 채운 화면 캡처 (390×844 @2x, 헤드리스 Chromium)

`scripts/screens-preview`(실제 화면 컴포넌트 + **샘플 데이터** — 이름·팀·알림은 캡처용 가짜) 웹 번들. 앱에서는 실제 데이터만 보인다.

| # | 파일 |
|---|---|
| 03 | `docs/screens-20/captures/03-permissions.png` (웹이라 알림은 '이 기기에서 지원 안 함'으로 보임) |
| 07 | `docs/screens-20/captures/07-member-search.png`, `07-member-search-empty.png` |
| 10 | `docs/screens-20/captures/10-notifications.png`, `10-notifications-empty.png`, `10-notifications-error.png` |
| 15 | `docs/screens-20/captures/15-mypage.png`, `15-entry-team-tab.png` (진입 아이콘) |
| 16 | `docs/screens-20/captures/16-settings.png` |
| 19 | `docs/screens-20/captures/19-error.png` |
| 20 | `docs/screens-20/captures/20-offline.png` |

다시 찍기: `scripts/screens-preview/capture.mjs` 머리 주석.

## 주의

- `expo-network` 는 네이티브 모듈이다. 오프라인 띠는 **새 네이티브 빌드(EAS)부터** 동작하고, 기존 빌드에 OTA 로만 올리면 모듈이 없어 실패한다. Android 매니페스트에 `ACCESS_NETWORK_STATE`·`ACCESS_WIFI_STATE` 가 붙는다(위험 권한 아님).
- 권한 요청 화면은 신규 설치(온보딩을 안 본 사용자)에만 나온다.
