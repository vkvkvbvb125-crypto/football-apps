# 정렬 규칙 3줄 — 결과

브랜치 `feature/screens-20-baseline`. 범위: 홈·매치데이·일정(풋살장 찾기 모달 포함)·팀 화면과 그 화면들이 쓰는 공용 컴포넌트, 이번에 새로 만든 화면.
범위 밖: 정산·온보딩·로그인 화면, 하단 탭바(`MainTabNavigator`, 네비게이션 구조라 손대지 않음), 행성 구·색.

## 요약

| 규칙 | 고친 곳 | 남은 위반 | 남긴 이유 |
|---|---|---|---|
| 1. 간격 8의 배수 | **315곳** (padding/margin/gap, 6 이상 → 가장 가까운 8배수, 동률은 위로) + 토큰 2 (`space` 8dp 격자, `size.tabBarClearance` 140→144) + 계산식 2 (`+14`→`+16`, `+6`→`+8`) + 새 화면 제목·부제 사이 미세 간격 11곳(2·4 → 0 또는 8) | **86곳** (1~5 미세 여백) | 칩·배지·알약 안쪽 여백과 기존 화면의 제목–부제 사이 2~4 간격이다. 8로 올리면 칩 높이·카드 높이가 커지고, 0으로 내리면 글자가 테두리에 붙거나 줄이 겹쳐 보인다. 칩 높이·글줄 간격을 정하는 디자인 결정이 따로 필요해 남겼다(새 화면은 0 또는 8로 정리). 절대 위치값(top/right 등 배지 위치)은 간격이 아니라 범위에서 뺐다. |
| 2. 누르는 칸 44 이상, 같은 종류 같은 높이 | **2곳** (매치데이 보조 큰 버튼 50→52로 주 버튼과 맞춤, 홈 팀 소식 행 64→72로 공지 행과 맞춤) | 44 미만 **0곳** (아래 측정) | 공용 `Pressable` 이 이미 `minHeight/minWidth: 44` 를 강제한다. 렌더된 누르는 칸을 헤드리스 Chromium 으로 재 보니 홈·일정·매치데이(경기 전·당일·종료 후)·팀에서 44 미만이 0개였다(전후 모두). |
| 3. 글자 베이스라인 | **3곳** (매치데이 '체크인 n/n', 'MVP 투표 n표' 행, 홈 '이후 일정 / 전체보기 ›' 행 → `alignItems: 'baseline'`) | 0곳 (확인한 범위) | 큰 숫자+단위(홈 '10 / 10명 참석', 회비 금액)와 탭 머리 compact 제목은 이미 baseline. 오른쪽이 아이콘·아바타 묶음인 행은 글자 아래선이 없어 center 를 유지했다. |

`scripts/check-grid-8.mjs` 가 범위 안에 6 이상이면서 8배수가 아닌 간격이 새로 생기면 `pnpm checks` 를 실패시킨다.

### 화면별 고친 수 (규칙 1)
| 화면 | 고침 | 남음 |
|---|---|---|
| 공용 | 40 | 11 |
| 매치데이 | 28 | 12 |
| 새 화면 | 38 | 1 (기존 `DeleteAccountSheet` 재사용분) |
| 일정 | 118 | 32 |
| 일정·매치데이 | 10 | 2 |
| 팀 | 62 | 17 |
| 풋살장 찾기(일정) | 17 | 4 |
| 홈 | 13 | 7 |

## 전후 캡처 (390×844 @2x, 샘플 데이터 — `scripts/matchday-preview`)
| 화면 | 전 | 후 |
|---|---|---|
| 홈 | `docs/screens-20/align/before/home.png` | `docs/screens-20/align/after/home.png` |
| 일정 | `docs/screens-20/align/before/schedule.png` | `docs/screens-20/align/after/schedule.png` |
| 매치데이(당일) | `docs/screens-20/align/before/matchday.png` | `docs/screens-20/align/after/matchday.png` |
| 팀 | `docs/screens-20/align/before/team.png` | `docs/screens-20/align/after/team.png` |

