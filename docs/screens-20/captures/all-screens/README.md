# 앱 전체 화면 캡처 (CEO 지시 2026-12-24 "싹다")

최종 상태 기준: 노란 강조 글씨 · 아이콘 색 · Pretendard 글자 토큰(앱 전체) 모두 들어간 `feature/screens-20-baseline`.
390×844 @2x, 헤드리스 Chromium(웹 미리보기, 네트워크 차단). 스크롤이 긴 화면은 전체 높이로 찍었다.
**샘플 데이터 표시**: 샘플 데이터로 띄운 화면은 캡처 오른쪽 아래에 노란 "샘플 데이터" 띠를 붙였다(캡처에만 붙인 표시, 앱 코드에는 없음).
화면 안에도 "[샘플]"이 보이는 곳은 알림 패널·장소 상세뿐 — 나머지 이름·팀·금액은 가짜 값이지만 앱 글자로는 샘플 표시가 없다.

찍은 화면 72개 / 목록 76개 / 못 찍은 화면 4개 (아래 표).

| 번호 | 화면 | 파일 | 진입 경로 | 샘플 데이터 |
|---|---|---|---|---|
| 01 | 스플래시(네이티브) | `01-splash.png` | 앱 시작 — app.json expo-splash-screen (#07100D + 행성 이미지 200). 웹에 네이티브 스플래시가 없어 같은 설정으로 재현 | 아니오 |
| 02 | 로딩(인증·팀 불러오는 중) | `02-loading.png` | RootNavigator LoadingScreen — 세션 확인 전, 팀 불러오는 중(TeamLoading) | 아니오 |
| 03 | 온보딩 1 — 소개 | `03-onboarding-1.png` | 첫 실행 (온보딩 안 봄) | 아니오 |
| 04 | 온보딩 2 — 팀 만들기 | `04-onboarding-2.png` | 온보딩 · 다음 | 아니오 |
| 05 | 온보딩 3 — 일정 | `05-onboarding-3.png` | 온보딩 · 다음 ×2 | 아니오 |
| 06 | 온보딩 4 — 팀 나누기 | `06-onboarding-4.png` | 온보딩 · 다음 ×3 | 아니오 |
| 07 | 온보딩 5 — 회비 정산 | `07-onboarding-5.png` | 온보딩 · 다음 ×4 | 아니오(장면 속 예시 이름은 온보딩 원래 그림) |
| 08 | 온보딩 6 — 시작하기 | `08-onboarding-last.png` | 온보딩 · 다음 ×5 | 아니오 |
| 09 | 권한 요청 | `09-permissions.png` | 온보딩 끝 → 권한 요청 | 아니오 |
| 10 | 로그인 | `10-login.png` | 로그아웃 상태 첫 화면 | 아니오 |
| 11 | 로그인 — 이메일 폼 | `11-login-email.png` | 로그인 · 이메일로 로그인 | 아니오 |
| 12 | 로그인 — 간편 로그인 | `12-login-social.png` | 로그인 · 간편 로그인 | 아니오 |
| 13 | 회원가입 | `13-signup.png` | 로그인 · 이메일로 회원가입 | 아니오 |
| 14 | 약관 전문 시트 | `14-terms-doc.png` | 회원가입 · 약관 항목 › | 아니오 |
| 15 | 비밀번호 찾기 | `15-forgot-password.png` | 로그인 · 비밀번호 찾기 | 아니오 |
| 16 | 새 비밀번호 설정 | `16-reset-password.png` | 메일의 재설정 링크로 앱 열기(recoveryMode) | 아니오 |
| 17 | 팀 선택(팀 없음) | `17-team-start.png` | 로그인 후 소속 팀이 없을 때 | 아니오 |
| 18 | 팀 선택 — 새 팀 만들기 | `18-team-start-create.png` | 팀 선택 · 새 팀 만들기 | 아니오 |
| 19 | 팀 선택 — 초대 코드로 참여 | `19-team-start-join.png` | 팀 선택 · 초대 코드로 참여 | 아니오 |
| 20 | 홈 (총무) | `20-home-admin.png` | 탭 홈 | 예 |
| 21 | 홈 (일반 회원) | `21-home-member.png` | 탭 홈 (회원) | 예 |
| 22 | 홈 — 경기 없음 | `22-home-empty.png` | 탭 홈, 예정 경기 0 | 예 |
| 23 | 홈 — 불러오기 오류 | `23-home-error.png` | 탭 홈, 일정 불러오기 실패 | 예 |
| 24 | 홈 — 불러오는 중(스켈레톤) | `24-home-loading.png` | 탭 홈, 첫 로딩 | 예 |
| 25 | 참석 명단 시트 | `25-roster-sheet.png` | 홈 · 참석 명단 아이콘 (일정 · 참석 명단 보기도 같은 시트) | 예 |
| 26 | 토스트(투표 결과 알림) | `26-vote-toast.png` | 홈 · 불참 — 미리보기는 서버가 없어 저장 실패 문구가 뜸 | 예 |
| 27 | 일정 | `27-schedule.png` | 탭 일정 | 예 |
| 28 | 경기 상세(일정에서 날짜 선택) | `28-match-detail.png` | 일정 · 경기 있는 날짜 | 예 |
| 29 | 경기 더보기 메뉴(수정·삭제) | `29-match-menu.png` | 경기 상세 · ⋮ | 예 |
| 30 | 경기 수정 모달(시간 휠·장소·마감) | `30-match-edit.png` | 경기 상세 · ⋮ · 수정 | 예 |
| 31 | 구장 예약 기록 시트 | `31-booking-sheet.png` | 경기 상세 · 예약 기록 › | 예 |
| 32 | 일정 — 경기 없음 | `32-schedule-empty.png` | 탭 일정, 경기 0 | 예 |
| 33 | 일정 — 불러오기 오류 | `33-schedule-error.png` | 탭 일정, 불러오기 실패 | 예 |
| 34 | 경기 만들기 시트 | `34-create-match.png` | 일정 · 경기 만들기 / 홈 · + | 예 |
| 35 | 경기 만들기 — 마감 직접 설정 | `35-create-match-deadline.png` | 경기 만들기 · 직접 설정 | 예 |
| 36 | 장소 검색 모달 | `36-place-search.png` | 경기 만들기 · 장소 검색 (서버 없어 검색 전 상태) | 예 |
| 37 | 장소 상세 모달 | `37-place-detail.png` | 장소 검색 결과 · 구장 이름 (지도는 카카오맵 외부 링크) | 예 — 구장 이름 앞 [샘플] |
| 38 | 매치데이 — 경기 전 | `38-matchday-pre.png` | 탭 가운데(행성) | 예 |
| 39 | 매치데이 — 경기 당일(기록: 타이머·득점 기록) | `39-matchday-day-record.png` | 매치데이 · 경기 당일 | 예 |
| 40 | 매치데이 — 경기 후(MVP·리포트) | `40-matchday-post.png` | 매치데이 · 경기 후 | 예 |
| 41 | 매치데이 — 일반 회원(당일) | `41-matchday-member.png` | 매치데이 (회원) | 예 |
| 42 | 매치데이 — 자동 종료·기기 보관 모드 | `42-matchday-autopost.png` | 종료 안 누른 채 시간이 지난 경기 + 서버 표 없음 | 예 |
| 43 | 매치데이 — 서버에 못 올린 기록 경고 | `43-matchday-stuck.png` | 당일 기록 업로드 실패 | 예 |
| 44 | 매치데이 — 경기 없음 | `44-matchday-empty.png` | 매치데이, 경기 0 | 예 |
| 45 | 정산 (진행 중·미등록 경기) | `45-settlement.png` | 탭 정산 | 예 |
| 46 | 정산 — 일반 회원(내 회비·송금) | `46-settlement-member.png` | 탭 정산 (회원) | 예 |
| 47 | 지난 정산 | `47-settlement-past.png` | 탭 정산 · 지난 정산 | 예 |
| 48 | 정산 — 빈 화면 | `48-settlement-empty.png` | 탭 정산, 정산 0 | 예 |
| 49 | 송금 시트(앱 고르기) | `49-send-money-sheet.png` | 정산(회원) · 송금하기 | 예 |
| 50 | 정산 만들기 시트 | `50-create-settlement-sheet.png` | 정산 · 정산 만들기 | 예 |
| 51 | 입금 계좌 먼저 등록 모달 | `51-settlement-account-step.png` | 정산 만들기 (계좌 없음) | 예 |
| 52 | 은행 선택 | `52-bank-picker.png` | 입금 계좌 · 은행 선택 | 예 |
| 53 | 팀 (총무) | `53-team.png` | 탭 팀 | 예 |
| 54 | 팀 — 일반 회원 | `54-team-member.png` | 탭 팀 (회원) | 예 |
| 55 | 멤버 목록 모달 | `55-member-list.png` | 팀 · 멤버 전체보기 | 예 |
| 56 | 멤버 이름 검색 | `56-member-search.png` | 멤버 목록 · 이름으로 찾기 | 예 |
| 57 | 멤버 검색 — 결과 없음 | `57-member-search-empty.png` | 멤버 목록 · 없는 이름 | 예 |
| 58 | 공지 목록 모달 | `58-announcement-list.png` | 팀 · 공지사항 전체보기 | 예 |
| 59 | 공지 상세 시트 | `59-announcement-detail.png` | 팀 · 공지 하나 | 예 |
| 60 | 공지 작성 모달 | `60-announcement-form.png` | 팀 · 공지 ⊕ | 예 |
| 61 | 투표 만들기 모달 | `61-poll-form.png` | 팀 · 투표 ⊕ | 예 |
| 62 | 팀 대표 지역 장소 검색 | `62-team-place-search.png` | 팀 · 팀 대표 지역 | 예 |
| 63 | 팀 설정 | `63-team-settings.png` | 팀 · 팀 설정 / 마이페이지 · 팀 설정 | 예(서버 응답을 캡처에서 샘플로 대신) |
| 64 | 팀 설정 — 불러오기 오류 | `64-team-settings-error.png` | 팀 설정, 서버 실패 | 예 |
| 65 | 마이페이지 | `65-mypage.png` | 팀 · 사람 아이콘 | 예 |
| 66 | 설정 | `66-settings.png` | 마이페이지 · 설정 | 아니오 |
| 67 | 계정 삭제 시트 | `67-delete-account-sheet.png` | 설정 · 계정 삭제 (서버가 없어 확인 단계 오류 문구가 함께 보임) | 아니오 |
| 68 | 알림 패널 | `68-notifications.png` | 헤더 종 | 예 — 제목 앞 [샘플] |
| 69 | 알림 — 없음 | `69-notifications-empty.png` | 헤더 종, 알림 0 | 예 |
| 70 | 알림 — 불러오기 오류 | `70-notifications-error.png` | 헤더 종, 실패 | 예 |
| 71 | 앱 오류 화면 | `71-error-screen.png` | 화면 그리기 예외(ErrorBoundary) | 아니오 |
| 72 | 오프라인 띠 | `72-offline.png` | 인터넷 끊김 (홈 위) | 예 |

## 못 찍은 화면

| 화면 | 이유 |
|---|---|
| 풋살장 찾기(지도 탐색) | `feature/venue-map-explore` 브랜치에만 있고 이 브랜치(feature/screens-20-baseline)에는 코드가 없음 — 그 브랜치 캡처는 커밋 e0cbf8e 에 있음 |
| 시스템 권한 창(알림·위치 허용 팝업) | iOS/Android 운영체제가 띄우는 창이라 앱 화면이 아님 — 웹 미리보기로 찍을 수 없음 |
| 카카오·네이버·구글 로그인 페이지 | 외부 OAuth 웹페이지(앱 밖) — 네트워크를 막은 캡처 환경에서 열 수 없음 |
| 스와이프 삭제 중 상태 | 손가락으로 미는 도중의 순간 상태 — 정지 캡처로 의미 있게 못 담음(삭제 버튼 색은 공지 목록과 같은 규칙) |

## 다시 찍기
1. 웹 번들 두 개: `scripts/screens-preview/index.tsx`, `scripts/matchday-preview/index.tsx` 를 package.json main 으로 잠시 바꿔 `expo export -p web` (각 파일 머리 주석 참고).
2. `EXE=<chromium> node scripts/screens-preview/capture-all.mjs <screens dist> <matchday dist> <출력> assets/android-icon-foreground.png` (playwright-core 있는 폴더에서). 번호는 파일 이름 순서로 다시 매긴다.
미리보기 주소 옵션: matchday-preview `&state=empty|error|loading`, `&settle=1|pending`, `&past=1`, `&role=member`, `&open=create`, `&stuck=1`, `phase=autopost` / screens-preview `?screen=loading|onboarding|signup|forgot|reset|teamstart|teamsettings|placedetail|login|…`
