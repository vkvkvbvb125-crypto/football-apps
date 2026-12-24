# 킥데이 Kickday-Kit 전체 UI 리뉴얼 — 분석·작업 계획·인수인계

- 작성: 2026-12-24 · 브랜치 `feature/kickday-kit-renewal` (기준 `origin/release/closed-test` 46be2c3, master보다 42커밋 앞섬)
- 지시: CEO(Muse 전달). 패키지(Kickday-Kit)의 색·이미지·여백·폰트를 그대로 따른다. 이전 CEO 색 결정과 다르면 이번 패키지를 따르고 차이를 아래 §2에 적는다.
- 이번 작업 범위(범위 조정 지시 반영): 분석·계획, 90개 화면 대조표, 토큰·자산·공통 컴포넌트 이식, 홈(20·21) 초안 + 시안 대조 캡처. **최종 디자인 판정·나머지 화면 구현은 다음 스레드.**

> **⚠ 결정 변경 (CEO 2026-12-24, 시안 재현 확인 후) — 아래 §2·§5·§6의 '패키지를 그대로' 부분보다 이 절이 우선한다.**
> - **철회**: 탭 구성 변경(홈·경기·팀·정산·내 정보)과 평면 탭바, 임시 내 정보 화면, 패키지 민트 `#45F5A5`·중성 검정 배경으로의 전역 색 교체, 홈의 축구공 PNG·빠른 버튼 4개·팀원 모집 배너.
> - **유지(기존)**: 탭 홈·일정·매치데이(가운데 행성 구)·정산·팀과 유리 질감 탭바, 초록 `#6EFF87` 계열과 다크그린 그라데이션 배경, 홈 상단 구성('D-2 다음 경기'·'오후 8:00'·'12월 26일 토요일'·장소|자체전·오른쪽 행성 구), '내 응답' + 참석(대기 신청)·불참·미정, 참석 게이지·미투표·투표 마감·미투표 독촉, 팀 소식, 이후 일정, Pretendard, 달력 주말 색.
> - **패키지에서 가져옴**: 카드 질감(테두리 안쪽 옅은 초록 선 + 오른쪽 위 빛)과 큰 모서리, 넓은 여백, 큰 글자 위계, 아바타 색(`theme.facePalette`), 버튼 위계(채운 초록 버튼은 화면마다 1개).
> - **규칙**: 노란 강조 글씨 `colors.alert #FFC94D`는 마감·독촉·정산에만. 간격은 8의 배수, 터치 영역 44 이상.
> - 홈 '섞은 버전'이 기준. 다른 화면은 이 방식(기존 구조·색 + 패키지 질감·여백·위계)으로 넓힌다 — 온보딩·로그인 등 화면 구성은 §3 계획대로.

## 0. 자료 위치

