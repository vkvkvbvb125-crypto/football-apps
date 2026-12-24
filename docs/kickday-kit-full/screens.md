# 90개 화면: 구현 파일, 동작, 캡처

빠진 화면은 없다. 동작 80개, 서버 대기 10개.

- **동작**: 지금 앱에서 실제 자료로 쓴다. '동작'은 코드 검사와 예시 자료로 확인했다는 뜻이고, 실기기 확인은 따로 필요하다.
- **서버 대기 · 숨김**: 화면과 동작은 만들었지만 서버가 없어 들어가는 길을 숨겼다. 캡처는 예시 자료로 서버가 생긴 뒤의 모습을 찍은 것이다. 서버 안은 [08](../server-approval/08-public-matches.md)(73~79, 81, 88)과 [05](../server-approval/05-recruitment.md)(84).

경기 기록과 결과(39~43), 구장 예약(31), 팀 종목 같은 일부 기능은 저장소에 이미 있는 마이그레이션이 운영에 올라가야 저장된다. 목록은 [통합 보고서 3절](../closed-test/integration-report.md).

파일은 `src/` 아래 경로다. 한 화면이 여러 상태를 그리면 같은 파일이 여러 번 나온다.

| # | 화면 | 구현 파일 | 동작 | 캡처 |
| --- | --- | --- | --- | --- |
| 1 | 스플래시 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [01-splash](bundle-7/01-splash.png) |
| 2 | 불러오는 중 | `components/LoadingScreen.tsx` | 동작 | [02-loading](bundle-7/02-loading.png) |
| 3 | 서비스 소개 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [03-intro1](bundle-7/03-intro1.png) |
| 4 | 팀 초대 안내 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [04-intro2](bundle-7/04-intro2.png) |
| 5 | 일정 안내 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [05-intro3](bundle-7/05-intro3.png) |
| 6 | 팀 편성 안내 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [06-intro4](bundle-7/06-intro4.png) |
| 7 | 정산 안내 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [07-intro5](bundle-7/07-intro5.png) |
| 8 | 시작 안내 | `features/onboarding/screens/OnboardingScreen.tsx` | 동작 | [08-intro6](bundle-7/08-intro6.png) |
| 9 | 권한 안내 | `features/onboarding/screens/PermissionsScreen.tsx` | 동작 | [09-permissions](bundle-7/09-permissions.png) |
| 10 | 로그인 | `features/auth/screens/LoginScreen.tsx` | 동작 | [10-login](bundle-7/10-login.png) |
| 11 | 이메일 로그인 | `features/auth/screens/EmailLoginScreen.tsx` | 동작 | [11-email](bundle-7/11-email.png) |
| 12 | 간편 로그인 | `features/auth/screens/SocialLoginScreen.tsx` | 동작 · 서버 설정이 있는 로그인만 보인다 | [12-social](bundle-7/12-social.png) |
| 13 | 회원가입 | `features/auth/screens/SignUpScreen.tsx` | 동작 | [13-signup](bundle-7/13-signup.png) |
| 14 | 약관 보기 | `features/auth/components/TermsDocModal.tsx` | 동작 | [14-terms](bundle-7/14-terms.png) |
| 15 | 비밀번호 찾기 | `features/auth/screens/ForgotPasswordScreen.tsx` | 동작 | [15-forgot](bundle-7/15-forgot.png) |
| 16 | 비밀번호 재설정 | `features/auth/screens/ResetPasswordScreen.tsx` | 동작 | [16-reset](bundle-7/16-reset.png) |
| 17 | 팀 시작 | `features/team/screens/TeamStartScreen.tsx` | 동작 | [17-teamstart](bundle-7/17-teamstart.png) |
| 18 | 팀 만들기 | `features/team/screens/TeamStartScreen.tsx` | 동작 | [18-make](bundle-7/18-make.png) |
| 19 | 초대 코드 입력 | `features/team/screens/TeamStartScreen.tsx` | 동작 | [19-join](bundle-7/19-join.png) |
| 20 | 팀장 홈 | `features/home/screens/HomeScreen.tsx` | 동작 | [20-home](bundle-1/20-home.png) |
| 21 | 팀원 홈 | `features/home/screens/HomeScreen.tsx` | 동작 | [21-memberhome](bundle-1/21-memberhome.png) |
| 22 | 첫 경기 만들기 | `features/home/screens/HomeScreen.tsx` | 동작 | [22-empty](bundle-1/22-empty.png) |
| 23 | 홈 오류 | `features/home/screens/HomeScreen.tsx` | 동작 | [23-homeerr](bundle-1/23-homeerr.png) |
| 24 | 홈 로딩 | `features/home/screens/HomeScreen.tsx` | 동작 | [24-homeload](bundle-1/24-homeload.png) |
| 25 | 참석자 명단 | `features/attendance/screens/RosterScreen.tsx` | 동작 | [25-poll](bundle-1/25-poll.png) |
| 26 | 투표 완료 | `features/home/screens/HomeScreen.tsx` | 동작 | [26-voted](bundle-1/26-voted.png) |
| 27 | 월간 일정 | `features/attendance/screens/AttendanceScreen.tsx` | 동작 | [27-calendar](bundle-2/27-calendar.png) |
| 28 | 경기 상세 | `features/attendance/screens/MatchDetailScreen.tsx` | 동작 | [28-detail](bundle-2/28-detail.png) |
| 29 | 경기 관리 메뉴 | `features/attendance/screens/MatchDetailScreen.tsx` | 동작 | [29-menu](bundle-2/29-menu.png) |
| 30 | 경기 수정 | `features/attendance/screens/MatchFormScreen.tsx` | 동작 | [30-editgame](bundle-2/30-editgame.png) |
| 31 | 구장 예약 기록 | `features/booking/BookingScreen.tsx` | 동작 | [31-booking](bundle-2/31-booking.png) |
| 32 | 일정 없음 | `features/attendance/screens/AttendanceScreen.tsx` | 동작 | [32-calempty](bundle-2/32-calempty.png) |
| 33 | 일정 오류 | `features/attendance/screens/AttendanceScreen.tsx` | 동작 | [33-calerror](bundle-2/33-calerror.png) |
| 34 | 경기 만들기 | `features/attendance/screens/MatchFormScreen.tsx` | 동작 | [34-create](bundle-2/34-create.png) |
| 35 | 직접 마감 설정 | `features/attendance/components/DateTimeSheet.tsx` | 동작 | [35-deadline](bundle-2/35-deadline.png) |
| 36 | 구장 검색 | `features/attendance/components/PlaceSearchModal.tsx`, 지도 `VenueMap.tsx` | 동작 · 진짜 카카오 지도는 키가 없어 미검증 | [36-venue](bundle-2/36-venue.png) |
| 37 | 구장 상세 | `features/attendance/components/VenueDetailSheet.tsx` | 동작 | [37-venuedetail](bundle-2/37-venuedetail.png) |
| 38 | 경기 전 팀 편성 | `features/matchday/components/AdminDay.tsx` | 동작 · 타이머·소리 미검증 | [38-lineup](bundle-6/38-lineup.png) |
| 39 | 경기 기록 | `features/matchday/components/RecordPanel.tsx` | 동작 · 타이머·소리 미검증 | [39-record](bundle-6/39-record.png) |
| 40 | 경기 종료 | `features/matchday/components/ResultPanel.tsx` | 동작 | [40-result](bundle-6/40-result.png) |
| 41 | 팀원 경기 화면 | `features/matchday/screens/MatchdayScreen.tsx` | 동작 | [41-member](bundle-6/41-member.png) |
| 42 | 자동 종료 | `features/matchday/components/ResultPanel.tsx` | 동작 | [42-auto](bundle-6/42-auto.png) |
| 43 | 기록 복구 | `features/matchday/screens/MatchdayScreen.tsx` | 동작 · 타이머·소리 미검증 | [43-resume](bundle-6/43-resume.png) |
| 44 | 경기 없는 날 | `features/matchday/screens/MatchdayScreen.tsx` | 동작 | [44-none](bundle-6/44-none.png) |
| 45 | 팀장 정산 | `features/settlement/screens/SettlementScreen.tsx` | 동작 | [45-pay](bundle-3/45-pay.png) |
| 46 | 팀원 정산 | `features/settlement/screens/SettlementScreen.tsx` | 동작 | [46-memberpay](bundle-3/46-memberpay.png) |
| 47 | 지난 정산 | `features/settlement/screens/PastSettlementsScreen.tsx` | 동작 | [47-pastpay](bundle-3/47-pastpay.png) |
| 48 | 정산 없음 | `features/settlement/screens/SettlementScreen.tsx` | 동작 | [48-nopay](bundle-3/48-nopay.png) |
| 49 | 송금 방법 | `features/settlement/components/SendMoneySheet.tsx` | 동작 | [49-sendmoney](bundle-3/49-sendmoney.png) |
| 50 | 정산 만들기 | `features/settlement/screens/SettlementFormScreen.tsx` | 동작 | [50-newpay](bundle-3/50-newpay.png) |
| 51 | 계좌 등록 | `features/settlement/screens/SettlementAccountScreen.tsx` | 동작 | [51-bankform](bundle-3/51-bankform.png) |
| 52 | 은행 선택 | `features/settlement/components/BankSheet.tsx` | 동작 | [52-bankpick](bundle-3/52-bankpick.png) |
| 53 | 팀장용 팀 홈 | `features/team/screens/TeamHomeScreen.tsx` | 동작 | [53-clubhome](bundle-4/53-clubhome.png) |
| 54 | 팀원용 팀 홈 | `features/team/screens/TeamHomeScreen.tsx` | 동작 | [54-memberteam](bundle-4/54-memberteam.png) |
| 55 | 멤버 관리 | `features/team/screens/MembersScreen.tsx` | 동작 · 관리는 `MemberSheet` | [55-roster](bundle-4/55-roster.png) |
| 56 | 멤버 검색 | `features/team/screens/MembersScreen.tsx` | 동작 | [56-findmember](bundle-4/56-findmember.png) |
| 57 | 검색 결과 없음 | `features/team/screens/MembersScreen.tsx` | 동작 | [57-membernone](bundle-4/57-membernone.png) |
| 58 | 공지 목록 | `features/announcements/screens/AnnouncementsScreen.tsx` | 동작 · 투표는 `PollSheet` | [58-posts](bundle-4/58-posts.png) |
| 59 | 공지 상세 | `features/announcements/screens/AnnouncementScreen.tsx` | 동작 | [59-post](bundle-4/59-post.png) |
| 60 | 공지 작성 | `features/announcements/components/AnnouncementFormSheet.tsx` | 동작 | [60-compose](bundle-4/60-compose.png) |
| 61 | 투표 만들기 | `features/polls/components/PollFormSheet.tsx` | 동작 | [61-pollform](bundle-4/61-pollform.png) |
| 62 | 활동 지역 검색 | `features/team/screens/RegionScreen.tsx` | 동작 | [62-regionsearch](bundle-4/62-regionsearch.png) |
| 63 | 팀 설정 | `features/team/screens/TeamSettingsScreen.tsx` | 동작 | [63-manage](bundle-4/63-manage.png) |
| 64 | 팀 설정 오류 | `features/team/screens/TeamSettingsScreen.tsx` | 동작 | [64-manageerr](bundle-4/64-manageerr.png) |
| 65 | 마이페이지 | `features/profile/MyPageScreen.tsx` | 동작 | [65-mypage](bundle-5/65-mypage.png) |
| 66 | 앱 설정 | `features/account/AppSettingsScreen.tsx` | 동작 | [66-settings](bundle-5/66-settings.png) |
| 67 | 계정 삭제 확인 | `features/account/DeleteAccountSheet.tsx` | 동작 | [67-member](bundle-5/67-member.png) |
| 68 | 알림 | `features/notifications/NotificationsScreen.tsx` | 동작 | [68-notices](bundle-5/68-notices.png) |
| 69 | 알림 없음 | `features/notifications/NoticeSheet.tsx` | 동작 | [69-nonotice](bundle-5/69-nonotice.png) |
| 70 | 알림 오류 | `features/notifications/NoticeSheet.tsx` | 동작 | [70-noticeerr](bundle-5/70-noticeerr.png) |
| 71 | 전체 오류 | `features/offline/ConnectionErrorScreen.tsx` | 동작 | [71-fail](bundle-5/71-fail.png) |
| 72 | 오프라인 | `features/offline/SavedScheduleScreen.tsx` | 동작 | [72-offline](bundle-5/72-offline.png) |
| 73 | 경기 찾기 | `features/discover/screens/DiscoverScreen.tsx` | 서버 대기 · 숨김 | [73-discover](bundle-9/73-discover.png) |
| 74 | 경기 필터 | `features/discover/screens/DiscoverScreen.tsx` | 서버 대기 · 숨김 | [74-findfilters](bundle-9/74-findfilters.png) |
| 75 | 관심 경기 | `features/discover/screens/DiscoverScreen.tsx` | 서버 대기 · 숨김 | [75-savedgames](bundle-9/75-savedgames.png) |
| 76 | 공개 경기 상세·참여자 | `features/discover/screens/OpenMatchScreen.tsx` | 서버 대기 · 숨김 | [76-openpeople](bundle-9/76-openpeople.png) |
| 77 | 공개 경기 상세·정보 | `features/discover/screens/OpenMatchScreen.tsx` | 서버 대기 · 숨김 | [77-openinfo](bundle-9/77-openinfo.png) |
| 78 | 공개 경기 상세·채팅 | `features/discover/screens/OpenMatchScreen.tsx` | 서버 대기 · 숨김 | [78-openchat](bundle-9/78-openchat.png) |
| 79 | 참석 확인 | `features/discover/screens/OpenMatchScreen.tsx` | 서버 대기 · 숨김 | [79-openconfirm](bundle-9/79-openconfirm.png) |
| 80 | 내 참여 경기 | `features/discover/screens/DiscoverScreen.tsx` | 동작 · 우리 팀 경기는 동작. 공개 경기는 서버 대기 | [80r-mygames](bundle-9/80r-mygames.png) |
| 81 | 경기 등록 | `features/discover/screens/PublishMatchScreen.tsx` | 서버 대기 · 숨김 | [81-publishgame](bundle-9/81-publishgame.png) |
| 82 | 팀 관리 | `features/team/screens/ClubScreen.tsx` | 동작 | [82-club](bundle-8/82-club.png) |
| 83 | 팀원 모집 | `features/recruit/HiringScreen.tsx` | 동작 · 다른 앱으로 보내기까지. 앱 안 등록은 서버 대기 | [83-hiring](bundle-8/83-hiring.png) |
| 84 | 가입 신청 관리 | `features/recruit/ApplicationsScreen.tsx` | 서버 대기 · 숨김 | [84-applications](bundle-8/84-applications.png) |
| 85 | 이번 경기 비용 | `features/settlement/screens/CostsScreen.tsx` | 동작 | [85-costs](bundle-8/85-costs.png) |
| 86 | 비용 내역 | `features/settlement/screens/CostsScreen.tsx` | 동작 | [86-history](bundle-8/86-history.png) |
| 87 | 내 정보 | `features/profile/ProfileScreen.tsx` | 동작 | [87-player](bundle-5/87-player.png) |
| 88 | 검색 결과 없음 | `features/discover/screens/DiscoverScreen.tsx` | 서버 대기 · 숨김 | [88-noresults](bundle-9/88-noresults.png) |
| 89 | 개인 기록 | `features/profile/RecordsScreen.tsx` | 동작 | [89-records](bundle-5/89-records.png) |
| 90 | 참석 후 구장 안내 | `features/home/components/VenueInfoSheet.tsx` | 동작 | [90-groundcard](bundle-1/90-groundcard.png) |
