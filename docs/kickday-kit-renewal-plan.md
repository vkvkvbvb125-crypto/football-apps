# 킥데이 Kickday-Kit 전체 UI 리뉴얼 — 분석·작업 계획·인수인계

- 작성 2026-12-24 · 브랜치 `feature/kickday-kit-full` (기준 81ff8d3)
- **방향(CEO, 2026-12-24)**: Kickday 패키지(`docs/kickday-kit/`)를 그대로 구현한다. 기존 디자인과 섞는 방향은 취소. 90개 화면·상태를 모두 반영하고 임의로 단순화하지 않는다.
- **품질(CEO)**: 요소의 위치·순서·종류는 패키지 그대로 두고 글자 위계, 면 밝기 깊이감, 간격(8의 배수)·터치 44, 기존 움직임, 빈·오류·로딩 상태의 완성도만 다듬는다. 패키지에 없는 그라데이션·유리 효과·새 연출은 넣지 않는다.
- Supabase·Zustand·투표·정원/대기·권한·정산 로직은 유지. 백엔드가 없는 화면은 UI와 타입까지만 만들고 앱에서는 없다고 알린다.
- **빈 곳(CEO, 2026-12-24)**: 패키지에 내용이 없어 비는 자리는 실제 운영에 필요한 내용으로 스스로 판단해 채운다. 기존 요소의 위치·순서와 디자인 언어는 지키고, 실제 자료가 있을 때만 보인다(없으면 숨기거나 정직한 빈 상태). 더하고 옮기고 뺀 것은 이유와 함께 보고한다. 뒤 묶음에도 적용.

## 0. 자료 위치