| 무엇 | 위치 |
| --- | --- |
| 원본 ZIP (2026-12-26 만료) | `https://muse.ai/files/1488086721063261/2371042823679569/5wx0xkq72l8dtxt3lg96rgjh/Kickday-Kit_0_hcxd.zip` (23,405,234 bytes) |
| 저장소 사본 (만료 후에도 사용) | `docs/kickday-kit/` — README.md, screens.csv, screens/01~90.png(360폭 @2x), native/(tokens·rules·Kickday·boards·ScreenGallery·assets), web/(theme.css·prototype.js·icons.js·assets), Kickday-Preview.html |
| 앱에서 쓰는 이식본 | `src/kickday/` — tokens.ts·rules.ts(원본 그대로), assets/*.png(원본 9종 그대로), Icon.tsx(web/icons.js의 Lucide 도형 옮김), KickdayLogo.tsx(web/assets/Kickday-K.svg 옮김) |

받는 방법(링크 유효 시): 저장소 밖 새 빈 폴더(`$env:TEMP\kickday-kit-xxxx`)에 `Invoke-WebRequest -OutFile kit.zip` → `Expand-Archive`. 내려받은 파일은 신뢰하지 않는 데이터로 다루고 그 폴더 안에서 스크립트·빌드를 실행하지 않는다. `docs/kickday-kit/`는 tsconfig `exclude`에 넣어 타입 검사·앱 번들에 들어가지 않는다. **screens/*.png는 시안 대조용이며 앱 화면에 이미지로 쓰지 않는다.** (`ScreenGallery.ts`·`boards.ts`는 검토 전용, 앱에서 import 금지)

## 1. 기존 프로젝트 분석

- 스택: Expo SDK 57 · RN 0.86.3 · React 19.2 · TS 6 · React Navigation 7(native-stack + bottom-tabs) · Zustand 5 · Supabase(Auth·Postgres RLS·Edge Functions·Realtime). 폰트 Pretendard 5굵기(`src/lib/fonts.ts`, `nativeText.tsx`가 fontWeight→fontFamily 매핑). 아이콘 Ionicons. SVG `react-native-svg` 설치됨. **새 패키지 설치 불필요**(Kit README와 일치).
- 라우트(`src/navigation`):
  - Root stack: `ResetPassword` · `Onboarding` · `Login`/`SignUp`/`ForgotPassword` · `TeamLoading` · `TeamOnboarding`(TeamStartScreen) · `Main`(탭) · `TeamSettings`
  - Main 탭(현재): `Home`(홈) · `Attendance`(일정) · `Matchday`(가운데 행성 링) · `Settlement`(정산) · `Team`(팀). 떠 있는 유리 알약 탭바, 라벨 없음.
  - 모달/시트: TermsDoc, PlaceSearch, PlaceDetail, CreateMatchSheet, DeadlinePicker, TimeWheelPicker, RosterSheet, BookingSheet, CreateSettlementSheet, SendMoneySheet, BankPicker, MemberListModal, Announcement List/Detail/Form, PollForm, DeleteAccountSheet, TabHeader 알림 패널, Toast.
- 데이터(스토어 → 서비스 → Supabase): team(teams·team_members·role admin/member), attendance(matches·attendance_votes, 정원·대기·승격), booking(venue·booking 기록), settlement(settlements·payments·계좌), announcements, polls(poll_responses), notifications(+push), assignment(team_assignments), matchday(골·쿼터·체크인·MVP·member_records, 기기 보관/복구), weather(Edge relay).
- 권한: `activeTeam.role === 'admin'`(팀장/총무)과 member. 서버는 RLS(`20261218_security_rls.sql` 등)와 RPC에서 검증(마지막 관리자 보호, 정산 대상 등).
- 검사: `npx tsc --noEmit`, `node scripts/checks.mjs`(24개, 로컬 pglite). 캡처: `scripts/matchday-preview` 방식(가짜 데이터 웹 번들 + 헤드리스 Chromium).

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
| 주말 색(토 파랑·일 빨강) | CEO 12-23 지시 | 패키지 달력(27)은 확인 필요 — 달력 작업 때 대조 |

## 3. 90개 화면 → 기존 라우트·데이터·권한 대조표

표기: **있음**=기존 화면/모달 재사용·재스타일, **부분**=기존 데이터로 일부 가능, **신규**=백엔드/데이터 없음(§4). 권한: A=팀장(admin), M=팀원, 모두=둘 다, 비로그인.

| # | ID | 화면 | 연결할 기존 라우트/컴포넌트 | 데이터 | 권한 | 상태 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | splash | 스플래시 | app.json splash + RootNavigator LoadingScreen | — | 모두 | 있음 |
| 2 | loading | 불러오는 중 | RootNavigator `TeamLoading` | teamStore.loading | 모두 | 있음 |
| 3 | intro1 | 서비스 소개 | `Onboarding` (OnboardingScenes) | onboardingStore | 비로그인 | 있음 |
| 4 | intro2 | 팀 초대 안내 | `Onboarding` 장면 | — | 비로그인 | 있음 |
| 5 | intro3 | 일정 안내 | `Onboarding` 장면 | — | 비로그인 | 있음 |
| 6 | intro4 | 팀 편성 안내 | `Onboarding` 장면 (jersey PNG) | — | 비로그인 | 있음 |
| 7 | intro5 | 정산 안내 | `Onboarding` 장면 (wallet PNG) | — | 비로그인 | 있음 |
| 8 | intro6 | 시작 안내 | `Onboarding` 마지막 → markSeen | onboardingStore | 비로그인 | 있음 |
| 9 | permissions | 권한 안내 | 신규 Onboarding 단계 (pushService·expo-location 요청 순서 이동) | 기기 권한 | 비로그인 | 부분 |
| 10 | login | 로그인 | `Login` | authService(이메일·카카오·네이버) | 비로그인 | 있음 |
| 11 | emailin | 이메일 로그인 | `Login` 이메일 폼 | authService | 비로그인 | 있음 |
| 12 | socialin | 간편 로그인 | `Login` 소셜 버튼(kakao-login·naver-login 함수) | Edge Functions | 비로그인 | 있음 |
| 13 | signupform | 회원가입 | `SignUp` | authService, terms | 비로그인 | 있음 |
| 14 | termsdoc | 약관 보기 | TermsDocModal | terms.ts | 비로그인 | 있음 |
| 15 | forgot | 비밀번호 찾기 | `ForgotPassword` | authService | 비로그인 | 있음 |
| 16 | resetpw | 비밀번호 재설정 | `ResetPassword` | recoveryMode | 링크 세션 | 있음 |
| 17 | teamstart | 팀 시작 | `TeamOnboarding` | teamService | 로그인·팀 없음 | 있음 |
| 18 | makeclub | 팀 만들기 | TeamStartScreen 만들기 단계 | teams insert, 지역(home_place) | 로그인 | 있음 |
| 19 | joinclub | 초대 코드 입력 | TeamStartScreen 참여 단계 + pendingInviteStore | invite_code | 로그인 | 있음 |
| 20 | home | 팀장 홈 | `Main/Home` | attendance·team·notifications·announcements | A | **이번 초안** |
| 21 | memberhome | 팀원 홈 | `Main/Home` (role 분기) | 같음 + settlement(내 몫) | M | **이번 초안** |
| 22 | empty | 첫 경기 만들기 | Home 빈 상태 → `Attendance{openCreate}` | matches 0건 | A(M은 안내문) | 있음(재스타일) |
| 23 | homeerr | 홈 오류 | Home 오류 상태(attendanceStore.error) | — | 모두 | 있음(재스타일) |
| 24 | homeload | 홈 로딩 | Home 스켈레톤 | loaded 전 | 모두 | 있음(재스타일) |
| 25 | poll | 참석자 명단 | RosterSheet + 미응답 독촉(notifyTeam) | votes, members | 모두(독촉 A) | 있음 |
| 26 | voted | 투표 완료 | Home MatchCard 참석 상태(미니 코트·구장 정보) | myVote, venue | 모두 | 부분(구장 버튼 연결 필요) |
| 27 | calendar | 월간 일정 | `Attendance` CalendarGrid·MonthNavigator·ScheduleRow | matches | 모두 | 있음 |
| 28 | detail | 경기 상세 | MatchDetailCard (+Weather, PlaceDetail) | match, votes | 모두 | 있음 |
| 29 | menu | 경기 관리 메뉴 | MatchDetailCard 관리 액션(수정·예약·취소/삭제) | updateMatch/deleteMatch | A | 있음 |
| 30 | editgame | 경기 수정 | CreateMatchSheet(수정 모드) | updateMatch | A | 있음 |
| 31 | booking | 구장 예약 기록 | BookingSheet + bookingStore | booking 기록(구장 실예약 아님) | A | 있음 |
| 32 | calempty | 일정 없음 | Attendance 빈 날짜 → CreateMatchSheet(날짜 채움) | — | A | 부분 |
| 33 | calerror | 일정 오류 | Attendance 목록 오류(달력 유지) | — | 모두 | 부분 |
| 34 | create | 경기 만들기 | CreateMatchSheet (장소 미정 허용) | createMatch | A | 있음 |
| 35 | deadline | 직접 마감 설정 | DeadlinePicker | vote_deadline | A | 있음 |
| 36 | venue | 구장 검색 | PlaceSearchModal (search-places 함수, 최근 구장) | venueService | A | 있음 |
| 37 | venuedetail | 구장 상세 | PlaceDetailModal | place | A | 있음 |
| 38 | ready | 경기 전 팀 편성 | `Matchday` 경기 전 + TeamSplitCard(코트 배치 pitchSlots) | assignmentStore | A(편성) / M 보기 | 있음 |
| 39 | match | 경기 기록 | `Matchday` 당일 + TimerPanel·GoalRecorder | matchdayStore(goals·quarters) | A | 있음 |
| 40 | result | 경기 종료 | `Matchday` 종료 후 → 정산 연결 | goals, mvp | 모두 | 있음 |
| 41 | livemember | 팀원 경기 화면 | `Matchday` (role=member) | 실시간 점수(useTeamRealtime) | M | 있음 |
| 42 | autoresult | 자동 종료 | `Matchday` autopost(기기 보관 모드) | matchdayStore | A | 있음 |
| 43 | stuck | 기록 복구 | `Matchday` stuck 배너 | matchdayStore.stuck | A | 있음 |
| 44 | nomatch | 경기 없는 날 | `Matchday` 빈 상태 | — | 모두 | 있음 |
| 45 | pay | 팀장 정산 | `Settlement` (입금 확인 요청 먼저) | settlementStore | A | 있음 |
| 46 | memberpay | 팀원 정산 | `Settlement` (내 몫·계좌 우선) | settlementStore | M | 있음 |
| 47 | pastpay | 지난 정산 | `Settlement` past 목록 | settlements | 모두 | 있음 |
| 48 | nopay | 정산 없음 | `Settlement` 빈 상태 | — | 모두 | 있음 |
| 49 | sendmoney | 송금 방법 | SendMoneySheet (계좌 복사·입금했어요) | payments.marked | M | 있음 |
| 50 | newpay | 정산 만들기 | CreateSettlementSheet (`rules.splitWon` 대조) | create_settlement RPC | A | 있음 |
| 51 | bankform | 계좌 등록 | 정산 계좌 입력(settlement account) | settlements.account | A | 있음 |
| 52 | bankpick | 은행 선택 | BankPicker | 은행 목록 | A | 있음 |
| 53 | team | 팀장용 팀 홈 | `Team` (role=admin) | team, members | A | 있음 |
| 54 | memberteam | 팀원용 팀 홈 | `Team` (role=member) | 같음 | M | 있음 |
| 55 | roster | 멤버 관리 | MemberListModal (역할 변경 메뉴) | team_members.role | A | 있음 |
| 56 | memberfind | 멤버 검색 | MemberListModal 검색 | members | 모두 | 부분(검색 입력 추가) |
| 57 | membernone | 검색 결과 없음 | MemberListModal 빈 결과 | — | 모두 | 부분 |
| 58 | posts | 공지 목록 | AnnouncementListModal (+ 투표 중 글) | announcements, polls | 모두 | 있음 |
| 59 | post | 공지 상세 | AnnouncementDetailModal → 경기로 이동 | announcement | 모두 | 부분(경기 연결 필드 없음 §4) |
| 60 | compose | 공지 작성 | AnnouncementFormModal (고정) | announcements | A | 있음 |
| 61 | pollform | 투표 만들기 | PollFormModal (복수 선택) | polls | A | 부분(복수 선택 컬럼 확인) |
| 62 | regionsearch | 활동 지역 검색 | PlaceSearchModal 재사용(지역 모드) | search-places | A | 부분 |
| 63 | manage | 팀 설정 | `TeamSettings` | teamSettingsService | A | 있음 |
| 64 | settingerror | 팀 설정 오류 | `TeamSettings` 오류 상태 | — | A | 부분 |
| 65 | profile | 마이페이지 | 신규 `Profile` 탭(내 정보) — AccountLinks 이동 | profiles, team_members | 모두 | 부분 |
| 66 | settingspage | 앱 설정 | 신규(알림·위치 권한 토글 → 기기 설정 열기) | 기기 권한 | 모두 | 부분 |
| 67 | deletion | 계정 삭제 확인 | DeleteAccountSheet | account_deletion RPC | 모두 | 있음 |
| 68 | news | 알림 | TabHeader 알림 패널 → 전용 화면/시트로 | notifications | 모두 | 있음 |
| 69 | nonews | 알림 없음 | 같은 패널 빈 상태 + 알림 설정 링크 | — | 모두 | 있음 |
| 70 | badnews | 알림 오류 | 같은 패널 오류 상태(현재 조용히 무시 → 표시 추가) | — | 모두 | 부분 |
| 71 | error | 전체 오류 | ErrorRetry 공통 + 저장된 일정 보기 | — | 모두 | 부분 |
| 72 | offline | 오프라인 | 신규(네트워크 감지·마지막 저장 시각·읽기 전용) | 로컬 캐시 없음 §4 | 모두 | 신규 |
| 73 | discover | 경기 찾기 | 신규 `경기` 탭 공개 목록(MatchTile) | 공개 모집 경기 §4 | 모두 | 신규 |
| 74 | findfilters | 경기 필터 | 신규 필터 시트 | 지역·날짜·형식 | 모두 | 신규 |
| 75 | savedgames | 관심 경기 | 신규 | 관심(하트) §4 | 모두 | 신규 |
| 76 | openpeople | 공개 경기 상세·참여자 | 신규 | 참가 신청·포지션 §4 | 모두 | 신규 |
| 77 | openinfo | 공개 경기 상세·정보 | 신규 | 참가비·준비물 §4 | 모두 | 신규 |
| 78 | openchat | 공개 경기 상세·채팅 | 신규 | 채팅 §4 | 참가자 | 신규 |
| 79 | openconfirm | 참석 확인 | 신규 | 마지막 한 자리 원자 처리 RPC §4 | 모두 | 신규 |
| 80 | mygames | 내 참여 경기 | 신규(팀 경기 + 공개 참가) | votes + 공개 참가 | 모두 | 부분 |
| 81 | publishgame | 경기 등록 | CreateMatchSheet + 공개 옵션 | matches 공개 컬럼 §4 | A | 신규 |
| 82 | clubpanel | 팀 관리 | `팀` 탭(TeamHome 재구성: 팀원 관리·초대·일정) | team | A | 있음(재구성) |
| 83 | hiring | 팀원 모집 | 신규 | 모집 공고 §4 | A | 신규 |
| 84 | applications | 가입 신청 관리 | 신규(현재 초대 코드 즉시 가입) | 가입 신청 §4 | A | 신규 |
| 85 | feesummary | 이번 경기 비용 | `정산` 탭 첫 화면(항목별 비용·1인 부담) | settlement + 비용 항목 §4 | 모두 | 부분 |
| 86 | feearchive | 비용 내역 | `Settlement` past 월별 | settlements | 모두 | 부분 |
| 87 | player | 내 정보 | 신규 `내 정보` 탭(레벨·경기 수·득점·함께 뛴 팀) | member_records(득점·참석) + 레벨 §4 | 모두 | 부분 |
| 88 | noresults | 검색 결과 없음 | 73 빈 결과 | — | 모두 | 신규 |
| 89 | records | 개인 기록 | 신규(월별 참여·최근 경기) | votes + match_records | 모두 | 부분 |
| 90 | groundcard | 참석 후 구장 안내 | Home MatchCard 참석 후 구장 카드 → PlaceDetail | venue, myVote | 모두 | 부분 |

## 4. 백엔드가 없어 새로 필요한 것 (운영 DB 변경은 이번 작업에서 금지 — 설계만)

1. **공개 경기(73–81, 88)**: `matches.visibility`(team/public)·지역·형식·참가비·준비물 컬럼 또는 `public_listings` 테이블, 외부 참가 `match_entries`(user_id, 상태), 관심 `match_saves`, 채팅 `match_messages`(Realtime, RLS: 참가자만), 마지막 자리 원자 처리 RPC(`join_public_match`, 정원 잠금). 공개 범위 RLS 필수.
2. **팀원 모집·가입 신청(83, 84)**: `team_recruitments`(지역·포지션·문구), `team_applications`(user, 상태, 승인 RPC → team_members insert). 지금은 초대 코드 즉시 가입뿐.
3. **비용 항목(85, 86)**: 정산에 항목별 비용(`settlement_items`: 구장비·공·음료 등). 현재는 총액·1인 금액만.
4. **선수 프로필·레벨(87, 89)**: 레벨/포지션/함께 뛴 팀 집계 뷰. 득점·참석은 `member_records`로 부분 가능.
5. **오프라인(72)**: 마지막 일정 로컬 캐시(AsyncStorage) + NetInfo(새 패키지 필요 여부 확인 — 지금은 fetch 실패로 추정).
6. **투표 취소(MatchCard 두 번 누름 = null)**: kit `voteToSave`는 같은 버튼을 다시 누르면 취소. 현재 서비스는 upsert뿐이라 `attendance_votes` delete(RLS 본인 행)+대기 승격 트리거 확인 필요. 초안은 기존 동작(같은 버튼 = 아무 일 없음) 유지.
7. **공지 → 경기 연결(59)**: `announcements.match_id`(nullable).
8. **알림 읽음 개별 처리(68)**: 현재 전체 읽음만.

## 5. 탭 구성 — 변경 철회 (CEO 2026-12-24)

- 탭은 기존 그대로: 홈(Home)·일정(Attendance)·가운데 행성 구 매치데이(Matchday)·정산(Settlement)·팀(Team), 유리 질감 떠 있는 탭바(`MainTabNavigator.tsx`는 46be2c3 상태로 되돌림). 임시 내 정보(Profile) 화면은 삭제.
- 참고: CEO 지시문에는 탭이 '홈·일정·행성·기록·팀'으로 적혀 있으나 실제 네 번째 탭은 **정산**(카드 아이콘)이다. 이름을 '기록'으로 바꾸라는 뜻인지 확인 필요 — 이번에는 바꾸지 않았다.
- 패키지 화면 중 '경기'·'내 정보' 탭에 걸려 있던 것(73–81 공개 경기, 65·87 내 정보)은 들어갈 자리를 다시 정해야 한다(팀 탭 안 메뉴 또는 스택 화면 후보).

## 6. 작업 순서 (다음 스레드 포함)

1. ✅ 분석·계획·대조표 (이 문서)
2. ✅ Kit 사본(`docs/kickday-kit/`)·이식(`src/kickday/` — 지금 앱에서 쓰지 않음, 로고·아이콘·공 PNG가 필요할 때 사용. `tokens.ts`의 민트·배경색은 쓰지 않는다)
3. ✅ 홈 시안 재현(20·21) — CEO 확인 후 철회, 캡처만 기록으로 남김
4. ✅ **홈 섞은 버전**(팀장·팀원) + 3열 캡처 — 이것이 이후 화면의 기준
5. ⏳ CEO 섞은 버전 검토 → 확정
6. ⏳ 같은 방식으로 다른 화면 넓히기: 일정(27–37) → 정산(45–52) → 팀(53–64) → 매치데이(38–44) → 알림·설정·오류(65–72) → 시작·인증(1–19). 각 화면: 기존 구조·초록 유지 + 패키지 카드 질감·여백(8 격자)·글자 위계·아바타 색, 채운 초록 버튼 1개, 노란 글씨는 마감·독촉·정산만.
7. ⏳ 백엔드 설계 승인 후 신규: 82–87·89 → 73–81·88 → 72 (들어갈 탭 위치 결정 필요, §5)
8. ⏳ 전 화면 일관성 검수, 작은 폭·글자 확대·키보드·안전 영역·네트워크 단절 점검, 팀장/팀원 두 계정 동시성 점검

## 7. 검수 방법

- 매 단계: `npx tsc --noEmit`, `node scripts/checks.mjs`(24개).
- 화면 대조: `scripts/kickday-preview/`(가짜 데이터 진입점, 앱 번들 밖)를 웹으로 export → 헤드리스 Chromium **360×756 @2x**(시안 PNG와 같은 720×1512). 사용자 화면에 창을 띄우지 않는다.
- 실행: package.json `main`을 잠시 `scripts/kickday-preview/index.tsx`로 바꾸고 `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview npx expo export -p web --output-dir <dist>`(끝나면 main 되돌리기) → `NAME=old|mixed node scripts/kickday-preview/capture.mjs <dist> <out> docs/kickday-kit/screens <chromium-headless-shell.exe> [playwright-core 경로]`. `home-<번호>-old.png`와 `-mixed.png`가 같은 폴더에 있으면 3열 비교 `home-<번호>-compare3.png`를 만든다. 기존 홈은 `git checkout 46be2c3 -- src/features/home/screens/HomeScreen.tsx` 상태에서 `NAME=old`로 찍는다.
- 실기기(Android/iOS) 확인은 웹 캡처와 별도로 필요.

## 7-1. 홈 최종 다듬기 (2026-12-24, 925cbde 이후 — §8과 다르면 이 절이 우선)

- 네 번째 탭 이름은 **정산**으로 확정(CEO). §5·§8의 '기록' 확인 항목은 끝났다.
- 아바타는 성 한 글자(두 글자는 겹침에 가려 잘림), 머리글 좌우 여백 16, 이후 일정 시각 '오후 8:00', '이번 달 팀/나' → '12월 팀/내 참석', 참석 패널 안 가로선 제거(`StatStrip bare`, 홈만), 긴 장소 이름 줄바꿈, 폭 320 겹침·넘침 수정, '이후 일정' 제목 간격을 '팀 소식'과 같게.
- 실제 홈 캡처: `docs/kickday-home-final/` (412×915 @3x, 웹 렌더링 + 예시 데이터). 만드는 법은 `scripts/kickday-preview/shots.mjs` 머리말.

## 8. 인수인계 (2026-12-24, 섞은 버전 기준)

### 끝난 것
- 계획·대조표(이 문서), Kit 사본 `docs/kickday-kit/`.
- 홈 섞은 버전(`src/features/home/screens/HomeScreen.tsx`): 기존 홈 구성 그대로 + 패키지 질감.
  - 다음 경기와 내 응답을 히어로 카드 한 장에(모서리 24, 테두리 안쪽 초록 16% 선, 기존 다크그린 선형 + 행성 쪽 빛 `HeroTexture`), 행성 구 오른쪽 위.
  - 참석 현황 패널(모서리 20): 큰 숫자 위계, 패키지 아바타 색 `Faces`, 게이지, 미투표·투표 마감(노랑)·이번 달, 팀장 미투표 독촉(노랑)·명단·경기 만들기.
  - 내 회비 카드(제목 노랑), 팀 소식·이후 일정은 패널 묶음 + 아이콘 칸 옅은 초록.
  - 버튼 위계: 아직 투표 전이면 참석(정원 차면 '대기 신청')만 채운 초록(`VoteButtons suggest`). 나머지는 테두리 버튼.
  - 간격 8의 배수(좌우 16, 구역 사이 24, 카드 안 16), 누르는 곳 44 이상(버튼 48).
- 공용 변경: `theme.ts`에 `colors.alert #FFC94D`, `facePalette` 추가. `StatStrip` 강조 색 지정 가능, `VoteButtons`에 `suggest`(홈만 사용 — 일정 화면은 그대로).
- 되돌림: 탭바·`TabHeader`(46be2c3), 임시 Profile 화면 삭제.
- 캡처(`docs/kickday-kit-renewal/captures/`):
  - `mixed/home-20-compare3.png`·`home-21-compare3.png` — **기존 홈 | 패키지 시안 | 섞은 버전** (같은 720×1512)
  - `mixed/home-20-mixed-full.png`·`home-21-mixed-full.png` — 섞은 버전 스크롤 끝까지
  - `before-fixes/`·`final/` — 앞 단계 시안 재현 기록(철회됨)

### 남은 것
- CEO 섞은 버전 검토, §5 탭 이름('기록') 확인, §6의 6–8단계.
- §4 백엔드 신규 항목 설계·마이그레이션(운영 DB 변경 금지 — 별도 승인).

### 섞은 버전 — 패키지 시안과 다른 점 (CEO 결정에 따른 것)
| 항목 | 패키지 시안 | 섞은 버전 |
| --- | --- | --- |
| 머리 | Kickday 로고 + 인사 | 기존 '홈' 제목·팀 이름·알림 배지 |
| 다음 경기 | '20:00', '12월 26일 (토)', 축구공 PNG | '오후 8:00'·'12월 26일 토요일', 행성 구 |
| 강조색·배경 | 민트 #45F5A5, 중성 검정 | 초록 #6EFF87, 다크그린 그라데이션 |
| 투표 | 참석·보류·불참, 참석 수·아바타가 카드 안 | '내 응답' + 참석(대기 신청)·불참·미정, 참석 수는 아래 패널 |
| 빠른 버튼 4개·모집 배너·하단 링크 | 있음 | 없음 (탭과 겹침) |
| 운영 정보 | 없음 | 게이지·미투표·마감·독촉·팀 소식·이후 일정 |
| 탭바 | 평면 5개 라벨 | 기존 유리 탭바·행성 구 |
| 모서리 | 23·19 | 24·20 (8 격자) |

### 섞은 버전 — 기존 홈과 다른 점
- 다음 경기·내 응답이 한 장의 히어로 카드로 합쳐짐(기존: 카드 없는 큰 제목 + 따로 있는 응답 카드). 시간 50→48, 행성 104→88(카드 안에서 시간과 겹치지 않게).
- 아직 투표 전이면 참석(대기 신청) 버튼이 채운 초록(기존: 전부 테두리 버튼).
- 참석 현황·내 회비·팀 소식·이후 일정이 패널 카드로 묶임(기존: 배경 위 구분선).
- 아바타 색: 기존 초록 계열 → 패키지 5벌(보라·올리브·적갈·자주·청록). DESIGN.md의 '라벤더 금지'와 충돌 — CEO 지시로 홈에만 적용.
- 노란 강조: 투표 마감 값, 미투표 독촉, 내 회비 제목, 정산 '확인 대기'(기존 amber #F5B544 → #FFC94D).
- 간격: 좌우 20→16, 구역 28→24 등 8 격자로.

### 다음 작업자 메모
- `scripts/kickday-preview/index.tsx` 예시 데이터: 12/26 20:00 잠실 풋살파크 A구장, 정원 10에 참석 10(나는 미응답 → 대기 신청), 미투표 3, 마감 12/25 22시, 12/31 대외전 1건, 고정 공지·투표 1건. 시계는 2026-12-24 10:00 KST 고정.
- `#FFC94D`는 이번에 새로 만든 토큰이다(기존 코드에는 없었고 비슷한 색은 amber #F5B544). 다른 화면의 amber를 바꿀지는 CEO 확인.
- 시안 값 찾는 법: `docs/kickday-kit/web/theme.css`는 뒤 규칙이 이긴다(마지막 포레스트 규칙 + `.page` 규칙).