## 풋살장 찾기 지도 화면 (`feature/venue-map-explore`, 이 브랜치에 없음 — 보고만, 고치지 않음)
`release/closed-test` 에는 `src/features/venues/VenueExploreScreen.tsx` 가 없다. 지시대로 합치지 않았고, 그 브랜치 코드를 읽어 위반만 적는다. 그 브랜치에 같은 코드모드(6 이상 → 8배수)를 돌리면 한 번에 고쳐진다.

| 화면 | 파일:줄 | 규칙 | 현재 값 | 조치 |
|---|---|---|---|---|
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:307 | 1 간격 | header gap 6 · paddingBottom 10 | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:308 | 1 간격 | back marginLeft -10 | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:311 | 1 간격 | paddingBottom 10 | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:313 | 1 간격 | notice marginBottom 10 · paddingLeft 12 · paddingRight 6 | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:315 | 1 간격 / 2 누르는 칸 | noticeAction paddingHorizontal 12 · minHeight 36 (공용 Pressable 이 터치 영역은 44로 올림) | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:320 | 1 간격 | countPill paddingHorizontal 10 · paddingVertical 6 | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:321-322 | 1 간격 | mapNote right 10 · top 14, mapBottom left/right 12 (위치값) | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:323 | 1 간격 | hint paddingHorizontal 14 · minHeight 40 (누르는 칸 아님) | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:331-332 | 1 간격 | paddingTop 4 · gap 10 · gap 12 · padding 12 | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:336 | 1 간격 / 3 베이스라인 | cardTop gap 4, alignItems center (제목 + 저장 아이콘 — 아이콘이라 center 유지가 맞음) | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:338 | 1 간격 / 2 누르는 칸 | save width·height 36, marginTop/Bottom -6 (터치 영역은 Pressable 이 44로) | 보고만 |
| 풋살장 찾기(지도) | VenueExploreScreen.tsx:339-342 | 1 간격 | marginTop 2 · 4, gap 4 | 보고만 |