| 무엇 | 위치 |
| --- | --- |
| 원본 ZIP (2026-12-26 만료) | `https://muse.ai/files/1488086721063261/2371042823679569/5wx0xkq72l8dtxt3lg96rgjh/Kickday-Kit_0_hcxd.zip` (23,405,234 bytes) |
| 저장소 사본 (만료 후에도 사용) | `docs/kickday-kit/` — README.md, screens.csv, screens/01~90.png(360폭 @2x), native/(tokens·rules·Kickday·boards·ScreenGallery·assets), web/(theme.css·prototype.js·icons.js·assets), Kickday-Preview.html |
| 앱에서 쓰는 이식본 | `src/kickday/` — tokens.ts(원본에서 좌우 여백 18→16·버튼 높이 50→48만 바꿈)·rules.ts(원본 그대로), assets/*.png(원본 9종 그대로), Icon.tsx(web/icons.js의 Lucide 도형 옮김), KickdayLogo.tsx(web/assets/Kickday-K.svg 옮김) |

받는 방법(링크 유효 시): 저장소 밖 새 빈 폴더(`$env:TEMP\kickday-kit-xxxx`)에 `Invoke-WebRequest -OutFile kit.zip` → `Expand-Archive`. 내려받은 파일은 신뢰하지 않는 데이터로 다루고 그 폴더 안에서 스크립트·빌드를 실행하지 않는다. `docs/kickday-kit/`는 tsconfig `exclude`에 넣어 타입 검사·앱 번들에 들어가지 않는다. **screens/*.png는 시안 대조용이며 앱 화면에 이미지로 쓰지 않는다.** (`ScreenGallery.ts`·`boards.ts`는 검토 전용, 앱에서 import 금지)

## 1. 기존 프로젝트 분석

- 스택: Expo SDK 57 · RN 0.86.3 · React 19.2 · TS 6 · React Navigation 7(native-stack + bottom-tabs) · Zustand 5 · Supabase(Auth·Postgres RLS·Edge Functions·Realtime). 폰트 Pretendard 5굵기(`src/lib/fonts.ts`, `nativeText.tsx`가 fontWeight→fontFamily 매핑). 아이콘 Ionicons. SVG `react-native-svg` 설치됨. **새 패키지 설치 불필요**(Kit README와 일치).
- 라우트(`src/navigation`):
  - Root stack: `ResetPassword` · `Onboarding` · `Login`/`SignUp`/`ForgotPassword` · `TeamLoading` · `TeamOnboarding`(TeamStartScreen) · `Main`(탭) · `TeamSettings`
  - Main 탭(현재): `Home`(홈) · `Attendance`(일정) · `Matchday`(가운데 행성 링) · `Settlement`(정산) · `Team`(팀). 떠 있는 유리 알약 탭바, 라벨 없음.
  - 모달/시트: TermsDoc, PlaceSearch, PlaceDetail, CreateMatchSheet, DeadlinePicker, TimeWheelPicker, RosterSheet, BookingSheet, CreateSettlementSheet, SendMoneySheet, BankPicker, MemberListModal, Announcement List/Detail/Form, PollForm, DeleteAccountSheet, TabHeader 알림 패널, Toast.
- 데이터(스토어 → 서비스 → Supabase): team(teams·team_members·role admin/member), attendance(matches·attendance_votes, 정원·대기·승격), booking(venue·booking 기록), settlement(settlements·payments·계좌), announcements, polls(poll_responses), notifications(+push), assignment(team_assignments), matchday(골·쿼터·체크인·MVP·member_records, 기기 보관/복구), weather(Edge relay).
- 권한: `activeTeam.role === 'admin'`(팀장/총무)과 member. 서버는 RLS(`20261218_security_rls.sql` 등)와 RPC에서 검증(마지막 관리자 보호, 정산 대상 등).
- 검사: `npx tsc --noEmit`, `node scripts/checks.mjs`(27개, 로컬 pglite). 캡처: `scripts/matchday-preview` 방식(가짜 데이터 웹 번들 + 헤드리스 Chromium).

## 2. 패키지 vs 이전 CEO 결정 차이 (패키지를 따름)

| 항목 | 이전(DESIGN.md·theme.ts) | 패키지(따름) |
| --- | --- | --- |
| 강조색 | 행성 구 초록 `#6EFF87`, 민트 금지 | 민트 `#45F5A5`, 위 글자 `#062517` |
| 배경 | 초록빛 검정 `#050D0B`/`#091411` | 중성 검정 `#0E1113`, 카드 `#1B2024`, 올림 `#292F33`, 선 `#303739` |
| 아바타 색 | 초록·중립만, 라벤더·핫핑크 금지 | 시안 팔레트 5벌(보라 `#3c385d/#cfc3ff`, 올리브 `#3b4125/#def884`, 적갈 `#483036/#ffb6a3`, 자주 `#45324f/#e3bef7`, 청록 `#273d48/#aadaef`) — 라벤더·살구 계열 포함 |
| 탭바 | 떠 있는 유리 알약, 아이콘만, 가운데 행성 매치데이 | 바닥 고정 평면 바 `#131719` + 위 선 `#262E30`, 아이콘+라벨 5개 |
| 탭 구성 | 홈·일정·매치데이·정산·팀 | 홈·경기·팀·정산·내 정보 |
| 상징 그래픽 | 3D 행성 구(PlanetStill) | 제공 축구공 PNG(ball.png), 구장 PNG |
| 핫핑크 | 금지 | 패키지에도 없음(일치) |
| 주말 색(토 파랑·일 빨강) | CEO 12-23 지시 | 패키지 달력(27)도 같음 — 토 `#97BDFF`, 일 `#FA8989` |

## 3. 90개 화면 → 기존 라우트·데이터·권한 대조표

화면마다 구현 파일, 동작 여부, 캡처는 [90개 화면 표](kickday-kit-full/screens.md)에 있다.

표기: **있음**=기존 화면/모달 재사용·재스타일, **부분**=기존 데이터로 일부 가능, **신규**=백엔드/데이터 없음(§4). 권한: A=팀장(admin), M=팀원, 모두=둘 다, 비로그인.

| # | ID | 화면 | 연결할 기존 라우트/컴포넌트 | 데이터 | 권한 | 상태 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | splash | 스플래시 | `Onboarding` 첫 장면(처음 여는 사람). 다시 여는 사람은 app.json splash → 2 | — | 모두 | ✅ 묶음 7 |
| 2 | loading | 불러오는 중 | `LoadingScreen` (RootNavigator 로그인 확인·`TeamLoading`) | teamStore.loading | 모두 | ✅ 묶음 7 |
| 3 | intro1 | 서비스 소개 | `Onboarding` 1장 | onboardingStore | 비로그인 | ✅ 묶음 7 |
| 4 | intro2 | 팀 초대 안내 | `Onboarding` 2장 | — | 비로그인 | ✅ 묶음 7 |
| 5 | intro3 | 일정 안내 | `Onboarding` 3장 | — | 비로그인 | ✅ 묶음 7 |
| 6 | intro4 | 팀 편성 안내 | `Onboarding` 4장 | — | 비로그인 | ✅ 묶음 7 |
| 7 | intro5 | 정산 안내 | `Onboarding` 5장 | — | 비로그인 | ✅ 묶음 7 |
| 8 | intro6 | 시작 안내 | `Onboarding` 6장 → markSeen | onboardingStore | 비로그인 | ✅ 묶음 7 |
| 9 | permissions | 권한 안내 | `PermissionsScreen` — 로그인 뒤 한 번(알림은 계정이 있어야 등록된다) | 기기 권한 | 로그인 | ✅ 묶음 7 |
| 10 | login | 로그인 | `Login` | authService(이메일·카카오·네이버) | 비로그인 | ✅ 묶음 7 |
| 11 | emailin | 이메일 로그인 | `EmailLogin` | authService | 비로그인 | ✅ 묶음 7 |
| 12 | socialin | 간편 로그인 | `SocialLogin` (카카오·네이버·Google 중 설정된 것만) | Edge Functions | 비로그인 | ✅ 묶음 7 |
| 13 | signupform | 회원가입 | `SignUp` | authService, terms | 비로그인 | ✅ 묶음 7 |
| 14 | termsdoc | 약관 보기 | `TermsDocModal` | terms.ts | 비로그인 | ✅ 묶음 7 |
| 15 | forgot | 비밀번호 찾기 | `ForgotPassword` | authService | 비로그인 | ✅ 묶음 7 |
| 16 | resetpw | 비밀번호 재설정 | `ResetPassword` (재설정 링크로 열렸을 때만) | recoveryMode | 링크 세션 | ✅ 묶음 7 |
| 17 | teamstart | 팀 시작 | `TeamStartScreen` | teamService | 로그인·팀 없음 | ✅ 묶음 7 |
| 18 | makeclub | 팀 만들기 | `TeamStartScreen` 만들기 (`create_team` 함수) | teams insert, 지역(home_place) | 로그인 | ✅ 묶음 7 |
| 19 | joinclub | 초대 코드 입력 | `TeamStartScreen` 참여 + pendingInviteStore | invite_code | 로그인 | ✅ 묶음 7 |
| 20 | home | 팀장 홈 | `Main/Home` | attendance·team·notifications·announcements | A | ✅ 묶음 1 |
| 21 | memberhome | 팀원 홈 | `Main/Home` (role 분기) | 같음 + settlement(내 몫) | M | ✅ 묶음 1 |
| 22 | empty | 첫 경기 만들기 | Home 빈 상태 → `MatchForm`(정기 경기는 `{repeat}`) | matches 0건 | A(M은 안내문) | ✅ 묶음 1 |
| 23 | homeerr | 홈 오류 | Home 오류 상태(attendanceStore.error) | — | 모두 | ✅ 묶음 1 |
| 24 | homeload | 홈 로딩 | Home 스켈레톤 | loaded 전 | 모두 | ✅ 묶음 1 |
| 25 | poll | 참석자 명단 | `Roster` 화면(RosterScreen) + 미응답 알림(notifyTeam) | votes, members | 모두(독촉 A) | ✅ 묶음 1 |
| 26 | voted | 투표 완료 | Home MatchCard 참석 상태(미니 코트·구장 정보) | myVote, venue | 모두 | ✅ 묶음 1 |
| 27 | calendar | 월간 일정 | `Attendance`(AttendanceScreen) CalendarGrid·MonthNavigator·ScheduleRow | matches | 모두 | ✅ 묶음 2 |
| 28 | detail | 경기 상세 | `MatchDetail` 화면 (+날씨·예약·매치데이) | match, votes | 모두 | ✅ 묶음 2 |
| 29 | menu | 경기 관리 메뉴 | `MatchDetail` 오른쪽 위 메뉴 시트 | updateMatch/deleteMatch | A | ✅ 묶음 2 |
| 30 | editgame | 경기 수정 | `MatchForm {matchId}` | updateMatch | A | ✅ 묶음 2 |
| 31 | booking | 구장 예약 기록 | `Booking {matchId}` + bookingStore | booking 기록(구장 실예약 아님) | A | ✅ 묶음 2 |
| 32 | calempty | 일정 없음 | `Attendance` 빈 날짜 → `MatchForm {date}` | — | A | ✅ 묶음 2 |
| 33 | calerror | 일정 오류 | `Attendance` 오류(달력 유지) | — | 모두 | ✅ 묶음 2 |
| 34 | create | 경기 만들기 | `MatchForm` | createMatch | A | ✅ 묶음 2 |
| 35 | deadline | 직접 마감 설정 | `MatchForm` 직접 설정 + DateTimeSheet | vote_deadline | A | ✅ 묶음 2 |
| 36 | venue | 구장 검색 | VenuePicker(PlaceSearchModal.tsx) | venueService | A | ✅ 묶음 2 |
| 37 | venuedetail | 구장 상세 | VenueDetailSheet | place | A | ✅ 묶음 2 |
| 38 | ready | 경기 전 팀 편성 | `Matchday` 시작 전(AdminDay + TeamBoard, 코트 자리 pitchSlots) | assignmentStore | A(편성) / M 보기 | ✅ 묶음 6 |
| 39 | match | 경기 기록 | `Matchday` 기록(RecordPanel·GoalSheet·GoalLog) | matchdayStore, timerStore | A | ✅ 묶음 6 |
| 40 | result | 경기 종료 | `Matchday` 끝난 뒤(ResultPanel) → 이 경기 정산 | goals, mvp | 모두 | ✅ 묶음 6 |
| 41 | livemember | 팀원 경기 화면 | `Matchday` (role=member) | 실시간 점수(useTeamRealtime) | M | ✅ 묶음 6 |
| 42 | autoresult | 자동 종료 | `Matchday` 시작 후 4시간(matchdayPhase) | matchdayStore | 모두(수정은 A) | ✅ 묶음 6 |
| 43 | stuck | 기록 복구 | `Matchday` 위 복구 시트 | timerStore, matchdayStore | A | ✅ 묶음 6 |
| 44 | nomatch | 경기 없는 날 | `Matchday` 가까운 경기 없음 | matches | 모두 | ✅ 묶음 6 |
| 45 | pay | 팀장 정산 | `Settlement` 팀장 화면 | settlementStore | A | ✅ 묶음 3 |
| 46 | memberpay | 팀원 정산 | `Settlement` 팀원 화면 | settlementStore | M | ✅ 묶음 3 |
| 47 | pastpay | 지난 정산 | `PastSettlements` | settlements | 모두 | ✅ 묶음 3 |
| 48 | nopay | 정산 없음 | `Settlement` 빈 상태 | — | 모두 | ✅ 묶음 3 |
| 49 | sendmoney | 송금 방법 | `SendMoneySheet` | payments.marked | M | ✅ 묶음 3 |
| 50 | newpay | 정산 만들기 | `SettlementForm` | create_settlement RPC | A | ✅ 묶음 3 |
| 51 | bankform | 계좌 등록 | `SettlementAccount` (팀 설정의 계좌) | settlements.account | A | ✅ 묶음 3 |
| 52 | bankpick | 은행 선택 | `BankSheet` | 은행 목록 | A | ✅ 묶음 3 |
| 53 | team | 팀장용 팀 홈 | `Team` (role=admin) | team, members | A | ✅ 묶음 4 |
| 54 | memberteam | 팀원용 팀 홈 | `Team` (role=member) | 같음 | M | ✅ 묶음 4 |
| 55 | roster | 멤버 관리 | `Members`, 관리는 `MemberSheet` | team_members.role | A | ✅ 묶음 4 |
| 56 | memberfind | 멤버 검색 | `Members` 검색 | members | 모두 | ✅ 묶음 4 |
| 57 | membernone | 검색 결과 없음 | `Members` 결과 없음 | — | 모두 | ✅ 묶음 4 |
| 58 | posts | 공지 목록 | `Announcements`, 투표는 `PollSheet` | announcements, polls | 모두 | ✅ 묶음 4 |
| 59 | post | 공지 상세 | `Announcement` | announcement | 모두 | ✅ 묶음 4 |
| 60 | compose | 공지 작성 | `AnnouncementFormSheet` | announcements | A | ✅ 묶음 4 |
| 61 | pollform | 투표 만들기 | `PollFormSheet` | polls | A | ✅ 묶음 4 |
| 62 | regionsearch | 활동 지역 검색 | `Region` | search-places | A | ✅ 묶음 4 |
| 63 | manage | 팀 설정 | `TeamSettings` | teamSettingsService | A | ✅ 묶음 4 |
| 64 | settingerror | 팀 설정 오류 | `TeamSettings` 오류 상태 | — | A | ✅ 묶음 4 |
| 65 | profile | 마이페이지 | `MyPage` | 세션, team_members | 모두(팀 설정은 팀장) | ✅ 묶음 5 |
| 66 | settingspage | 앱 설정 | `AppSettings` | 기기 권한, terms.ts | 모두 | ✅ 묶음 5 |
| 67 | deletion | 계정 삭제 확인 | `DeleteAccountSheet` | account_deletion RPC | 모두 | ✅ 묶음 5 |
| 68 | news | 알림 | `Notifications` | notifications | 모두 | ✅ 묶음 5 |
| 69 | nonews | 알림 없음 | `NoticeSheet` | — | 모두 | ✅ 묶음 5 |
| 70 | badnews | 알림 오류 | `NoticeSheet` 오류 상태 | — | 모두 | ✅ 묶음 5 |
| 71 | error | 전체 오류 | `ConnectionError` | — | 모두 | ✅ 묶음 5 |
| 72 | offline | 오프라인 | 홈 탭이 바뀜(`SavedScheduleScreen`) | 기기 저장(`savedSchedule`) | 모두 | ✅ 묶음 5 |
| 73 | discover | 경기 찾기 | `Discover` 탭. 서버 전에는 우리 팀 경기와 내 참여 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 74 | findfilters | 경기 필터 | `Discover` 필터 시트 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 75 | savedgames | 관심 경기 | `Discover` 관심 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 76 | openpeople | 공개 경기 상세·참여자 | `OpenMatch` 참여자 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 77 | openinfo | 공개 경기 상세·정보 | `OpenMatch` 정보 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 78 | openchat | 공개 경기 상세·채팅 | `OpenMatch` 채팅 | openMatchService | 참가자 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 79 | openconfirm | 참석 확인 | `OpenMatch` 참석 확인 시트 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 80 | mygames | 내 참여 경기 | `Discover` 내 참여 | matches, votes + openMatchService | 모두 | ✅ 묶음 9 (우리 팀 경기는 동작) |
| 81 | publishgame | 경기 등록 | `PublishMatch` | openMatchService | A | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 82 | clubpanel | 팀 관리 | `Club` 탭(팀장의 팀 탭). 팀원은 `Team`(54) | team, matches | A | ✅ 묶음 8 |
| 83 | hiring | 팀원 모집 | `Hiring` (모집 글을 다른 앱으로 보내기) | recruitService, 초대 링크 | A | ✅ 묶음 8 (앱 안 등록은 `server-approval/05`) |
| 84 | applications | 가입 신청 관리 | `Applications` (받을 서버가 없어 입구를 숨김) | recruitService | A | ✅ 묶음 8 (`server-approval/05`) |
| 85 | feesummary | 이번 경기 비용 | `Costs` 탭(팀장의 정산 탭) 이번 경기. 팀원은 `Settlement`(46) | settlement, booking | A | ✅ 묶음 8 |
| 86 | feearchive | 비용 내역 | `Costs` 내역 (월별) | settlements, bookings | A | ✅ 묶음 8 |
| 87 | player | 내 정보 | `Profile` 탭 | matches, attendance_votes, match_goals | 모두 | ✅ 묶음 5 (레벨·매칭 팀·관심 경기 제외 §4) |
| 88 | noresults | 검색 결과 없음 | `Discover` 빈 결과 | openMatchService | 모두 | ✅ 묶음 9 (서버 대기, 입구 숨김: `server-approval/08`) |
| 89 | records | 개인 기록 | `Records` | 위와 같음 | 모두 | ✅ 묶음 5 |
| 90 | groundcard | 참석 후 구장 안내 | Home MatchCard 참석 후 구장 카드 → PlaceDetail | venue, myVote | 모두 | ✅ 묶음 1 |

## 4. 백엔드가 없어 새로 필요한 것 (운영 DB 변경은 이번 작업에서 금지 — 설계만)

1. **공개 경기(73–81, 88)**: 표와 함수, 스토어 요건은 `docs/server-approval/08-public-matches.md`. 80의 우리 팀 경기는 서버 변경 없이 동작한다.
2. **팀원 모집·가입 신청(83, 84)**: `team_recruitments`(지역·포지션·문구), `team_applications`(user, 상태, 승인 RPC → team_members insert). 지금은 초대 코드 즉시 가입뿐.
3. **비용 항목(85, 86)**: 정산에 항목별 비용(`settlement_items`: 구장비·공·음료 등). 현재는 총액·1인 금액만.
4. **레벨·매칭 팀·관심 경기(87, 89)**: 레벨을 매길 기준, 상대 팀을 가리키는 값, 관심 경기는 공개 경기와 함께라 뺐다(`server-approval/08`). 상대 팀은 이름 글자만 있다. 필요하면 `matches.opponent_team_id`.
5. **오프라인(72)**: 서버 변경과 새 패키지 없이 만들었다. 연결 상태는 서버로 나가는 요청의 성공·실패로 안다(`src/lib/online.ts`).
6. **투표 취소(같은 응답 다시 누르기 = null)**: 패키지 `voteToSave`는 취소다. 지금은 본인 표를 지우는 RLS 정책이 없어 앱은 기존대로 아무 일도 하지 않는다. 필요한 것: `attendance_votes` DELETE 정책(본인 행·경기 open·마감 전, `votes_update_own`과 같은 조건). 참석 표 삭제 시 대기 승격 기록은 `attendance_votes_record_promotion`이 delete에도 걸려 있어 이미 처리된다.
   ```sql
   -- 설계만. supabase/migrations 에 넣지 않았다.
   create policy "votes_delete_own" on attendance_votes for delete using (exists (
     select 1 from matches m join team_members tm on tm.team_id = m.team_id
     where m.id = attendance_votes.match_id and tm.id = attendance_votes.team_member_id
       and tm.user_id = auth.uid() and m.status = 'open'
       and (m.vote_deadline is null or m.vote_deadline > now())));
   ```
7. **공지 → 경기 연결(59)**: `announcements.match_id`(nullable).
8. **알림 종류(68)**: 개별 읽음은 서버 변경 없이 된다. 알림에 종류·화면 칸이 없어 제목 끝말로 갈 곳을 정한다. 필요하면 `notifications.screen text`, `notifications.match_id uuid`.
9. **주차 안내(90)**: 주차 정보를 담을 곳이 없어 항상 '구장에 문의'로 보인다. 필요하면 `matches.parking_note text null`(팀장이 경기 만들 때 입력).
10. **팀 전환(23·24 머리의 팀 이름 ⌄ → myteams)**: 여러 팀을 오가는 화면이 없어 지금은 팀 탭으로 간다.
11. **유니폼 안내(28)**: 담을 곳이 없어 줄을 숨겼다. 필요하면 `matches.uniform_note text null`.
12. **예약 상태·예약자(31)**: `match_bookings`에는 기록이 있느냐 없느냐뿐이라 '기록 전/기록 있음'만 보여 준다(2026-12-25에 '예약 완료'에서 바꿈, `docs/venue-booking`). '확인 필요'와 예약자를 쓰려면 `match_bookings.status text check (status in ('before','done','check')) default 'done'`, `booker_name text null`과 `save_match_booking` 인자 추가.
13. **우천 결정(28)**: 저장할 곳이 없어 알림만 보내고 앱을 켜 둔 동안만 기억한다. 필요하면 `matches.weather_decision text null`.
14. **구장 바닥·주차(37)**: 장소 검색 결과에 없다. 유형은 검색 분류(풋살장·실내)까지만 보인다.
15. **반복 경기 묶음(30)**: 반복으로 만든 경기들을 잇는 값이 없어 '이후 경기 모두 수정·취소'를 할 수 없다. 필요하면 `matches.series_id uuid null`.
16. **계좌·납부 상태 열람 범위(46·49)**: 지금 RLS 는 그 팀의 모든 팀원에게 정산·팀 설정의 계좌와 남의 납부 행을 읽게 한다. 앱은 필요한 것만 묻도록 고쳤지만 서버는 막지 않는다. 승인용 완성안: `docs/server-approval/01-settlement-privacy.md`.
17. **입금 확인 되돌리기(45)**: 서버 변경 없이 '완료' 목록에 넣었다. 진행 중인 정산에서 팀장만, 한 번 묻고 되돌린다.
18. **공지 확인(59)**: 누가 읽었는지 저장할 곳이 없어 '공지 확인했어요' 버튼을 뺐다. 필요하면 `announcement_reads(announcement_id, team_member_id, read_at)`.
19. **투표 복수 선택(61)**: `poll_responses`가 사람마다 한 줄이라 스위치를 뺐다. 필요하면 `polls.multiple boolean`과 응답 고유 조건 변경.
20. **가입 승인(63·84)**: 저장 칸은 있지만 가입 함수가 읽지 않는다. 켜도 바로 가입되므로 스위치 대신 '승인 없이 바로 가입돼요'라고 적었다. 승인용 안: `docs/server-approval/05-recruitment.md`(2번과 함께).
21. **초대 코드 재발급(63)**: 앱에도 서버에도 없다. 필요하면 팀장만 부를 수 있는 함수 `rotate_invite_code(team_id)`.
22. **실력·초대 코드 읽기 범위(55, 63)**: 앱은 팀장일 때만 그 칸을 묻는다. 직접 묻는 길까지 막는 SQL 안은 `docs/server-approval/04`. 내보낸 멤버의 정산 기록 보존은 `docs/server-approval/03`.

23. **종류별 알림 설정(66)**: 저장할 곳도, 보낼 때 걸러 줄 서버도 없어 스위치를 뺐다. 필요하면 `notification_preferences(user_id, kind, enabled)`와 `notify-team`의 거르기.
24. **프로필 고치기(65)**: 이름·사진을 바꾸는 화면이 패키지에도 앱에도 없다.
25. **자책골(39)**: 표에는 `match_goals.is_own_goal`이 있지만 저장 함수에 받을 인자가 없고, 표에 직접 넣으면 점수와 나뉘어 저장돼 어긋날 수 있다. 지금은 '점수만 기록'으로 넣고 자책골 표시는 남지 않는다고 적었다. 승인용 안: `docs/server-approval/06-own-goal.md`.
26. **남은 시간 공유(41)**: 타이머는 팀장 기기에만 있어 팀원에게는 쿼터만 보인다. 필요하면 `match_games.ends_at timestamptz null`, `left_seconds int null`과 팀장만 쓰는 함수.
27. **실제 경기 시간(40·42)**: 저장하지 않아 '진행한 쿼터'로 보인다. 26번을 만들면 함께 풀린다.
28. **팀 만들기 요청 번호(18)**: 저장된 뒤 답을 못 받으면 앱은 추측하지 않고 그사이 생긴 '내가 만든 팀'을 보여 주고 고르게 한다. 같은 요청인지 확실히 아는 안: `docs/server-approval/07-create-team-request.md`.
29. **초대 코드로 팀 미리 보기(19)**: 참여하기 전에 팀 이름을 볼 수 없어 패키지의 팀 카드를 뺐다. 필요하면 코드를 받아 팀 이름·지역·인원만 주는 함수 `preview_team_by_invite(p_code)`. 코드를 마구 넣어 보지 못하게 횟수를 제한한다.
30. **삭제된 팀의 초대 코드(19)**: 팀을 지우면 코드도 사라져 틀린 코드와 구분할 수 없다. 필요하면 `deleted_invites(code_hash, deleted_at)`를 남기고 `join_team_by_invite`가 다른 오류를 준다.
31. **약관 동의 기록(12·13)**: 이메일 가입은 동의한 항목을 가입 정보에 남긴다. 간편 로그인은 남길 곳이 없다. 필요하면 `consents(user_id, doc, version, agreed_at)`.

승인받을 서버 작업은 `docs/server-approval/README.md`에 모은다.

## 5. 화면 연결 (패키지 prototype.js 기준)

- 탭: 홈(Home)·경기(Discover = 73)·팀(Team)·정산(Settlement)·내 정보(Profile). 월간 일정(Attendance)과 매치데이(Matchday)는 탭바에 없는 라우트이고 각각 경기·팀 탭이 켜진다. 푸시 이동 이름은 그대로다.
- 홈: 내 경기→Discover 내 참여(공개 경기 서버가 생기면 '경기 찾기'→Discover로 저절로 바뀐다), 팀 관리→Club, 정산→Costs(팀원은 Settlement), 일정→Attendance, 배너 팀장→Hiring(83)·팀원→공지 상세, 매치데이→Matchday, 참석 명단→Roster(25), 공지→공지 목록, 시간→경기 상세(28), 코트→구장 정보(90).
- 일정(27)→경기 상세→메뉴(29)→수정(30)·예약(31)·명단(25). 경기 만들기(34)는 저장하면 일정으로 돌아가 그 날짜를 연다. 상세·만들기·예약은 탭 위에 쌓이는 화면이라 탭으로 돌아갈 때는 `popTo('Main', …)`을 쓴다(`navigate`는 Main 을 하나 더 쌓는다).
- 팀장 탭: '팀'은 82(Club), '정산'은 85·86(Costs). 53 팀 정보와 45 입금 확인은 그 안에서 열고 뒤로 돌아온다. 팀원 탭은 54·46 그대로. 팀장이 아니게 되면 관리 화면은 닫히고, 팀원이 이름으로 열어도 팀원 화면이 나온다.
- 경기(Discover): 팀 경기·내 참여 → 경기 상세(28), 달력 → 27, 팀장은 경기 만들기(34). 서버가 생기면 찾기(73)·관심(75) → 상세(76~78) → 79, 팀장은 경기 등록(81) → 등록한 경기 상세.
- Android 뒤로 버튼은 탭 화면에서 홈으로 가고, 홈에서는 앱을 나간다(React Navigation 기본).
- 내 정보(87): 톱니→앱 설정(66), 숫자·기록→89, 참여 경기→Discover 내 참여(80), 프로필과 팀 설정→마이페이지(65). 팀 탭의 '내 정보'도 65. 65에서 팀·일정·지난 정산·앱 설정·팀 설정(팀장). 66 '회원 탈퇴'→67.
- 벨: 볼 알림이 있으면 68, 없으면 보던 화면 위에 69·70. 알림을 누르면 공지 목록·정산·일정으로. 푸시는 같은 팀이면 그 탭, 다른 팀이면 홈.
- 로그인 확인이나 팀 목록을 못 불러오면 71, 연결이 끊기면 홈 탭이 72로 바뀐다.
- 경기 당일(Matchday): 오늘·내일 경기면 38, 시작하면 39(팀원 41), 끝나면 40·42, 더 먼 경기뿐이면 44. 40 → 정산 만들기 또는 이미 만든 정산. 진행 중이면 홈 맨 위 줄과 경기 상세 버튼으로 돌아온다(`useLiveMatch`).

## 6. 작업 순서

| 묶음 | 화면 | 수 | 상태 |
| --- | --- | --- | --- |
| 1 | 공통 토대 + 홈 20–26, 90 | 8 | ✅ |
| 2 | 경기·일정 27–37 (+ 홈 이후 일정·팀 소식) | 11 | ✅ |
| 3 | 정산 45–52 | 8 | ✅ |
| 4 | 팀·공지·투표 53–64 | 12 | ✅ |
| 5 | 내 정보·설정·알림·오류 65–72, 87, 89 | 10 | ✅ |
| 6 | 경기 당일 기록 38–44 | 7 | ✅ |
| 7 | 시작·로그인·팀 만들기 1–19 | 19 | ✅ |
| 8 | 팀 관리·모집·가입 신청·비용 82–86 | 5 | ✅ |
| 9 | 공개 경기 73–81, 88 | 10 | ✅ |

## 7. 공통 토대 (묶음 1에서 만든 것)

- `src/theme.ts`: 앱 전역 색·글자·모서리·크기. 색은 `src/kickday/tokens.ts`에서 가져온다. 새 화면은 여기 이름만 쓴다.
- `src/components/`: TabHeader(로고·제목·벨), StackHeader(뒤로+제목), IconButton, PrimaryButton(`icon`·`compact`), ForestSurface(초록 카드), ListGroup·ListRow·SectionTitle, Sheet, Field, Chip, Segmented, Avatar·AvatarStack, EmptyState(빈·오류·준비 중), Skeleton·Pulse, StatusNote, Toast. 묶음 2에서 추가: FormScreen(입력 화면 한 벌 — 키보드 위 저장 버튼), CheckBox, FieldLabel·FieldButton.
- 깊이감은 그림자 없이 면 밝기 단계(바탕 #0E1113 → 카드 #1B2024 → 올림 #292F33)와 카드보다 한 단계 밝은 1px 가장자리(#262D31).
- 움직임은 기존 것만: Pressable 눌림, 탭 전환, Appear, Sheet 스프링, Segmented 이동, Skeleton. 모두 '동작 줄이기'를 따른다.

## 8. 검수 방법

- `npx tsc --noEmit`, `scripts/check-*`(52개, `node scripts/checks.mjs`).
- 캡처·측정: package.json `main`을 잠시 `scripts/kickday-preview/index.tsx`로 바꾸고 `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview npx expo export -p web --output-dir <dist>` 후 되돌린다. 이어서 `node scripts/kickday-preview/shots.mjs`(캡처 + 간격·터치·겹침·잘림·밑선 재기), `motion.mjs`(움직임을 프레임으로 재기). 예시 데이터는 이 폴더에만 있고 네트워크는 모두 끊는다.
- 결과: `docs/kickday-kit-full/bundle-1/` ~ `bundle-9/`. 화면별 파일은 [표](kickday-kit-full/screens.md).
- 실기기 확인은 따로 필요하다(글꼴 렌더링, 안전 영역, 흑백 공 필터, 스프링 느낌).

## 9. 패키지 값과 다르게 쓴 곳 (묶음 1)

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 버튼 50, 다른 탭 머리 68, 줄 54~58 | 48, 72, 56 | 8의 배수. 눈에 띄는 차이 없음 |
| 홈(20~26) | 시안 PNG(360 폭)에서 잰 값 그대로: 좌우 18(모든 화면 공통), 머리 68, 경기 카드 144/259, 응답 버튼 46·사이 6, 빠른 버튼 81·사이 9, 배너 69, 안내 줄 58 | 8의 배수보다 시안 비율 우선 (검수 반영) |
| 시각 글자 54 (폭 15%, 45~58) | 52 (폭 14.4%, 45~56) | 시안 PNG 는 다른 글꼴로 그려져 있다. Pretendard 에서 같은 높이(38)가 되는 크기 |
| 인사말 자간 -0.95 | -0.3 | 위와 같은 이유. 시안 PNG 와 줄 폭이 같아진다 |
| 달력 카드 안쪽 여백 8 | 6 | 좌우 18 에서도 360 폭 날짜 칸 44 |
| 뒤로·닫기·벨 42, 응답 칸 37 | 44, 44 | 터치 44 |
| 명단 줄 44·아바타 35 | 48·32 | 8의 배수 |
| 빈 체크 칸 테두리 #303739 | #6F7D78 | 테두리가 유일한 표시라 3:1 이상. 입력칸 테두리는 시안 값 #303739 그대로 (칸 이름·면 밝기로 구분, 포커스·오류 테두리만 3:1 이상) |
| 24 로딩 카드 68/224 → 본 화면 144/259 | 배치는 시안 그대로. 인사말·경기 카드가 새 자리에서 등장 움직임(220ms, 10)으로 나타남 | 자리 차이 76 은 남는다. 미끄러뜨리지 않고 새 자리에서 떠오르게 한다 |
| 응답 칸 안쪽 여백 4 | 2 | 바깥 높이 48 안에 터치 44를 넣기 위해 (8의 배수 예외) |
| 정원 차면 참석 불가 | '대기 신청'·'대기 N번' | 기존 대기 규칙 유지 |

### 묶음 2

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 27 목록의 '대외전' | '대외전 vs 상대 팀' | 상대 팀 자료가 있다 |
| 27 지난 날짜에도 같은 안내 | 지난 날짜·팀원에게는 만들기 버튼 없음 | 지난 경기는 만들 수 없고 팀원은 권한이 없다 |
| 28 투표 마감 '1일 전' | 실제 날짜·시각 | 직접 설정·마감 없음까지 한 가지로 정확히 |
| 28 유니폼 줄 | 숨김(§4-11), 대신 날씨·구장 예약 줄 | 자료가 있는 것만 |
| 30·34 브라우저 기본 날짜·시간 칸 | 앱의 달력·휠 시트 | 휴대폰마다 다른 기본 창 대신 같은 디자인 |
| 30 | 쿼터 시간 칸 추가 | 기존 기능 유지 |
| 31 예약 상태 3칸 고르기·예약자 | 상태 표시만, 예약자 숨김(§4-12), 예약번호·예약 링크 칸 추가 | 자료가 있는 것만 + 기존 기능 유지 |
| 36·37 | 위치 허용 안내, 저장한 대관비 | 기존 기능 유지 |
| 36 | 머리 오른쪽 '지도' 버튼과 지도 보기, 저장·최근·제휴 구장에도 거리 | CEO 결정(카카오 지도). 나머지 배치는 그대로. `docs/kakao-venue-map/README.md` |
| 달력 칸 42 등 | 44(320 폭에서는 가로 38) | 터치 44. 320 폭은 7칸이 물리적으로 들어가지 않는다 |
| 20·21 아래 빈 곳 | 이후 일정(2경기)·팀 소식, 오늘·내일 닫히는 투표는 참석 수 옆에 '내일 마감' | CEO 결정. 기존 요소 위치는 그대로 |

### 묶음 3

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 나머지 원을 앞 사람부터 1원씩(`rules.splitWon`), 합계 = 총액 | 10원 단위로 올려 모두 같은 금액, 남는 돈을 화면에 적음 | 기존 `splitAmount`·`create_settlement`·예약 반영이 모두 이 규칙이다. 예: 100,001원 ÷ 3명 = 패키지 33,334·33,334·33,333 / 앱 33,340 × 3 = 100,020(19원 더 모임) |
| 45 진행률 = 받은 돈 ÷ 총액 | 낸 사람 수 ÷ 대상 수 | 올림 때문에 받은 돈이 총액을 넘을 수 있다. 다 내기 전에는 100%가 되지 않는다 |
| 45 납부 처리·입금 확인 바로 저장 | 보냈다고 알리지 않은 사람과 '모두 확인'은 한 번 묻는다. '완료' 줄에 '되돌리기' | 돈 기록이라 잘못 누르기 쉽다 |
| 45·46 | 올림으로 더 모이는 돈이 있으면 '10원 단위로 올려 N원이 더 모여요' 한 줄 | 총 금액과 모이는 돈이 달라서. 차이가 0이면 숨긴다. 47은 모인 돈을 보여 주지 않아 그대로 둔다 |
| 45 | 'N명 모두 입금 확인', '정산할 경기', '다른 진행 중 정산', 구장비가 어긋날 때 한 줄 | 기존 기능 유지. 해당할 때만 보인다. '다른 진행 중'은 새 정산을 만들면 앞 정산이 화면에서 사라지던 문제를 고친 것 |
| 45 알림 버튼 자리 | 모두 내면 '정산 완료' | 완료 처리 자리가 시안에 없다 |
| 46 확인 대기 | '아직 안 보냈어요' | 잘못 누른 송금 표시를 되돌리던 기능 |
| 46 | 팀원에게 보이던 전체 납부 명단을 뺌 | 시안에 없고, 누가 안 냈는지는 팀장만 알면 된다 |
| 47 금액만 | 금액 · 인원 | 기존 화면에 있던 인원 유지 |
| 49 | 휴대폰에서만 은행 앱 4개 열기 버튼 | 기존 기능. 웹에서는 열 수 없어 숨긴다 |
| 50 대상 줄 누를 수 없음 | 누르면 면제할 사람 고르기 | 기존 면제 기능 |
| 50 | 예약 구장비 안내, '다른 경기'(둘 이상일 때), '정산 없이 끝내기' | 기존 기능 유지 |
| 50 6만·8만·10만·12만 단추 | 뺌 | 예약 구장비가 자동으로 들어가고 시안에 없다 |
| 50 '정산 요청하기' | 정산이 저장된 뒤 낼 사람(나·면제·대기 제외)에게만 알림 한 번, 결과를 사실대로 표시 | 알림이 실패해도 정산은 남는다. 직접 쓴 정산 이름과 계좌는 알림에 넣지 않는다 |
| 51 고정된 예시 칸 | 입력칸. 팀 설정에 저장 | 실제 등록 화면. 이미 만든 정산의 계좌는 바뀌지 않는다 |
| 52 은행 9곳 | 21곳 + 검색한 이름 직접 입력 | 기존 목록 유지 |
| 은행 줄 52 | 52(51+선 1) | 8의 배수보다 패키지 비율 우선 |

- 탭바 정산 숫자(`dueCount`): 팀장은 팀 전체 미납 몫, 팀원은 자기가 아직 안 낸 몫. 전에는 팀원에게도 팀 전체 수가 보였다.
- 팀원의 정산 조회는 자기 납부 행과 자기가 낼 정산의 계좌만 묻는다. 인원은 걷는 돈 ÷ 1인당(`headCount`)으로 센다. 실시간도 자기 행만 듣는다.
- 저장이 끝난 뒤 조회 번호(`…Seq`)를 올리는 일은 `isActiveTeam` 확인 다음에 한다. 먼저 올리면 새 팀의 조회까지 취소돼 로딩에 멈춘다.
- 새 객체를 돌려주는 선택자는 `useShallow`로 감싼다. 안 그러면 화면이 끝없이 다시 그려진다.
- 저장 버튼은 `useLock`(두 번 누름)과 `isActiveTeam`(저장 중 팀 전환)을 같이 쓴다. 점검: `scripts/check-settlement-screen.mjs`. 화면 점검 틀은 `scripts/screen-harness.mjs`.
- 캡처·움직임 점검용 브라우저는 음소거로 뜬다. 경기 타이머의 호루라기는 점검에서 울리지 않는다.

### 묶음 4

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| '총무'와 '팀장' 두 역할 | 팀장 하나 | 저장되는 역할은 관리자·팀원 둘뿐이다. 저장 값은 그대로 |
| KD 팀 문장 | 팀 이름 앞 두 글자 | 팀마다 올린 문장이 없다 |
| 53·54 멤버 줄 | 5명·4명까지, 검색하면 전체에서 찾음 | 시안과 같은 줄 수. 나머지는 '관리'·'전체 보기' |
| 53·54 공지 자리 | 맨 위 공지 하나와 진행 중인 투표 하나 | 팀 탭에 있던 투표가 묻히지 않게 |
| 55 ··· | 누르면 역할·다음 경기 응답·실력·팀장 지정·내보내기 시트 | 기존 기능. 팀원이 열면 역할과 응답만 보인다 |
| 58 지난 공지 그림이 글마다 다름 | 모두 확성기 | 공지 종류를 저장하지 않는다 |
| 58 투표 줄 | 누르면 투표·결과 시트. 팀장은 밀어서 삭제하고 되돌릴 수 있음 | 기존 기능 |
| 59 경기 카드·'공지 확인했어요' | 뺌. 빈자리에 '다른 공지' | 저장할 곳이 없다(§4-7, 18) |
| 59 | 팀장에게 연필(수정·삭제) | 기존 기능 |
| 61 복수 선택 | 뺌. 마감 고르기와 선택지 빼기를 둠 | 저장할 곳이 없다(§4-19). 마감은 기존 기능 |
| 62 고정된 지역 목록 | 검색 전에는 우리 팀이 경기한 지역, 검색하면 장소 검색 결과의 시·군·구 | 가짜 목록을 넣지 않는다 |
| 62 | 누르면 바로 저장하고 63으로 돌아감 | 63에서 쓰던 이름은 그대로 남는다 |
| 63 가입 승인 스위치 | '초대 코드를 입력하면 승인 없이 바로 가입돼요' | 켜도 효과가 없다(§4-20) |
| 63 | '입금 계좌' 줄, 정기 경기에서 '이 시간으로 경기 만들기' | 묶음 3 계좌 화면으로 가는 길, 기존 기능 |
| 63 회비·용병·실력 입력 | 뺌. 저장된 값은 건드리지 않음 | 읽어 쓰는 곳이 없었다 |

- 되돌리기 어려운 동작(팀장 지정, 내보내기, 공지·투표 삭제, 저장하지 않고 나가기)은 한 번 묻는다.
- 내보내기 전에 그 사람의 납부 기록을 서버에서 확인한다. 끝나지 않은 몫이 있으면 막고, 없으면 함께 지워지는 것과 남는 것을 확인 창에 적는다.
- 밀어서 지운 투표는 4초 안에 화면을 떠나거나 팀을 바꾸거나 앱이 뒤로 가면 바로 지운다. 그 전에 앱이 강제로 꺼지면 지우지 않는다. 실패하면 목록에 되돌리고 어디에 있든 알린다. 공지는 밀어서 지우는 길이 없고 확인 뒤 바로 요청한다.
- 팀원의 빈 홈(22)에서 '팀 준비' 묶음을 뺐다. 팀원은 초대할 수 없는데 '팀원 초대'가 보였다.
- 0행이 바뀐 저장은 실패로 다룬다(`changedRows`).
- 점검: `scripts/check-team-screens.mjs`, `scripts/check-region.ts`. 점검 틀의 `Modal`은 닫혀 있으면 아무것도 그리지 않는다. 시트 안 버튼을 누르려면 먼저 시트를 열어야 한다.

### 묶음 5

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 65 팀 설정 줄 | 팀장에게만 | 팀원은 들어갈 수 없는 화면 |
| 66 알림 스위치 둘, 위치 스위치 | '팀 알림'·'위치 사용' 줄에 기기의 실제 값(허용됨/꺼짐/확인 못 함) | 종류별 설정을 저장할 곳이 없고(§4-23), 앱은 허용된 권한을 끌 수 없다. 누르면 묻거나 기기 설정을 연다 |
| 67 안내 한 줄 | 무엇이 지워지는지와 팀마다 어떻게 되는지 | 삭제 결과가 팀마다 다르다 |
| 67 '팀장 권한 넘기기' 늘 보임 | 넘기지 않으면 팀이 삭제될 때만 | 다른 팀장이 있으면 저절로 이어진다 |
| 67 '회원 탈퇴' 바로 | 한 번 더 묻는다 | 되돌릴 수 없다 |
| 68 알림 문구 | 앱이 실제로 보낸 제목과 내용 | 예시 문구를 지어내지 않는다 |
| 69·70 팀 화면 위 | 벨이 있는 화면 위 | 우리 팀 탭에는 벨이 없다 |
| 72 저장된 경기 | 내 응답을 함께 보임 | 끊긴 동안 내가 참석인지 알아야 한다 |
| 87 사진 | 이름 첫 글자 | 올린 사진이 없다 |
| 87 레벨·경험치 | 팀 이름·역할, 이번 달 참석 n / m경기 | 자료가 없다(§4-4) |
| 87·89 매칭 팀·함께 뛴 팀 | 도움 | 자료가 없다. 도움은 경기 기록에 있다 |
| 87 관심 경기 | 뺌 | 공개 경기(묶음 9)가 없다 |

- 기록 기준(`records.ts`): 끝난 경기만(팀장이 끝냈거나 시작 후 4시간), 정원 안 참석만, 내 모든 팀 합산, 자책골 제외, 달은 한국 시간. 취소한 경기는 서버에서 지워져 들어오지 않는다. 기록 표가 없는 서버면 0 대신 '—'. 나간 팀의 경기는 세지 않는다. 참석을 눌렀지만 실제로 오지 않은 것은 구분할 수 없다.
- 기기에는 경기 시각·장소·상대와 내 응답만 남긴다. 로그아웃·탈퇴·다른 계정·팀에서 나감이면 지운다. 오프라인이면 저장 요청을 보내지 않고 이유를 알린다.
- 탈퇴 요청의 답을 못 받으면 성공도 실패도 아니라고 말하고, 다시 누르면 계정이 남아 있는지 먼저 확인한다.
- 묶음 2의 참석 명단(25): 미응답자가 나뿐이면 알림 버튼 대신 '나만 아직 투표하지 않았어요'.
- 점검: `check-my-records`, `check-notice`, `check-offline`, `check-delete-account`, `check-my-screens`.

### 묶음 6

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 38 '경기 시작'만 | '타이머 없이 기록하기', '팀 추가', '○팀 없애기', 체크인을 버튼 아래에 추가 | 있던 기능인데 자리가 없다. 시작 버튼은 코트 바로 다음에 두고 나머지를 그 아래로 |
| 38 늘 시작 가능 | 경기 당일에만 시작 버튼 | 전날 잘못 누르지 않게 |
| 38 두 팀 5명 | 세 팀부터, 또는 한 팀이 8명을 넘으면 팀별 목록 | 코트에 겹치지 않게 놓을 수 없다 |
| 38 대외전 없음 | 우리 팀 명단 | 상대 선수는 자료가 없다 |
| 39 + 를 누르면 바로 1점 | 득점자 → 도움을 고르는 시트. '점수만 기록' 가능 | 득점·도움 기록을 유지 |
| 39 버튼 두 개 | '쿼터 종료', '시간 조정' 추가 | 쿼터와 타이머 기능 유지 |
| 39 득점 취소 바로 | 한 번 묻는다. 목록에서 아무 골이나 지울 수 있다 | 잘못 누르면 점수가 바뀐다 |
| 40·42 경기 시간 12분 | 진행한 쿼터 | 실제 시간은 저장하지 않는다(§4-27) |
| 40 MVP 선정 완료 | 표 수와 내 표 | MVP는 팀원 투표다 |
| 40 | 득점 기록, 팀 누적 기록 추가 | 있던 기능 |
| 41 남은 시간 | '2쿼터 진행 중' | 남은 시간은 팀장 기기에만 있다(§4-26) |
| 42 결과 확인하기 | '결과 확정하기'(팀장) | 자동 종료는 화면에서만 끝난 것으로 본다. 서버 상태는 팀장이 확정해야 바뀐다 |
| 43 안내 한 줄 | 합쳐지는 것·남는 것·저장되지 않은 것을 줄마다 | 사실대로 알려야 한다 |
| 뺀 것 | 행성 그림, 단계 막대, '지금 할 일', 날씨, 참석 투표 | 패키지에 없다. 날씨와 투표는 홈·경기 상세에 있다 |

- 43에서 합쳐지는 것: 기기에만 있던 기록은 연결되면 서버 기록에 더한다(골마다 번호가 있어 두 번 들어가지 않는다). 두 기기에서 같은 골을 각각 눌렀으면 둘 다 남는다. 버려지는 것: 고르던 중의 골, 다른 기기에서 지운 골. 서버가 거절한 것은 기기에 남겨 '다시 시도'와 '기기에서 지우기'를 준다.
- 득점·쿼터는 팀장일 때만 받는다. 기록 중 팀원이 되면 이미 넣은 골은 남기고 새 골은 받지 않는다고 알린다.
- 편성 저장은 전체를 지우고 다시 넣지 않는다. 새 편성을 먼저 넣고 빠진 사람만 지운다. 자리 맞바꾸기는 한 요청이다.
- 화면이 열리거나 보관한 타이머를 읽는 것만으로 타이머와 소리가 시작되지 않는다(`useTimer`). 가던 타이머도 멈춘 채 묻는다. 다른 화면을 보는 사이 끝난 쿼터는 늦게 불지 않는다.
- 점검: `check-record-loss`(기기 여러 대), `check-matchday-screen`, `check-timer-clock`(시간을 넣는 계산만), 기존 `check-matchday*`. **타이머 실행과 소리는 점검하지 않는다.**

### 묶음 7

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 3~8 예시 날짜·금액 | 날짜는 다음 토요일로 계산. 이름·금액·초대 코드는 소개 그림 안의 예시 | 지난 날짜가 보이지 않게. 그림은 낭독기가 읽지 않는다 |
| 9 권한 안내가 소개 다음 | 로그인 다음, 한 번만 | 알림은 계정에 등록된다. 켠 것만 '킥데이 시작하기'를 누를 때 기기에 묻는다. 거절하면 설정 화면에서 다시 켠다 |
| 10 약관 문장 | '이용약관', '개인정보처리방침'을 누르면 14가 열린다 | 읽을 수 있어야 동의할 수 있다 |
| 12 글자 로고, Apple | 각 서비스의 실제 표시. 설정된 수단만 | Apple은 iOS 단계로 미뤘다 |
| 11·13·16 비밀번호 칸 | 보기 버튼, 비밀번호 조건 | 있던 기능 |
| 13 동의 2개 | 5개와 '모두 동의' | 실제 약관 항목 수 |
| 14 한 문서 | 위의 버튼으로 5개 문서를 오간다 | 가입 화면에서 한 번에 확인 |
| 17 안내 문장 | '내 정보에서 다른 팀에도 참여할 수 있어요', 약관·탈퇴 링크 | 팀이 없는 사람도 탈퇴할 수 있어야 한다 |
| 18 팀 이름만 | 활동 지역(선택), 종목 | 종목은 만든 뒤 바꿀 수 없다 |
| 19 팀 카드 | 뺌 | 참여 전에 팀을 알려 주는 서버 기능이 없다(§4-29) |
| 뺀 것 | 행성 구(Three.js)와 `three`·`expo-gl`·`expo-linear-gradient` | 패키지에 없고 다른 곳에서 쓰지 않는다 |
| 65 '내 팀' | 팀 고르기 시트 | 17의 안내가 가리키는 곳. 팀 바꾸기 자리가 없었다 |

- 틀린 비밀번호와 없는 계정은 서버가 일부러 같은 답을 준다. 같은 문장으로 말하고 회원가입·간편 로그인을 안내한다. 비밀번호 찾기는 가입 여부와 관계없이 같은 화면이다.
- 초대: 로그인 전에 받은 코드는 7일 동안 기기에 두고, 처음 로그인한 계정에만 준다. 저절로 참여하지 않고 칸만 채운다.
- 계정이 바뀌면 화면을 그리기 전에 앞 사람의 자료를 비운다. 연결이 끊긴 것은 로그아웃으로 보지 않는다(`sessionCleanup`).
- 낱말 줄바꿈: 공통 `Text`에서 iOS `lineBreakStrategyIOS`, 웹 `word-break: keep-all`, Android 는 폭 없는 이음표(`lib/keepWords`).
- 단계가 바뀔 때만 맨 위로: `lib/useTopOnChange`.
- 점검: `check-auth`, `check-keep-words`, `motion.mjs`의 소개·권한·로그인·팀 만들기·단계 전환.

### 묶음 8

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 82 '가입 신청 3' | 서버가 생기기 전에는 줄을 숨긴다 | 받을 곳이 없어 늘 비어 있다 |
| 83 '모집 글 등록' | '모집 글 보내기'. 적은 글을 카카오톡 같은 앱으로 보내고, 초대 링크는 화면을 열 때마다 꺼져 있고 켰을 때만 넣는다 | 저장할 서버가 없다. 앱에 등록된 것처럼 보이지 않게 |
| 84 신청자 목록 | 화면과 동작은 만들었고 자료는 `recruitService.ts` 한 곳에서만 온다 | 서버가 생기면 그 파일만 바꾼다 |
| 85 구장비·공용비·기타 | 구장비와 '그 밖의 비용'(총액에서 구장비를 뺀 값). 이어진 예약이 없으면 '정산 금액' 하나 | 항목별로 저장하는 곳이 없다(§4-3) |
| 85 버튼 하나 | 상태에 따라 입금 확인하기, 정산 만들기, 구장비 적기 | 지금 할 일로 바로 |
| 85 아래 빈 곳 | 정산할 경기, 입금 확인 중인 정산 | 밀린 일을 놓치지 않게 |
| 86 날짜 | 제목에 같은 날짜가 이미 있으면 한 번만 적는다(`datedTitle`) | '11월 20일 · 11월 20일 구장비'가 되지 않게 |
| 86 완료된 비용만 | 비용 예상, 정산 전, 입금 확인 중, 완료를 달별로 | 정산 탭과 같은 숫자 |
| 머리의 K 표시 | 우리 팀 표시 | 다른 팀 화면과 같게 |

### 묶음 9

| 패키지 | 앱 | 이유 |
| --- | --- | --- |
| 73이 경기 탭의 첫 화면 | 서버 전에는 '팀 경기·내 참여' 두 칸. 73~79·81로 가는 길은 숨긴다 | 늘 보이는 탭을 비우지 않고, 안 되는 기능을 알리지도 않는다 |
| 홈 '경기 찾기' | 서버 전에는 '내 경기'(내 참여로) | 찾을 수 없는데 찾기라고 부르지 않는다 |
| 80은 공개 경기까지 | 우리 팀 경기 중 참석이나 대기를 누른 것. 지난 경기 5개와 '기록 보기' | 실제 투표만 쓴다 |
| 80 여러 팀 | 지금 고른 팀만 보이고 그렇다고 적는다 | 앱이 한 번에 한 팀의 자료만 읽는다 |
| 73 '서울·경기'와 '더보기' | '모든 지역'. 조건을 걸면 '지우기'가 생긴다 | 더 고를 조건이 없다. 고를 값은 지금 목록에 있는 것만 보인다 |
| 76 '남녀무관'·'친선 매치' | 지역, '바로 참석' 또는 '팀장 확인 후 참석' | 담을 자료가 없고, 신청하면 어떻게 되는지가 더 필요하다 |
| 76 참가자 이름 | 확정 전에는 '김○○'. 주최 팀은 팀 이름과 자리 수만 | 공개되는 개인 정보를 줄인다 |
| 78 채팅은 누구나 | 참석이 확정된 사람과 주최 팀장만. 이름과 시각, 신고, 차단을 더했다 | 스토어 요건 |
| 79 | 포지션 고르기, '앱에서 결제되지 않아요' | 76에 포지션이 보이려면 고를 곳이 필요하다 |
| 81 | 우리 팀 인원, 집합 시간, 준비물, 신청 확인 받기, 11v11, 다른 지역 | 76·77에 보이는 값을 적을 곳이 필요하다 |
| 없음 | 주최 팀장의 승인·거절, 모집 마감, 경기 취소 | 등록한 뒤 관리할 곳이 필요하다 |

마무리로 지운 것: 쓰지 않는 `ScreenBackground`, `WeatherBadge`, `kickday/rules.ts`, 예시 얼굴 사진(`portraits.png`), 예전 공 그림(`soccer-ball.png`), 부르는 곳 없는 구장 함수 둘과 대기 함수 하나, 색 이름 20개. 알림 아이콘 색과 스플래시 바탕을 새 색으로 맞췄다. 앱 아이콘 그림(행성)과 그 바탕 `#07100D`는 그대로다.

### 검수에서 찾아 고친 공통 규칙 (뒤 묶음에도 적용)
- 늦게 오는 자료는 자리를 잡아 두거나, 다 안 뒤에 그 아래를 그린다. 누르려던 버튼이 다른 버튼으로 바뀌면 안 된다. 점검: `motion.mjs`의 '늦게 온 자료가 누를 버튼을 밀지 않음'(20개 화면).
- 경기 결과는 화면 점수와 서버에 저장된 골이 같을 때만 확정한다. 못 올렸거나 거절된 골은 종료 창에서 다시 올리거나 지운다(`unsent`). 확정 직전에 서버 점수를 다시 읽는다. 기록 표가 없는 서버만 예외로, 점수가 이 기기에만 남는다고 알린다. 점검: `check-matchday-screen`, `check-record-loss`.
- 고르던 시트는 화면 단계가 바뀌어도 닫히지 않게 화면이 들고 있는다(`MatchdayScreen`의 `adding`).
- 답을 못 받은 요청의 결과를 추측해 다른 자료를 열거나 이름을 바꾸지 않는다. 후보를 보여 주고 사용자가 고른다(`MaybeMadeError`). 점검: `check-auth`.
- 팀장만 볼 자료(입금 계좌, 초대 코드, 실력, 남의 납부 상태)는 서비스에서 막는다. 팀원이면 요청이 나가지 않고, 묻는 칸에도 없다(`isTeamAdmin`, `check-role-access`). `teams`·`team_members`를 `*`로 읽지 않는다.
- 역할은 앱이 앞으로 올 때, 멤버 목록을 읽을 때, 실시간 알림이 올 때 다시 확인한다. 팀장이 아니게 되면 `onRoleChange`로 자료를 지우고 `onAccessLost`로 관리 화면을 닫는다.
- 시트가 닫힌 뒤 도착한 실패는 토스트로 알린다(`lock.alive()`, `tell`).

- 팀 자료를 담는 store 는 응답을 쓰기 전에 `isActiveTeam(요청한 팀)`을 확인하고, `onTeamSwitch` 로 전환 순간 비운다. 점검: `scripts/check-late-response.mjs`.
- 알림을 보낸 뒤에는 `notifyMessage(결과)`로 0명·일부·실패·성공을 구분해 말한다. 저장에 딸린 알림은 `notifyTeamOrTell`.
- `notify-team` 서버 함수에 `recipients`(대상 수)를 더했다. **배포 전이다.** 배포 전에도 앱은 동작하지만 팀 전체 알림에서 '몇 명 중'을 알 수 없다.
- 내 팀 목록을 다시 불러올 때 화면을 로딩으로 바꾸지 않는다(`RootNavigator`). 63 팀 대표 지역을 바꾸면 홈으로 튕기던 원인이 여기라 지금 고쳤다. 묶음 4 에서는 63 화면의 저장 중·실패 표시만 다룬다.