## 남은 위반 전체 (규칙 1, 1~5 미세 여백)
| 화면 | 파일:줄 | 규칙 | 현재 값 | 조치 |
|---|---|---|---|---|
| 공용 | `src/components/Chip.tsx:58` | 1 간격 | marginTop: 2 | 남김 (미세 여백) |
| 공용 | `src/components/EmptyState.tsx:36` | 1 간격 | paddingTop: 4 | 남김 (미세 여백) |
| 공용 | `src/components/ErrorRetry.tsx:23` | 1 간격 | paddingVertical: 4 | 남김 (미세 여백) |
| 공용 | `src/components/Segmented.tsx:86` | 1 간격 | paddingHorizontal: 4 | 남김 (미세 여백) |
| 공용 | `src/components/StatStrip.tsx:21` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 공용 | `src/components/TabHeader.tsx:111` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 공용 | `src/components/TabHeader.tsx:124` | 1 간격 | paddingHorizontal: 3 | 남김 (미세 여백) |
| 공용 | `src/components/TabHeader.tsx:153` | 1 간격 | marginTop: 2 | 남김 (미세 여백) |
| 공용 | `src/components/TabHeader.tsx:154` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 공용 | `src/components/ToneChip.tsx:28` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 공용 | `src/components/ToneChip.tsx:28` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:455` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:499` | 1 간격 | marginHorizontal: 4 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:501` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:503` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:503` | 1 간격 | marginRight: 2 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:529` | 1 간격 | marginBottom: 4 | 남김 (미세 여백) |
| 홈 | `src/features/home/screens/HomeScreen.tsx:533` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:210` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:429` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:508` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:511` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:515` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:541` | 1 간격 | gap: 5 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:115` | 1 간격 | gap: 5 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:122` | 1 간격 | gap: 5 | 남김 (미세 여백) |
| 매치데이 | `src/features/matchday/components/GoalScore.tsx:58` | 1 간격 | marginLeft: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:690` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:702` | 1 간격 | paddingHorizontal: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:738` | 1 간격 | marginBottom: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:739` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CalendarGrid.tsx:98` | 1 간격 | paddingHorizontal: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CalendarGrid.tsx:100` | 1 간격 | paddingBottom: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:155` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:289` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:381` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:413` | 1 간격 | marginBottom: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:484` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:68` | 1 간격 | gap: 5 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:172` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:194` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:129` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:214` | 1 간격 | gap: 5 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:224` | 1 간격 | paddingVertical: 4 | 남김 (미세 여백) |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceDetailModal.tsx:148` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:419` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:460` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:470` | 1 간격 | marginTop: 3 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:111` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:147` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:184` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:228` | 1 간격 | paddingHorizontal: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:247` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:251` | 1 간격 | paddingVertical: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:275` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/ScheduleRow.tsx:90` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/ScheduleRow.tsx:97` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/ScheduleRow.tsx:121` | 1 간격 | gap: 1 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/ScheduleRow.tsx:129` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/WeatherBadge.tsx:127` | 1 간격 | gap: 1 | 남김 (미세 여백) |
| 일정 | `src/features/attendance/components/WeatherBadge.tsx:140` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 팀 | `src/features/team/components/MemberListModal.tsx:198` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 팀 | `src/features/team/components/MemberListModal.tsx:213` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 팀 | `src/features/polls/components/PollFormModal.tsx:135` | 1 간격 | marginBottom: 4 | 남김 (미세 여백) |
| 팀 | `src/features/polls/components/PollFormModal.tsx:158` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:104` | 1 간격 | marginBottom: 4 | 남김 (미세 여백) |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:124` | 1 간격 | paddingVertical: 4 | 남김 (미세 여백) |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:133` | 1 간격 | marginBottom: 4 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:185` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:215` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:244` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:264` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:351` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:484` | 1 간격 | gap: 5 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:518` | 1 간격 | paddingVertical: 3 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:532` | 1 간격 | paddingVertical: 4 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:533` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:598` | 1 간격 | paddingVertical: 2 | 남김 (미세 여백) |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:601` | 1 간격 | marginTop: 1 | 남김 (미세 여백) |
| 일정 | `src/features/booking/BookingSheet.tsx:103` | 1 간격 | gap: 2 | 남김 (미세 여백) |
| 일정 | `src/features/booking/BookingSheet.tsx:344` | 1 간격 | gap: 3 | 남김 (미세 여백) |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:275` | 1 간격 | marginTop: 4 | 남김 (미세 여백) |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:282` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:284` | 1 간격 | marginLeft: 4 | 남김 (미세 여백) |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:34` | 1 간격 | gap: 4 | 남김 (미세 여백) |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:101` | 1 간격 | gap: 5 | 남김 (미세 여백) |

## 고친 곳 전체 (규칙 1)
| 화면 | 파일:줄 | 규칙 | 현재 값(전) | 조치(후) |
|---|---|---|---|---|
| 공용 | `src/components/EmptyState.tsx:36` | 1 간격 | paddingHorizontal: 20 | 24 |
| 공용 | `src/components/EmptyState.tsx:37` | 1 간격 | paddingVertical: 30 | 32 |
| 공용 | `src/components/EmptyState.tsx:37` | 1 간격 | paddingHorizontal: 22 | 24 |
| 공용 | `src/components/EmptyState.tsx:37` | 1 간격 | gap: 10 | 8 |
| 공용 | `src/components/EmptyState.tsx:43` | 1 간격 | paddingHorizontal: 20 | 24 |
| 공용 | `src/components/ErrorBoundary.tsx:41` | 1 간격 | gap: 10 | 8 |
| 공용 | `src/components/ErrorRetry.tsx:27` | 1 간격 | paddingHorizontal: 18 | 16 |
| 공용 | `src/components/Field.tsx:62` | 1 간격 | gap: 10 | 8 |
| 공용 | `src/components/Field.tsx:64` | 1 간격 | paddingLeft: 20 | 24 |
| 공용 | `src/components/Field.tsx:65` | 1 간격 | paddingRight: 6 | 8 |
| 공용 | `src/components/Field.tsx:71` | 1 간격 | paddingRight: 20 | 24 |
| 공용 | `src/components/OfflineBanner.tsx:28` | 1 간격 | paddingHorizontal: 12 | 16 |
| 공용 | `src/components/OfflineBanner.tsx:32` | 1 간격 | gap: 10 | 8 |
| 공용 | `src/components/OfflineBanner.tsx:33` | 1 간격 | paddingHorizontal: 14 | 16 |
| 공용 | `src/components/OfflineBanner.tsx:34` | 1 간격 | paddingVertical: 10 | 8 |
| 공용 | `src/components/PrimaryButton.tsx:52` | 1 간격 | paddingHorizontal: 20 | 24 |
| 공용 | `src/components/Segmented.tsx:86` | 1 간격 | paddingVertical: 10 | 8 |
| 공용 | `src/components/Skeleton.tsx:42` | 1 간격 | gap: 12 | 16 |
| 공용 | `src/components/Skeleton.tsx:43` | 1 간격 | gap: 10 | 8 |
| 공용 | `src/components/Skeleton.tsx:43` | 1 간격 | padding: 18 | 16 |
| 공용 | `src/components/Skeleton.tsx:44` | 1 간격 | paddingVertical: 22 | 24 |
| 공용 | `src/components/StackHeader.tsx:20` | 1 간격 | paddingHorizontal: 10 | 8 |
| 공용 | `src/components/StatStrip.tsx:20` | 1 간격 | paddingVertical: 12 | 16 |
| 공용 | `src/components/StatStrip.tsx:21` | 1 간격 | paddingHorizontal: 12 | 16 |
| 공용 | `src/components/SwipeToDelete.tsx:85` | 1 간격 | gap: 6 | 8 |
| 공용 | `src/components/SwipeToDelete.tsx:86` | 1 간격 | paddingRight: 22 | 24 |
| 공용 | `src/components/TabHeader.tsx:106` | 1 간격 | gap: 10 | 8 |
| 공용 | `src/components/TabHeader.tsx:107` | 1 간격 | paddingHorizontal: 20 | 24 |
| 공용 | `src/components/TabHeader.tsx:109` | 1 간격 | paddingBottom: 12 | 16 |
| 공용 | `src/components/TabHeader.tsx:148` | 1 간격 | marginBottom: 10 | 8 |
| 공용 | `src/components/TabHeader.tsx:149` | 1 간격 | gap: 12 | 16 |
| 공용 | `src/components/TabHeader.tsx:150` | 1 간격 | paddingVertical: 12 | 16 |
| 공용 | `src/components/TabHeader.tsx:151` | 1 간격 | paddingBottom: 12 | 16 |
| 공용 | `src/components/Toast.tsx:87` | 1 간격 | gap: 12 | 16 |
| 공용 | `src/components/Toast.tsx:90` | 1 간격 | paddingLeft: 18 | 16 |
| 공용 | `src/components/Toast.tsx:92` | 1 간격 | paddingVertical: 6 | 8 |
| 공용 | `src/components/Toast.tsx:104` | 1 간격 | paddingHorizontal: 12 | 16 |
| 새 화면 | `src/features/account/AccountLinks.tsx:35` | 1 간격 | paddingVertical: 12 | 16 |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:128` | 1 간격 | paddingHorizontal: 20 | 24 |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:129` | 1 간격 | paddingTop: 12 | 16 |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:130` | 1 간격 | paddingBottom: 26 | 24 |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:131` | 1 간격 | gap: 14 | 16 |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:140` | 1 간격 | gap: 12 | 16 |
| 새 화면 | `src/features/account/DeleteAccountSheet.tsx:141` | 1 간격 | padding: 14 | 16 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:99` | 1 간격 | padding: 20 | 24 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:99` | 1 간격 | paddingBottom: 60 | 64 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:99` | 1 간격 | gap: 10 | 8 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:101` | 1 간격 | gap: 14 | 16 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:101` | 1 간격 | paddingVertical: 18 | 16 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:104` | 1 간격 | marginTop: 10 | 8 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:105` | 1 간격 | paddingVertical: 14 | 16 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:106` | 1 간격 | gap: 12 | 16 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:106` | 1 간격 | paddingVertical: 10 | 8 |
| 새 화면 | `src/features/account/MyPageScreen.tsx:110` | 1 간격 | marginTop: 14 | 16 |
| 새 화면 | `src/features/account/SettingsScreen.tsx:91` | 1 간격 | padding: 20 | 24 |
| 새 화면 | `src/features/account/SettingsScreen.tsx:91` | 1 간격 | paddingBottom: 60 | 64 |
| 새 화면 | `src/features/account/SettingsScreen.tsx:91` | 1 간격 | gap: 10 | 8 |
| 새 화면 | `src/features/account/SettingsScreen.tsx:93` | 1 간격 | marginTop: 10 | 8 |
| 새 화면 | `src/features/account/SettingsScreen.tsx:94` | 1 간격 | gap: 12 | 16 |
| 새 화면 | `src/features/account/SettingsScreen.tsx:94` | 1 간격 | paddingVertical: 10 | 8 |
| 팀 | `src/features/announcements/components/AnnouncementDetailModal.tsx:120` | 1 간격 | gap: 6 | 8 |
| 팀 | `src/features/announcements/components/AnnouncementDetailModal.tsx:135` | 1 간격 | marginTop: 12 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementDetailModal.tsx:157` | 1 간격 | gap: 10 | 8 |
| 팀 | `src/features/announcements/components/AnnouncementDetailModal.tsx:159` | 1 간격 | paddingVertical: 12 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:97` | 1 간격 | padding: 22 | 24 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:98` | 1 간격 | paddingBottom: 36 | 40 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:99` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:111` | 1 간격 | paddingHorizontal: 14 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:112` | 1 간격 | paddingVertical: 12 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:133` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:138` | 1 간격 | paddingVertical: 14 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementFormModal.tsx:149` | 1 간격 | paddingVertical: 14 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementListModal.tsx:78` | 1 간격 | paddingHorizontal: 20 | 24 |
| 팀 | `src/features/announcements/components/AnnouncementListModal.tsx:87` | 1 간격 | paddingHorizontal: 20 | 24 |
| 팀 | `src/features/announcements/components/AnnouncementListModal.tsx:88` | 1 간격 | paddingBottom: 100 | 104 |
| 팀 | `src/features/announcements/components/AnnouncementListModal.tsx:89` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/announcements/components/AnnouncementListModal.tsx:99` | 1 간격 | gap: 6 | 8 |
| 팀 | `src/features/announcements/components/AnnouncementListModal.tsx:108` | 1 간격 | marginTop: 6 | 8 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:32` | 1 간격 | gap: 14 | 16 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:33` | 1 간격 | gap: 10 | 8 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:45` | 1 간격 | columnGap: 20 | 24 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:45` | 1 간격 | rowGap: 14 | 16 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:60` | 1 간격 | paddingVertical: 14 | 16 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:82` | 1 간격 | gap: 10 | 8 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:98` | 1 간격 | gap: 14 | 16 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:101` | 1 간격 | paddingHorizontal: 13 | 16 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:105` | 1 간격 | paddingHorizontal: 6 | 8 |
| 일정·매치데이 | `src/features/assignment/components/TeamSplitCard.tsx:106` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/CalendarGrid.tsx:111` | 1 간격 | marginBottom: 12 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:167` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:168` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:174` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:231` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:273` | 1 간격 | gap: 9 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:408` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:409` | 1 간격 | paddingTop: 12 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:410` | 1 간격 | paddingBottom: 26 | 24 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:411` | 1 간격 | gap: 14 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:414` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:425` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:426` | 1 간격 | padding: 13 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:439` | 1 간격 | paddingHorizontal: 13 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:450` | 1 간격 | paddingHorizontal: 14 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:451` | 1 간격 | paddingVertical: 12 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:470` | 1 간격 | padding: 12 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:479` | 1 간격 | padding: 13 | 16 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:481` | 1 간격 | gap: 9 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:482` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:484` | 1 간격 | paddingHorizontal: 6 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:488` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:488` | 1 간격 | paddingTop: 10 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:489` | 1 간격 | paddingHorizontal: 10 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:489` | 1 간격 | paddingVertical: 6 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:500` | 1 간격 | gap: 11 | 8 |
| 일정 | `src/features/attendance/components/CreateMatchSheet.tsx:501` | 1 간격 | padding: 13 | 16 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:124` | 1 간격 | paddingHorizontal: 14 | 16 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:125` | 1 간격 | paddingVertical: 12 | 16 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:149` | 1 간격 | padding: 20 | 24 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:150` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:156` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:166` | 1 간격 | marginTop: -6 | -8 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:172` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:181` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:185` | 1 간격 | paddingVertical: 14 | 16 |
| 일정 | `src/features/attendance/components/DeadlinePicker.tsx:196` | 1 간격 | paddingVertical: 14 | 16 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:124` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:160` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:163` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:164` | 1 간격 | gap: 7 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:172` | 1 간격 | paddingHorizontal: 6 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:174` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:181` | 1 간격 | padding: 12 | 16 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:194` | 1 간격 | paddingTop: 12 | 16 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:195` | 1 간격 | gap: 7 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:198` | 1 간격 | gap: 9 | 8 |
| 일정 | `src/features/attendance/components/MatchDetailCard.tsx:198` | 1 간격 | paddingTop: 9 | 8 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:124` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:185` | 1 간격 | padding: 13 | 16 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:196` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:197` | 1 간격 | padding: 13 | 16 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:224` | 1 간격 | paddingHorizontal: 9 | 8 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:230` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/MatchWeatherBlock.tsx:231` | 1 간격 | padding: 12 | 16 |
| 일정 | `src/features/attendance/components/MonthNavigator.tsx:36` | 1 간격 | gap: 20 | 24 |
| 일정 | `src/features/attendance/components/MonthNavigator.tsx:37` | 1 간격 | paddingVertical: 6 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceDetailModal.tsx:126` | 1 간격 | padding: 20 | 24 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceDetailModal.tsx:162` | 1 간격 | marginTop: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceDetailModal.tsx:173` | 1 간격 | marginTop: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceDetailModal.tsx:179` | 1 간격 | gap: 6 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:311` | 1 간격 | paddingHorizontal: 14 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:312` | 1 간격 | paddingVertical: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:337` | 1 간격 | padding: 20 | 24 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:352` | 1 간격 | paddingHorizontal: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:366` | 1 간격 | marginTop: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:374` | 1 간격 | marginTop: 10 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:390` | 1 간격 | paddingVertical: 10 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:414` | 1 간격 | gap: 6 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:415` | 1 간격 | marginTop: 6 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:434` | 1 간격 | marginTop: 10 | 8 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:435` | 1 간격 | paddingHorizontal: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:453` | 1 간격 | marginTop: 12 | 16 |
| 풋살장 찾기(일정) | `src/features/attendance/components/PlaceSearchModal.tsx:478` | 1 간격 | paddingVertical: 20 | 24 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:217` | 1 간격 | paddingTop: 12 | 16 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:218` | 1 간격 | paddingBottom: 26 | 24 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:220` | 1 간격 | marginBottom: 12 | 16 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:222` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:222` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:222` | 1 간격 | paddingBottom: 14 | 16 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:227` | 1 간격 | marginHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:227` | 1 간격 | marginBottom: 12 | 16 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:231` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:235` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:236` | 1 간격 | paddingVertical: 11 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:245` | 1 간격 | gap: 6 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:247` | 1 간격 | paddingHorizontal: 6 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:251` | 1 간격 | paddingHorizontal: 9 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:256` | 1 간격 | paddingHorizontal: 10 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:257` | 1 간격 | paddingVertical: 6 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:272` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:273` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/components/RosterSheet.tsx:274` | 1 간격 | paddingTop: 14 | 16 |
| 일정 | `src/features/attendance/components/ScheduleRow.tsx:114` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/ScheduleRow.tsx:129` | 1 간격 | paddingHorizontal: 7 | 8 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:122` | 1 간격 | gap: 60 | 64 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:145` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:167` | 1 간격 | marginTop: 12 | 16 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:240` | 1 간격 | paddingHorizontal: 14 | 16 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:241` | 1 간격 | paddingVertical: 12 | 16 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:261` | 1 간격 | padding: 20 | 24 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:271` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:275` | 1 간격 | paddingVertical: 14 | 16 |
| 일정 | `src/features/attendance/components/TimeWheelPicker.tsx:286` | 1 간격 | paddingVertical: 14 | 16 |
| 일정 | `src/features/attendance/components/VoteButtons.tsx:69` | 1 간격 | paddingHorizontal: 6 | 8 |
| 일정 | `src/features/attendance/components/WeatherBadge.tsx:114` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/components/WeatherBadge.tsx:116` | 1 간격 | paddingHorizontal: 12 | 16 |
| 일정 | `src/features/attendance/components/WeatherBadge.tsx:148` | 1 간격 | paddingHorizontal: 12 | 16 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:435` | 1 간격 | marginTop: 12 | 16 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:435` | 1 간격 | marginHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:690` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:690` | 1 간격 | marginBottom: 12 | 16 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:690` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:700` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:706` | 1 간격 | marginHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:714` | 1 간격 | paddingHorizontal: 20 | 24 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:714` | 1 간격 | paddingTop: 22 | 24 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:715` | 1 간격 | marginBottom: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:727` | 1 간격 | paddingTop: 12 | 16 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:728` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:736` | 1 간격 | marginBottom: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:744` | 1 간격 | paddingHorizontal: 14 | 16 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:745` | 1 간격 | paddingVertical: 12 | 16 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:750` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:750` | 1 간격 | marginTop: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:782` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/attendance/screens/AttendanceScreen.tsx:782` | 1 간격 | paddingVertical: 13 | 16 |
| 일정 | `src/features/booking/BookingSheet.tsx:248` | 1 간격 | padding: 20 | 24 |
| 일정 | `src/features/booking/BookingSheet.tsx:249` | 1 간격 | paddingBottom: 34 | 32 |
| 일정 | `src/features/booking/BookingSheet.tsx:252` | 1 간격 | gap: 12 | 16 |
| 일정 | `src/features/booking/BookingSheet.tsx:263` | 1 간격 | paddingHorizontal: 14 | 16 |
| 일정 | `src/features/booking/BookingSheet.tsx:289` | 1 간격 | paddingHorizontal: 12 | 16 |
| 일정 | `src/features/booking/BookingSheet.tsx:290` | 1 간격 | paddingVertical: 6 | 8 |
| 일정 | `src/features/booking/BookingSheet.tsx:370` | 1 간격 | gap: 10 | 8 |
| 일정 | `src/features/booking/BookingSheet.tsx:372` | 1 간격 | paddingVertical: 12 | 16 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:415` | 1 간격 | columnGap: 12 | 16 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:491` | 1 간격 | paddingHorizontal: 20 | 24 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:491` | 1 간격 | paddingTop: 12 | 16 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:491` | 1 간격 | gap: 28 | 32 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:493` | 1 간격 | gap: 6 | 8 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:494` | 1 간격 | gap: 10 | 8 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:495` | 1 간격 | gap: 6 | 8 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:505` | 1 간격 | marginTop: 10 | 8 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:510` | 1 간격 | gap: 14 | 16 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:513` | 1 간격 | gap: 6 | 8 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:519` | 1 간격 | gap: 12 | 16 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:530` | 1 간격 | gap: 14 | 16 |
| 홈 | `src/features/home/screens/HomeScreen.tsx:530` | 1 간격 | paddingVertical: 10 | 8 |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:41` | 1 간격 | gap: 10 | 8 |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:110` | 1 간격 | padding: 14 | 16 |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:110` | 1 간격 | gap: 12 | 16 |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:113` | 1 간격 | gap: 6 | 8 |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:117` | 1 간격 | paddingVertical: 12 | 16 |
| 매치데이 | `src/features/matchday/components/GoalRecorder.tsx:118` | 1 간격 | gap: 10 | 8 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:227` | 1 간격 | gap: 12 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:271` | 1 간격 | gap: 14 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:303` | 1 간격 | gap: 12 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:408` | 1 간격 | gap: 14 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:454` | 1 간격 | gap: 14 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:477` | 1 간격 | gap: 10 | 8 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:501` | 1 간격 | paddingHorizontal: 20 | 24 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:505` | 1 간격 | gap: 6 | 8 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:508` | 1 간격 | paddingHorizontal: 7 | 8 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:510` | 1 간격 | gap: 6 | 8 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:511` | 1 간격 | paddingTop: 7 | 8 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:529` | 1 간격 | paddingVertical: 13 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:531` | 1 간격 | gap: 14 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:541` | 1 간격 | paddingHorizontal: 12 | 16 |
| 매치데이 | `src/features/matchday/screens/MatchdayScreen.tsx:551` | 1 간격 | gap: 10 | 8 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:68` | 1 간격 | padding: 20 | 24 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:68` | 1 간격 | paddingTop: 36 | 40 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:68` | 1 간격 | gap: 14 | 16 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:71` | 1 간격 | gap: 14 | 16 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:72` | 1 간격 | gap: 12 | 16 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:85` | 1 간격 | paddingHorizontal: 20 | 24 |
| 새 화면 | `src/features/permissions/PermissionsScreen.tsx:85` | 1 간격 | paddingTop: 10 | 8 |
| 팀 | `src/features/polls/components/PollCard.tsx:73` | 1 간격 | gap: 10 | 8 |
| 팀 | `src/features/polls/components/PollCard.tsx:101` | 1 간격 | paddingHorizontal: 12 | 16 |
| 팀 | `src/features/polls/components/PollCard.tsx:102` | 1 간격 | paddingVertical: 10 | 8 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:128` | 1 간격 | padding: 22 | 24 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:129` | 1 간격 | paddingBottom: 36 | 40 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:130` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:142` | 1 간격 | paddingHorizontal: 14 | 16 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:143` | 1 간격 | paddingVertical: 12 | 16 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:168` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:173` | 1 간격 | paddingVertical: 14 | 16 |
| 팀 | `src/features/polls/components/PollFormModal.tsx:184` | 1 간격 | paddingVertical: 14 | 16 |
| 팀 | `src/features/team/components/MemberListModal.tsx:154` | 1 간격 | paddingHorizontal: 20 | 24 |
| 팀 | `src/features/team/components/MemberListModal.tsx:166` | 1 간격 | marginHorizontal: 20 | 24 |
| 팀 | `src/features/team/components/MemberListModal.tsx:166` | 1 간격 | marginBottom: 12 | 16 |
| 팀 | `src/features/team/components/MemberListModal.tsx:168` | 1 간격 | paddingHorizontal: 20 | 24 |
| 팀 | `src/features/team/components/MemberListModal.tsx:170` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/components/MemberListModal.tsx:174` | 1 간격 | padding: 14 | 16 |
| 팀 | `src/features/team/components/MemberListModal.tsx:175` | 1 간격 | gap: 10 | 8 |
| 팀 | `src/features/team/components/MemberListModal.tsx:181` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/components/MemberListModal.tsx:225` | 1 간격 | paddingHorizontal: 12 | 16 |
| 팀 | `src/features/team/components/MemberListModal.tsx:242` | 1 간격 | paddingTop: 10 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:242` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:300` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:366` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:478` | 1 간격 | gap: 10 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:481` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:481` | 1 간격 | paddingVertical: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:485` | 1 간격 | marginHorizontal: 20 | 24 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:486` | 1 간격 | gap: 14 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:513` | 1 간격 | gap: 6 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:515` | 1 간격 | gap: 6 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:517` | 1 간격 | paddingHorizontal: 9 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:525` | 1 간격 | padding: 20 | 24 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:534` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:534` | 1 간격 | paddingVertical: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:535` | 1 간격 | marginLeft: 52 | 56 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:536` | 1 간격 | gap: 10 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:548` | 1 간격 | gap: 12 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:560` | 1 간격 | paddingHorizontal: 18 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:569` | 1 간격 | paddingHorizontal: 18 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:581` | 1 간격 | gap: 14 | 16 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:591` | 1 간격 | gap: 9 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:592` | 1 간격 | paddingVertical: 10 | 8 |
| 팀 | `src/features/team/screens/TeamHomeScreen.tsx:597` | 1 간격 | paddingHorizontal: 6 | 8 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:191` | 1 간격 | gap: 18 | 16 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:203` | 1 간격 | marginBottom: 6 | 8 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:215` | 1 간격 | marginTop: 6 | 8 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:272` | 1 간격 | paddingBottom: 14 | 16 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:277` | 1 간격 | padding: 12 | 16 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:279` | 1 간격 | gap: 6 | 8 |
| 매치데이 | `src/features/timer/components/TimerPanel.tsx:282` | 1 간격 | paddingHorizontal: 14 | 16 |
