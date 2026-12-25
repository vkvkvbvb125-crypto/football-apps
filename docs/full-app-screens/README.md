# 킥데이 전체 화면 캡처

풋살 팀의 경기 일정, 참석 투표, 팀 편성, 정산을 관리하는 앱 '킥데이(Kickday)'에서 지금 보이는 화면을 모두 찍은 것이다. 장면 359개, PNG 425장이다. 한 번에 받기: [kickday-full-app-screens-1.zip](kickday-full-app-screens-1.zip), [kickday-full-app-screens-2.zip](kickday-full-app-screens-2.zip)

- 기준 코드: `integration/kickday-next` 4ba85e4e. 앱 화면 코드는 고치지 않았다.
- **샘플 데이터다.** 팀, 이름, 이메일, 경기, 금액, 계좌, 초대 코드(`SAMPLE-01`)는 지어낸 값이다. 앱에 원래 들어 있는 약관·처리방침의 운영자 이름과 연락처, 소개 4장의 예시 선수 이름은 앱에 나오는 그대로다.
- **웹 렌더링이다.** 같은 React Native 코드를 헤드리스 Chromium에서 그렸다. 휴대폰에서 찍은 것이 아니라서 상태 표시줄과 기기 아래쪽 막대가 없고, 글자 굵기, 흐림 효과, 그림자는 실제 기기와 조금 다를 수 있다.
- 웹에서만 생기는 그리기 차이 두 가지는 찍을 때 휴대폰과 같게 맞췄다. 초록 버튼 바탕에 가려지는 투표 버튼의 체크 표시, 뒤에 깔린 화면과 이름이 겹쳐 빠지는 로고 색이다.
- 크기: 폭 390, 3배 선명도(가로 1170px). 첫 화면은 390x844이고, 스크롤이 있으면 전체 길이를 `-full`로 함께 두었다. `-full`에서는 화면 아래에 떠 있는 탭바와 버튼이 맨 끝에 한 번만 나오고, 시트와 구장 지도는 실제보다 길게 펼쳐진다.
- 잠깐 떴다 사라지는 안내 문구가 있는 장면은 첫 화면만 찍었다.
- 화면 속 시각은 2026년 12월 24일 10:00이다. 매치데이의 전날은 12월 25일 10:00, 당일 시작 전은 12월 26일 19:00, 종료 후는 12월 26일 22:30, 자동 종료는 12월 27일 00:30이다. 휘슬과 타이머는 실행하지 않았다.
- 로딩, 오류, 권한 없음 화면은 그 상태의 샘플 값을 넣어 연 것이다. '들어가는 방법'은 앱에서 그 화면이 나오는 길이다.

## 화면 목록

### 01. 시작과 온보딩 (12장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 01-01 | 앱 여는 중 | [01-start_01-app-loading.png](screens/01-start_01-app-loading.png) | 앱을 열고 로그인 정보를 확인하는 동안 | 로그인 전 | 로딩 |
| 01-02 | 첫 화면(스플래시) | [01-start_02-splash.png](screens/01-start_02-splash.png) | 앱을 처음 설치하고 열기 | 로그인 전 | 기본 |
| 01-03 | 소개 1장 | [01-start_03-intro-1.png](screens/01-start_03-intro-1.png) | 첫 화면에서 '시작하기' | 로그인 전 | 기본 |
| 01-04 | 소개 2장 | [01-start_04-intro-2.png](screens/01-start_04-intro-2.png) | 첫 화면에서 '시작하기', '다음' 1번 | 로그인 전 | 기본 |
| 01-05 | 소개 3장 | [01-start_05-intro-3.png](screens/01-start_05-intro-3.png) | 첫 화면에서 '시작하기', '다음' 2번 | 로그인 전 | 기본 |
| 01-06 | 소개 4장 | [01-start_06-intro-4.png](screens/01-start_06-intro-4.png) | 첫 화면에서 '시작하기', '다음' 3번 | 로그인 전 | 기본 |
| 01-07 | 소개 5장 | [01-start_07-intro-5.png](screens/01-start_07-intro-5.png) | 첫 화면에서 '시작하기', '다음' 4번 | 로그인 전 | 기본 |
| 01-08 | 소개 6장 | [01-start_08-intro-6.png](screens/01-start_08-intro-6.png) | 첫 화면에서 '시작하기', '다음' 5번 | 로그인 전 | 기본 |
| 01-09 | 권한 안내 | [01-start_09-permissions.png](screens/01-start_09-permissions.png) | 로그인한 뒤 처음 한 번 | 로그인함 | 처음 값(알림 켬, 위치 끔) |
| 01-10 | 권한 안내 · 둘 다 켬 | [01-start_10-permissions-both-on.png](screens/01-start_10-permissions-both-on.png) | 권한 안내에서 '위치' 켜기 | 로그인함 | 선택함 |
| 01-11 | 권한을 거절한 뒤 | [01-start_11-permissions-denied-toast.png](screens/01-start_11-permissions-denied-toast.png) | '킥데이 시작하기'를 누르고 기기 권한을 모두 거절 | 팀 없음 | 안내 문구 |
| 01-12 | 팀 일정 불러오는 중 | [01-start_12-team-loading.png](screens/01-start_12-team-loading.png) | 로그인한 뒤 팀 목록을 기다리는 동안 | 로그인함 | 로딩 |

### 02. 로그인과 회원가입 (50장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 02-01 | 로그인 | [02-auth_01-login.png](screens/02-auth_01-login.png) | 소개를 끝내거나 로그아웃 | 로그인 전 | 기본 |
| 02-02 | 로그인 · 메일 링크 만료 안내 | [02-auth_02-login-link-expired.png](screens/02-auth_02-login-link-expired.png) | 만료된 메일 링크를 누르고 앱 열기 | 로그인 전 | 안내 문구 |
| 02-03 | 로그인 · 기기에 남은 로그인 정보 안내 | [02-auth_03-login-undeleted.png](screens/02-auth_03-login-undeleted.png) · [전체 길이](screens/02-auth_03-login-undeleted-full.png) | 로그아웃했지만 기기에서 로그인 정보를 지우지 못했을 때 | 로그인 전 | 안내 문구 |
| 02-04 | 로그인 · 예전 방식의 로그인 정보가 남은 안내 | [02-auth_04-login-undeleted-old.png](screens/02-auth_04-login-undeleted-old.png) · [전체 길이](screens/02-auth_04-login-undeleted-old-full.png) | 예전 버전이 저장한 로그인 정보를 지우지 못했을 때 | 로그인 전 | 안내 문구 |
| 02-05 | 로그인 · 로그인을 열 수 없는 기기 안내 | [02-auth_05-login-undeleted-barred.png](screens/02-auth_05-login-undeleted-barred.png) · [전체 길이](screens/02-auth_05-login-undeleted-barred-full.png) | 남은 로그인 정보를 쓰지 않게만 막아 두었을 때 | 로그인 전 | 안내 문구 |
| 02-06 | 이메일 로그인 | [02-auth_06-email-login.png](screens/02-auth_06-email-login.png) | 로그인에서 '이메일로 로그인' | 로그인 전 | 입력 전 |
| 02-07 | 이메일 로그인 · 입력 후 | [02-auth_07-email-login-filled.png](screens/02-auth_07-email-login-filled.png) | 이메일과 비밀번호 입력 | 로그인 전 | 입력 후 |
| 02-08 | 이메일 로그인 · 비밀번호 보기 | [02-auth_08-email-login-shown.png](screens/02-auth_08-email-login-shown.png) | 입력한 뒤 눈 모양 버튼 | 로그인 전 | 비밀번호 보임 |
| 02-09 | 이메일 로그인 · 빈칸 안내 | [02-auth_09-email-login-required.png](screens/02-auth_09-email-login-required.png) | 비운 채 '로그인' | 로그인 전 | 입력 오류 |
| 02-10 | 이메일 로그인 · 계정이 맞지 않음 | [02-auth_10-email-login-wrong.png](screens/02-auth_10-email-login-wrong.png) | 틀린 비밀번호로 로그인 | 로그인 전 | 오류 |
| 02-11 | 이메일 로그인 · 메일 확인 전 | [02-auth_11-email-login-unconfirmed.png](screens/02-auth_11-email-login-unconfirmed.png) | 가입 확인 메일을 누르기 전에 로그인 | 로그인 전 | 오류 |
| 02-12 | 이메일 로그인 · 연결 끊김 | [02-auth_12-email-login-offline.png](screens/02-auth_12-email-login-offline.png) | 연결이 끊긴 채 로그인 | 로그인 전 | 오류 |
| 02-13 | 이메일 로그인 · 확인 중 | [02-auth_13-email-login-loading.png](screens/02-auth_13-email-login-loading.png) | '로그인'을 누른 직후 | 로그인 전 | 진행 중 |
| 02-14 | 간편 로그인 | [02-auth_14-social-login.png](screens/02-auth_14-social-login.png) | 로그인에서 '간편 로그인' | 로그인 전 | 기본 |
| 02-15 | 간편 로그인 · 취소함 | [02-auth_15-social-login-cancelled.png](screens/02-auth_15-social-login-cancelled.png) | 로그인 창을 닫고 돌아옴 | 로그인 전 | 안내 문구 |
| 02-16 | 간편 로그인 · 실패 | [02-auth_16-social-login-failed.png](screens/02-auth_16-social-login-failed.png) | 로그인 창을 열지 못함 | 로그인 전 | 오류 |
| 02-17 | 회원가입 | [02-auth_17-signup.png](screens/02-auth_17-signup.png) · [전체 길이](screens/02-auth_17-signup-full.png) | 로그인에서 '이메일 회원가입' | 로그인 전 | 입력 전 |
| 02-18 | 회원가입 · 입력 후 | [02-auth_18-signup-filled.png](screens/02-auth_18-signup-filled.png) · [전체 길이](screens/02-auth_18-signup-filled-full.png) | 모두 입력하고 약관에 모두 동의 | 로그인 전 | 입력 후 |
| 02-19 | 회원가입 · 빈칸 안내 | [02-auth_19-signup-required.png](screens/02-auth_19-signup-required.png) · [전체 길이](screens/02-auth_19-signup-required-full.png) | 비운 채 '가입하고 시작하기' | 로그인 전 | 입력 오류 |
| 02-20 | 회원가입 · 이미 가입한 이메일 | [02-auth_20-signup-exists.png](screens/02-auth_20-signup-exists.png) · [전체 길이](screens/02-auth_20-signup-exists-full.png) | 가입된 이메일로 가입 | 로그인 전 | 오류 |
| 02-21 | 회원가입 · 가입하는 중 | [02-auth_21-signup-loading.png](screens/02-auth_21-signup-loading.png) · [전체 길이](screens/02-auth_21-signup-loading-full.png) | '가입하고 시작하기'를 누른 직후 | 로그인 전 | 진행 중 |
| 02-22 | 회원가입 · 메일 확인 안내 | [02-auth_22-signup-mail-sent.png](screens/02-auth_22-signup-mail-sent.png) | 가입 완료 직후 | 로그인 전 | 완료 |
| 02-23 | 회원가입 · 약관 보기 | [02-auth_23-signup-terms.png](screens/02-auth_23-signup-terms.png) · [전체 길이](screens/02-auth_23-signup-terms-full.png) | 회원가입에서 '약관 보기' | 로그인 전 | 시트 |
| 02-24 | 약관 보기 · 이용약관 | [02-auth_24-login-terms-tos.png](screens/02-auth_24-login-terms-tos.png) · [전체 길이](screens/02-auth_24-login-terms-tos-full.png) | 로그인 맨 아래 약관 문구 | 로그인 전 | 시트 |
| 02-25 | 약관 보기 · 만 14세 이상 확인 | [02-auth_25-login-terms-age.png](screens/02-auth_25-login-terms-age.png) | 약관 시트에서 '만 14세 이상 확인' | 로그인 전 | 시트 |
| 02-26 | 약관 보기 · 개인정보 수집 및 이용 | [02-auth_26-login-terms-privacy.png](screens/02-auth_26-login-terms-privacy.png) · [전체 길이](screens/02-auth_26-login-terms-privacy-full.png) | 약관 시트에서 '개인정보 수집 및 이용' | 로그인 전 | 시트 |
| 02-27 | 약관 보기 · 위치기반 서비스 이용약관 | [02-auth_27-login-terms-location.png](screens/02-auth_27-login-terms-location.png) · [전체 길이](screens/02-auth_27-login-terms-location-full.png) | 약관 시트에서 '위치기반 서비스 이용약관' | 로그인 전 | 시트 |
| 02-28 | 약관 보기 · 마케팅 정보 수신 | [02-auth_28-login-terms-marketing.png](screens/02-auth_28-login-terms-marketing.png) · [전체 길이](screens/02-auth_28-login-terms-marketing-full.png) | 약관 시트에서 '마케팅 정보 수신' | 로그인 전 | 시트 |
| 02-29 | 비밀번호 찾기 | [02-auth_29-forgot-password.png](screens/02-auth_29-forgot-password.png) | 로그인에서 '비밀번호 찾기' | 로그인 전 | 입력 전 |
| 02-30 | 비밀번호 찾기 · 입력 후 | [02-auth_30-forgot-password-filled.png](screens/02-auth_30-forgot-password-filled.png) | 이메일 입력 | 로그인 전 | 입력 후 |
| 02-31 | 비밀번호 찾기 · 빈칸 안내 | [02-auth_31-forgot-password-required.png](screens/02-auth_31-forgot-password-required.png) | 비운 채 '재설정 링크 받기' | 로그인 전 | 입력 오류 |
| 02-32 | 비밀번호 찾기 · 연결 끊김 | [02-auth_32-forgot-password-offline.png](screens/02-auth_32-forgot-password-offline.png) | 연결이 끊긴 채 요청 | 로그인 전 | 오류 |
| 02-33 | 비밀번호 찾기 · 메일 보냄 | [02-auth_33-forgot-password-sent.png](screens/02-auth_33-forgot-password-sent.png) | '재설정 링크 받기' 뒤 | 로그인 전 | 완료 |
| 02-34 | 재설정 링크 확인 중 | [02-auth_34-reset-link-checking.png](screens/02-auth_34-reset-link-checking.png) | 메일의 재설정 링크를 누른 직후 | 로그인 전 | 로딩 |
| 02-35 | 비밀번호 재설정 | [02-auth_35-reset-password.png](screens/02-auth_35-reset-password.png) | 메일의 재설정 링크 | 로그인 전 | 입력 전 |
| 02-36 | 비밀번호 재설정 · 입력 후 | [02-auth_36-reset-password-filled.png](screens/02-auth_36-reset-password-filled.png) | 같은 비밀번호를 두 번 입력 | 로그인 전 | 입력 후 |
| 02-37 | 비밀번호 재설정 · 서로 다름 | [02-auth_37-reset-password-mismatch.png](screens/02-auth_37-reset-password-mismatch.png) | 다른 비밀번호 입력 | 로그인 전 | 입력 오류 |

### 03. 첫 팀 만들기와 초대 가입 (17장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 03-01 | 내 팀 시작하기 | [03-team-start_01-choose.png](screens/03-team-start_01-choose.png) | 팀이 없는 채로 로그인 | 팀 없음 | 선택 전 |
| 03-02 | 팀 만들기 | [03-team-start_02-create.png](screens/03-team-start_02-create.png) | '팀 만들기' 고르기 | 팀 없음 | 입력 전 |
| 03-03 | 팀 만들기 · 빈칸 안내 | [03-team-start_03-create-required.png](screens/03-team-start_03-create-required.png) | 이름 없이 '팀 만들기' | 팀 없음 | 입력 오류 |
| 03-04 | 팀 만들기 · 활동 지역 | [03-team-start_04-create-region.png](screens/03-team-start_04-create-region.png) | '활동 지역' 누르기 | 팀 없음 | 시트, 검색 전 |
| 03-05 | 팀 만들기 · 활동 지역 검색 | [03-team-start_05-create-region-results.png](screens/03-team-start_05-create-region-results.png) | 지역 이름 검색 | 팀 없음 | 시트, 결과 있음 |
| 03-06 | 팀 만들기 · 활동 지역 결과 없음 | [03-team-start_06-create-region-none.png](screens/03-team-start_06-create-region-none.png) | 없는 지역 검색 | 팀 없음 | 시트, 결과 없음 |
| 03-07 | 팀 만들기 · 활동 지역 오류 | [03-team-start_07-create-region-error.png](screens/03-team-start_07-create-region-error.png) | 검색 중 연결 실패 | 팀 없음 | 시트, 오류 |
| 03-08 | 팀 만들기 · 입력 후 | [03-team-start_08-create-filled.png](screens/03-team-start_08-create-filled.png) | 이름과 지역 고르기 | 팀 없음 | 입력 후 |
| 03-09 | 팀 만들기 · 실패 | [03-team-start_09-create-failed.png](screens/03-team-start_09-create-failed.png) | 저장 중 연결 실패 | 팀 없음 | 오류 |
| 03-10 | 방금 만든 팀 확인 | [03-team-start_10-create-maybe-made.png](screens/03-team-start_10-create-maybe-made.png) | 팀을 만드는 사이 답이 끊겼는데 만든 팀이 있을 때 | 팀 없음 | 시트 |
| 03-11 | 팀을 만든 직후 | [03-team-start_11-create-done.png](screens/03-team-start_11-create-done.png) | '팀 만들기' 성공 | 팀장 | 빈 홈과 안내 문구 |
| 03-12 | 초대 코드 입력 | [03-team-start_12-join.png](screens/03-team-start_12-join.png) | '팀 참여하기' 고르기 | 팀 없음 | 입력 전 |
| 03-13 | 초대 코드 입력 · 입력 후 | [03-team-start_13-join-filled.png](screens/03-team-start_13-join-filled.png) | 코드 입력(초대 링크를 눌러도 같은 화면) | 팀 없음 | 입력 후 |
| 03-14 | 초대 코드 입력 · 빈칸 안내 | [03-team-start_14-join-required.png](screens/03-team-start_14-join-required.png) | 비운 채 '이 팀에 참여하기' | 팀 없음 | 입력 오류 |
| 03-15 | 초대 코드 입력 · 없는 코드 | [03-team-start_15-join-wrong.png](screens/03-team-start_15-join-wrong.png) | 맞지 않는 코드로 참여 | 팀 없음 | 오류 |
| 03-16 | 회원 탈퇴 · 팀 없음 | [03-team-start_16-delete-account.png](screens/03-team-start_16-delete-account.png) | 맨 아래 '회원 탈퇴' | 팀 없음 | 시트 |
| 03-17 | 다른 팀 만들기 · 참여하기 | [03-team-start_17-join-another-team.png](screens/03-team-start_17-join-another-team.png) | 내 정보 > 프로필과 팀 설정 > 내 팀 > '다른 팀 만들기 · 참여하기' | 팀장 | 선택 전 |

### 04. 홈 안내 투어 (11장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 04-01 | 홈 안내 1/4 · 참석 | [04-home-tour_01-admin-1-attend.png](screens/04-home-tour_01-admin-1-attend.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기) | 팀장 | 덮개 |
| 04-02 | 홈 안내 2/4 · 팀 편성 | [04-home-tour_02-admin-2-split.png](screens/04-home-tour_02-admin-2-split.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기), '다음' 1번 | 팀장 | 덮개 |
| 04-03 | 홈 안내 3/4 · 정산 | [04-home-tour_03-admin-3-settle.png](screens/04-home-tour_03-admin-3-settle.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기), '다음' 2번 | 팀장 | 덮개 |
| 04-04 | 홈 안내 4/4 · 일정 | [04-home-tour_04-admin-4-schedule.png](screens/04-home-tour_04-admin-4-schedule.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기), '다음' 3번 | 팀장 | 덮개 |
| 04-05 | 홈 안내 1/4 · 참석 | [04-home-tour_05-member-1-attend.png](screens/04-home-tour_05-member-1-attend.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기) | 팀원 | 덮개 |
| 04-06 | 홈 안내 2/4 · 팀 편성 | [04-home-tour_06-member-2-split.png](screens/04-home-tour_06-member-2-split.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기), '다음' 1번 | 팀원 | 덮개 |
| 04-07 | 홈 안내 3/4 · 정산 | [04-home-tour_07-member-3-settle.png](screens/04-home-tour_07-member-3-settle.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기), '다음' 2번 | 팀원 | 덮개 |
| 04-08 | 홈 안내 4/4 · 일정 | [04-home-tour_08-member-4-schedule.png](screens/04-home-tour_08-member-4-schedule.png) | 처음 홈에 들어왔을 때(또는 설정 > 홈 안내 다시 보기), '다음' 3번 | 팀원 | 덮개 |
| 04-09 | 홈 안내 · 경기가 없을 때 | [04-home-tour_09-admin-empty.png](screens/04-home-tour_09-admin-empty.png) | 팀을 만든 직후 홈 | 팀장 | 덮개 |
| 04-10 | 홈 안내 · 경기가 없을 때 | [04-home-tour_10-member-empty.png](screens/04-home-tour_10-member-empty.png) | 경기가 없는 팀에 들어온 직후 홈 | 팀원 | 덮개 |
| 04-11 | 홈 안내 · 투표가 마감됐을 때 | [04-home-tour_11-member-closed.png](screens/04-home-tour_11-member-closed.png) | 투표가 마감된 경기가 있는 팀에 들어온 직후 홈 | 팀원 | 덮개 |

### 05. 홈 (27장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 05-01 | 홈 | [05-home_01-admin.png](screens/05-home_01-admin.png) · [전체 길이](screens/05-home_01-admin-full.png) | 홈 탭 | 팀장 | 투표 전 |
| 05-02 | 홈 | [05-home_02-member.png](screens/05-home_02-member.png) · [전체 길이](screens/05-home_02-member-full.png) | 홈 탭 | 팀원 | 투표 전 |
| 05-03 | 홈 · 참석함 | [05-home_03-admin-voted.png](screens/05-home_03-admin-voted.png) · [전체 길이](screens/05-home_03-admin-voted-full.png) | '참석'을 누른 뒤 | 팀장 | 참석 |
| 05-04 | 홈 · 참석함 | [05-home_04-member-voted.png](screens/05-home_04-member-voted.png) · [전체 길이](screens/05-home_04-member-voted-full.png) | '참석'을 누른 뒤 | 팀원 | 참석 |
| 05-05 | 홈 · 불참함 | [05-home_05-member-absent.png](screens/05-home_05-member-absent.png) · [전체 길이](screens/05-home_05-member-absent-full.png) | '불참'을 누른 뒤 | 팀원 | 불참 |
| 05-06 | 홈 · 보류함 | [05-home_06-member-undecided-toast.png](screens/05-home_06-member-undecided-toast.png) | '보류'를 누른 직후 | 팀원 | 보류, 안내 문구 |
| 05-07 | 홈 · 대기 | [05-home_07-member-waiting.png](screens/05-home_07-member-waiting.png) · [전체 길이](screens/05-home_07-member-waiting-full.png) | 정원이 찬 경기에 참석 | 팀원 | 대기 1번 |
| 05-08 | 홈 · 투표 마감 | [05-home_08-member-closed.png](screens/05-home_08-member-closed.png) · [전체 길이](screens/05-home_08-member-closed-full.png) | 투표 마감이 지난 뒤 | 팀원 | 마감 |
| 05-09 | 홈 · 장소 미정 | [05-home_09-member-venue-undecided.png](screens/05-home_09-member-venue-undecided.png) · [전체 길이](screens/05-home_09-member-venue-undecided-full.png) | 장소를 정하지 않은 경기 | 팀원 | 참석, 장소 미정 |
| 05-10 | 홈 · 비 예보 | [05-home_10-admin-rain.png](screens/05-home_10-admin-rain.png) · [전체 길이](screens/05-home_10-admin-rain-full.png) | 경기 시간에 비 예보 | 팀장 | 비 예보 |
| 05-11 | 홈 · 공지 없음 | [05-home_11-member-no-notice.png](screens/05-home_11-member-no-notice.png) · [전체 길이](screens/05-home_11-member-no-notice-full.png) | 공지가 없고 낼 회비가 있을 때 | 팀원 | 회비 배너 |
| 05-12 | 홈 · 경기 진행 중 | [05-home_12-admin-live.png](screens/05-home_12-admin-live.png) · [전체 길이](screens/05-home_12-admin-live-full.png) | 경기 중에 홈 탭 | 팀장 | 진행 중 줄 |
| 05-13 | 홈 · 경기 진행 중 | [05-home_13-member-live.png](screens/05-home_13-member-live.png) · [전체 길이](screens/05-home_13-member-live-full.png) | 경기 중에 홈 탭 | 팀원 | 진행 중 줄 |
| 05-14 | 구장 정보 | [05-home_14-venue-admin.png](screens/05-home_14-venue-admin.png) | 참석한 뒤 경기 카드의 코트 그림 | 팀장 | 시트 |
| 05-15 | 구장 정보 | [05-home_15-venue-member.png](screens/05-home_15-venue-member.png) | 참석한 뒤 경기 카드의 코트 그림 | 팀원 | 시트 |

### 06. 경기와 일정 (64장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 06-01 | 경기 · 팀 경기 | [06-match_01-list-admin.png](screens/06-match_01-list-admin.png) | 경기 탭 | 팀장 | 기본 |
| 06-02 | 경기 · 팀 경기 | [06-match_02-list-member.png](screens/06-match_02-list-member.png) | 경기 탭 | 팀원 | 기본 |
| 06-03 | 경기 · 내 참여 | [06-match_03-list-mine.png](screens/06-match_03-list-mine.png) | 경기 탭 > '내 참여'(홈의 '내 경기'도 같은 화면) | 팀장 | 기본 |
| 06-04 | 월간 일정 | [06-match_04-calendar-admin.png](screens/06-match_04-calendar-admin.png) | 홈의 '일정' | 팀장 | 한 달 보기 |
| 06-05 | 월간 일정 | [06-match_05-calendar-member.png](screens/06-match_05-calendar-member.png) | 홈의 '일정' | 팀원 | 한 달 보기 |
| 06-06 | 월간 일정 · 날짜 고름 | [06-match_06-calendar-day.png](screens/06-match_06-calendar-day.png) | 경기 있는 날짜 누르기 | 팀장 | 경기 있는 날 |
| 06-07 | 월간 일정 · 경기 없는 날 | [06-match_07-calendar-day-empty-admin.png](screens/06-match_07-calendar-day-empty-admin.png) | 경기 없는 날짜 누르기 | 팀장 | 경기 없는 날 |
| 06-08 | 월간 일정 · 경기 없는 날 | [06-match_08-calendar-day-empty-member.png](screens/06-match_08-calendar-day-empty-member.png) | 경기 없는 날짜 누르기 | 팀원 | 경기 없는 날 |
| 06-09 | 월간 일정 · 경기 없는 달 | [06-match_09-calendar-next-month.png](screens/06-match_09-calendar-next-month.png) | '다음 달' | 팀장 | 예정 없음 |
| 06-10 | 월간 일정 · 지난달 | [06-match_10-calendar-past-month.png](screens/06-match_10-calendar-past-month.png) | '이전 달' | 팀장 | 지난 경기 없음 |
| 06-11 | 경기 상세 | [06-match_11-detail-admin.png](screens/06-match_11-detail-admin.png) | 홈이나 일정에서 경기 누르기 | 팀장 | 투표 전 |
| 06-12 | 경기 상세 | [06-match_12-detail-member.png](screens/06-match_12-detail-member.png) | 홈이나 일정에서 경기 누르기 | 팀원 | 투표 전 |
| 06-13 | 경기 상세 · 참석함 | [06-match_13-detail-voted.png](screens/06-match_13-detail-voted.png) | '참석'을 누른 뒤 | 팀원 | 참석 |
| 06-14 | 경기 상세 · 대기 | [06-match_14-detail-waiting.png](screens/06-match_14-detail-waiting.png) | 정원이 찬 경기에 참석 | 팀원 | 대기 1번 |
| 06-15 | 경기 상세 · 투표 마감 | [06-match_15-detail-closed.png](screens/06-match_15-detail-closed.png) | 투표 마감이 지난 뒤 | 팀장 | 마감 |
| 06-16 | 경기 상세 · 장소 미정 | [06-match_16-detail-venue-undecided.png](screens/06-match_16-detail-venue-undecided.png) | 장소를 정하지 않은 경기 | 팀장 | 장소 미정 |
| 06-17 | 경기 상세 · 대외전 | [06-match_17-detail-external.png](screens/06-match_17-detail-external.png) | 상대 팀이 있는 경기 누르기 | 팀장 | 참석 |
| 06-18 | 경기 상세 · 정원 참 | [06-match_18-detail-no-spots.png](screens/06-match_18-detail-no-spots.png) | 정원이 찬 경기 누르기 | 팀원 | 투표 전 |
| 06-19 | 경기 상세 · 지난 경기 | [06-match_19-detail-past.png](screens/06-match_19-detail-past.png) | 기록 · 통계에서 지난 경기 누르기 | 팀장 | 지난 경기 |
| 06-20 | 경기 상세 · 비 예보 | [06-match_20-detail-rain.png](screens/06-match_20-detail-rain.png) · [전체 길이](screens/06-match_20-detail-rain-full.png) | 경기 시간에 비 예보 | 팀장 | 비 예보 선택 전 |
| 06-21 | 경기 상세 · 비 예보 결정함 | [06-match_21-detail-rain-decided.png](screens/06-match_21-detail-rain-decided.png) · [전체 길이](screens/06-match_21-detail-rain-decided-full.png) | '실내로 변경'을 누른 뒤 | 팀장 | 비 예보 선택 후 |
| 06-22 | 경기 관리 메뉴 | [06-match_22-detail-menu.png](screens/06-match_22-detail-menu.png) | 경기 상세 오른쪽 위 메뉴 | 팀장 | 시트 |
| 06-23 | 경기 상세 · 구장 정보 | [06-match_23-detail-venue.png](screens/06-match_23-detail-venue.png) | 경기 상세에서 '구장 정보' | 팀장 | 시트 |
| 06-24 | 참석 현황 · 참석 | [06-match_24-roster-attend-admin.png](screens/06-match_24-roster-attend-admin.png) | 홈의 '참석 명단' | 팀장 | 참석 |
| 06-25 | 참석 현황 · 참석 | [06-match_25-roster-attend-member.png](screens/06-match_25-roster-attend-member.png) | 홈의 '참석 명단' | 팀원 | 참석 |
| 06-26 | 참석 현황 · 대기 있음 | [06-match_26-roster-waitlist.png](screens/06-match_26-roster-waitlist.png) · [전체 길이](screens/06-match_26-roster-waitlist-full.png) | 정원이 찬 경기의 참석 명단 | 팀장 | 대기 있음 |
| 06-27 | 참석 현황 · 보류 | [06-match_27-roster-undecided.png](screens/06-match_27-roster-undecided.png) | '보류' 칸 | 팀장 | 보류 |
| 06-28 | 참석 현황 · 불참 | [06-match_28-roster-absent.png](screens/06-match_28-roster-absent.png) | '불참' 칸 | 팀장 | 불참 |
| 06-29 | 참석 현황 · 미응답 | [06-match_29-roster-pending.png](screens/06-match_29-roster-pending.png) | '미응답' 칸 | 팀장 | 미응답 |
| 06-30 | 참석 현황 · 알림 보냄 | [06-match_30-roster-reminded.png](screens/06-match_30-roster-reminded.png) | '미응답자에게 알림 보내기' 뒤 | 팀장 | 완료 |
| 06-31 | 경기 만들기 | [06-match_31-form-create.png](screens/06-match_31-form-create.png) | 일정의 '경기 만들기' | 팀장 | 입력 전 |
| 06-32 | 경기 만들기 · 구장 고름 | [06-match_32-form-create-recent-venue.png](screens/06-match_32-form-create-recent-venue.png) | '최근 이용한 구장' 누르기 | 팀장 | 입력 후 |
| 06-33 | 경기 만들기 · 대외전 | [06-match_33-form-create-external.png](screens/06-match_33-form-create-external.png) | '대외전' 고르기 | 팀장 | 대외전 |
| 06-34 | 경기 만들기 · 장소 미정 | [06-match_34-form-create-no-venue.png](screens/06-match_34-form-create-no-venue.png) | '장소 미정' 고르기 | 팀장 | 장소 미정 |
| 06-35 | 경기 만들기 · 매주 반복 | [06-match_35-form-create-repeat.png](screens/06-match_35-form-create-repeat.png) | '매주 같은 요일에 반복' 고르기 | 팀장 | 반복 켬 |
| 06-36 | 경기 만들기 · 마감 직접 설정 | [06-match_36-form-create-custom-deadline.png](screens/06-match_36-form-create-custom-deadline.png) | '직접 설정' 고르기 | 팀장 | 직접 설정 |
| 06-37 | 날짜 고르기 | [06-match_37-form-date.png](screens/06-match_37-form-date.png) | 경기 만들기에서 '날짜' | 팀장 | 시트 |
| 06-38 | 시작 시간 고르기 | [06-match_38-form-time.png](screens/06-match_38-form-time.png) | 경기 만들기에서 '시작 시간' | 팀장 | 시트 |
| 06-39 | 투표 마감 고르기 | [06-match_39-form-deadline.png](screens/06-match_39-form-deadline.png) | '직접 설정' > '직접 마감 설정' | 팀장 | 시트 |
| 06-40 | 경기 만들기 · 구장 빈칸 안내 | [06-match_40-form-required.png](screens/06-match_40-form-required.png) | 구장 없이 '경기 만들고 알림 보내기' | 팀장 | 입력 오류 |
| 06-41 | 경기를 만든 직후 | [06-match_41-form-created.png](screens/06-match_41-form-created.png) | '경기 만들고 알림 보내기' 성공 | 팀장 | 완료 |
| 06-42 | 경기 수정 | [06-match_42-form-edit.png](screens/06-match_42-form-edit.png) | 경기 관리 > '경기 수정' | 팀장 | 기존 값 |
| 06-43 | 구장 찾기 | [06-match_43-venue-search.png](screens/06-match_43-venue-search.png) | 경기 만들기의 돋보기 | 팀장 | 위치 허용 전 |
| 06-44 | 구장 찾기 · 내 주변 | [06-match_44-venue-search-nearby.png](screens/06-match_44-venue-search-nearby.png) · [전체 길이](screens/06-match_44-venue-search-nearby-full.png) | 위치를 허용한 뒤 | 팀장 | 위치 허용 후 |
| 06-45 | 구장 찾기 · 검색 결과 | [06-match_45-venue-search-results.png](screens/06-match_45-venue-search-results.png) | 구장 이름 검색 | 팀장 | 결과 있음 |
| 06-46 | 구장 찾기 · 결과 없음 | [06-match_46-venue-search-none.png](screens/06-match_46-venue-search-none.png) | 없는 이름 검색 | 팀장 | 결과 없음 |
| 06-47 | 구장 찾기 · 찾는 중 | [06-match_47-venue-search-loading.png](screens/06-match_47-venue-search-loading.png) | 검색 직후 | 팀장 | 로딩 |
| 06-48 | 구장 찾기 · 검색 실패 | [06-match_48-venue-search-error.png](screens/06-match_48-venue-search-error.png) | 검색 중 연결 실패 | 팀장 | 오류 |
| 06-49 | 구장 정보(고르기 전) | [06-match_49-venue-detail.png](screens/06-match_49-venue-detail.png) | 구장 목록에서 구장 누르기 | 팀장 | 시트 |
| 06-50 | 구장 지도 · 불러오는 중 | [06-match_50-venue-map-loading.png](screens/06-match_50-venue-map-loading.png) · [전체 길이](screens/06-match_50-venue-map-loading-full.png) | 구장 찾기에서 '지도' | 팀장 | 로딩 |
| 06-51 | 구장 지도 · 불러오지 못함 | [06-match_51-venue-map-failed.png](screens/06-match_51-venue-map-failed.png) · [전체 길이](screens/06-match_51-venue-map-failed-full.png) | 지도를 열지 못했을 때 | 팀장 | 오류 |
| 06-52 | 구장 지도 · 목록에서 고름 | [06-match_52-venue-map-selected.png](screens/06-match_52-venue-map-selected.png) · [전체 길이](screens/06-match_52-venue-map-selected-full.png) | 지도 화면에서 목록의 구장 누르기 | 팀장 | 선택함(지도는 불러오지 못함) |
| 06-53 | 구장 예약 기록 | [06-match_53-booking-new.png](screens/06-match_53-booking-new.png) | 경기 관리 > '구장 예약 기록' | 팀장 | 기록 전 |
| 06-54 | 구장 예약 기록 · 기록 있음 | [06-match_54-booking-recorded.png](screens/06-match_54-booking-recorded.png) | 경기 관리 > '구장 예약 기록' | 팀장 | 기록 있음 |
| 06-55 | 구장 예약 기록 · 구장 고르기 전 | [06-match_55-booking-no-venue.png](screens/06-match_55-booking-no-venue.png) · [전체 길이](screens/06-match_55-booking-no-venue-full.png) | 장소 미정인 경기의 예약 기록 | 팀장 | 장소 미정 |
| 06-56 | 구장 예약 기록 · 링크 오류 | [06-match_56-booking-bad-link.png](screens/06-match_56-booking-bad-link.png) | 잘못된 예약 링크 입력 | 팀장 | 입력 오류 |

### 07. 정산 (45장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 07-01 | 정산 · 이번 경기 | [07-settlement_01-costs.png](screens/07-settlement_01-costs.png) | 정산 탭 | 팀장 | 정산 진행 중 |
| 07-02 | 정산 · 이번 경기(경기 전) | [07-settlement_02-costs-expected.png](screens/07-settlement_02-costs-expected.png) | 끝난 경기의 정산이 없을 때 정산 탭 | 팀장 | 예상 비용 |
| 07-03 | 정산 · 이번 경기(구장비 없음) | [07-settlement_03-costs-no-fee.png](screens/07-settlement_03-costs-no-fee.png) | 구장비를 적지 않은 경기 | 팀장 | 구장비 없음 |
| 07-04 | 정산 · 이번 경기(정산 전) | [07-settlement_04-costs-pending.png](screens/07-settlement_04-costs-pending.png) | 끝난 경기의 정산을 아직 만들지 않았을 때 | 팀장 | 정산 전 |
| 07-05 | 정산 · 내역 | [07-settlement_05-costs-history.png](screens/07-settlement_05-costs-history.png) | 정산 탭 > '내역' | 팀장 | 기본 |
| 07-06 | 납부 현황 · 확인 대기 | [07-settlement_06-status-marked.png](screens/07-settlement_06-status-marked.png) | 정산 탭 > '입금 확인하기' | 팀장 | 확인 대기 |
| 07-07 | 납부 현황 · 미납 | [07-settlement_07-status-unpaid.png](screens/07-settlement_07-status-unpaid.png) | '미납' 칸 | 팀장 | 미납 |
| 07-08 | 납부 현황 · 완료 | [07-settlement_08-status-paid.png](screens/07-settlement_08-status-paid.png) · [전체 길이](screens/07-settlement_08-status-paid-full.png) | '완료' 칸 | 팀장 | 완료 |
| 07-09 | 납부 현황 · 모두 납부 | [07-settlement_09-status-all-paid.png](screens/07-settlement_09-status-all-paid.png) · [전체 길이](screens/07-settlement_09-status-all-paid-full.png) | 모두 입금 확인한 뒤 | 팀장 | 모두 납부 |
| 07-10 | 납부 현황 · 알림 보냄 | [07-settlement_10-status-reminded.png](screens/07-settlement_10-status-reminded.png) | '미납 3명에게만 알림 보내기' 뒤 | 팀장 | 완료 |
| 07-11 | 납부 현황 · 나눠떨어지지 않는 금액 | [07-settlement_11-status-surplus.png](screens/07-settlement_11-status-surplus.png) | 10원 단위로 올린 정산 | 팀장 | 올림 금액 있음 |
| 07-12 | 납부 현황 · 진행 중인 정산 둘 | [07-settlement_12-status-two-open.png](screens/07-settlement_12-status-two-open.png) · [전체 길이](screens/07-settlement_12-status-two-open-full.png) | 정산할 경기와 다른 정산이 남아 있을 때 | 팀장 | 여러 건 |
| 07-13 | 정산을 끝낸 직후 | [07-settlement_13-status-done.png](screens/07-settlement_13-status-done.png) | 모두 납부한 뒤 '정산 완료' | 팀장 | 완료 |
| 07-14 | 정산 계좌 | [07-settlement_14-account-sheet.png](screens/07-settlement_14-account-sheet.png) | 납부 현황에서 '정산 계좌' | 팀장 | 시트 |
| 07-15 | 정산 만들기 | [07-settlement_15-form.png](screens/07-settlement_15-form.png) · [전체 길이](screens/07-settlement_15-form-full.png) | 정산 탭 > '정산 만들기' | 팀장 | 구장비 불러옴 |
| 07-16 | 정산 만들기 · 금액 입력 전 | [07-settlement_16-form-no-fee.png](screens/07-settlement_16-form-no-fee.png) | 구장비를 적지 않은 경기 | 팀장 | 입력 전 |
| 07-17 | 정산 만들기 · 계좌 없음 | [07-settlement_17-form-no-account.png](screens/07-settlement_17-form-no-account.png) · [전체 길이](screens/07-settlement_17-form-no-account-full.png) | 입금 계좌를 등록하지 않은 팀 | 팀장 | 계좌 없음 |
| 07-18 | 정산 대상 고르기 | [07-settlement_18-form-targets.png](screens/07-settlement_18-form-targets.png) · [전체 길이](screens/07-settlement_18-form-targets-full.png) | '정산 대상' 누르기 | 팀장 | 시트, 전원 |
| 07-19 | 정산 대상 고르기 · 한 명 뺌 | [07-settlement_19-form-targets-changed.png](screens/07-settlement_19-form-targets-changed.png) · [전체 길이](screens/07-settlement_19-form-targets-changed-full.png) | 이름 눌러 빼기 | 팀장 | 시트, 1명 뺌 |
| 07-20 | 정산 만들기 · 한 명 뺀 뒤 | [07-settlement_20-form-exempt.png](screens/07-settlement_20-form-exempt.png) · [전체 길이](screens/07-settlement_20-form-exempt-full.png) | '9명으로 나누기' | 팀장 | 1명 뺌 |
| 07-21 | 정산할 경기 고르기 | [07-settlement_21-form-choose-match.png](screens/07-settlement_21-form-choose-match.png) | 정산할 경기가 둘 이상일 때 '다른 경기' | 팀장 | 시트 |
| 07-22 | 정산을 만든 직후 | [07-settlement_22-form-created.png](screens/07-settlement_22-form-created.png) | '정산 요청하기' 성공 | 팀장 | 완료 |
| 07-23 | 계좌 등록 | [07-settlement_23-bank-account-empty.png](screens/07-settlement_23-bank-account-empty.png) | 팀 설정 > '입금 계좌' | 팀장 | 입력 전 |
| 07-24 | 계좌 등록 · 등록된 계좌 | [07-settlement_24-bank-account-filled.png](screens/07-settlement_24-bank-account-filled.png) | 팀 설정 > '입금 계좌' | 팀장 | 기존 값 |
| 07-25 | 은행 선택 | [07-settlement_25-bank-sheet.png](screens/07-settlement_25-bank-sheet.png) · [전체 길이](screens/07-settlement_25-bank-sheet-full.png) | 계좌 등록에서 '은행 고르기' | 팀장 | 시트 |
| 07-26 | 은행 선택 · 직접 입력 | [07-settlement_26-bank-sheet-custom.png](screens/07-settlement_26-bank-sheet-custom.png) | 목록에 없는 이름 검색 | 팀장 | 시트, 직접 입력 |
| 07-27 | 내 정산 · 입금 전 | [07-settlement_27-my-unpaid.png](screens/07-settlement_27-my-unpaid.png) | 정산 탭 | 팀원 | 입금 전 |
| 07-28 | 송금 방법 | [07-settlement_28-my-send.png](screens/07-settlement_28-my-send.png) | '송금 방법 보기' | 팀원 | 시트 |
| 07-29 | 송금 방법 · 계좌 복사함 | [07-settlement_29-my-send-copied.png](screens/07-settlement_29-my-send-copied.png) | '계좌번호 복사' | 팀원 | 시트, 복사함 |
| 07-30 | 송금 방법 · 알리지 못함 | [07-settlement_30-my-send-failed.png](screens/07-settlement_30-my-send-failed.png) | '송금했어요' 저장 실패 | 팀원 | 시트, 오류 |
| 07-31 | 내 정산 · 확인 대기 | [07-settlement_31-my-marked.png](screens/07-settlement_31-my-marked.png) | '송금했어요'를 누른 뒤 | 팀원 | 확인 대기 |
| 07-32 | 내 정산 · 납부 완료 | [07-settlement_32-my-paid.png](screens/07-settlement_32-my-paid.png) | 팀장이 입금을 확인한 뒤 | 팀원 | 납부 완료 |
| 07-33 | 내 정산 · 낼 금액 없음 | [07-settlement_33-my-none-due.png](screens/07-settlement_33-my-none-due.png) | 정산 대상에서 빠졌을 때 | 팀원 | 대상 아님 |
| 07-34 | 내 정산 · 입금 계좌 없음 | [07-settlement_34-my-no-account.png](screens/07-settlement_34-my-no-account.png) | 팀장이 계좌를 적지 않은 정산 | 팀원 | 계좌 없음 |
| 07-35 | 정산 계좌 | [07-settlement_35-my-account.png](screens/07-settlement_35-my-account.png) | 내 정산에서 '입금 계좌' | 팀원 | 시트 |
| 07-36 | 지난 정산 | [07-settlement_36-past.png](screens/07-settlement_36-past.png) | '지난 내역' | 팀장 | 기본 |

### 08. 팀 (51장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 08-01 | 팀 관리 | [08-team_01-club.png](screens/08-team_01-club.png) | 팀 탭 | 팀장 | 기본 |
| 08-02 | 팀 정보 | [08-team_02-team-info.png](screens/08-team_02-team-info.png) · [전체 길이](screens/08-team_02-team-info-full.png) | 팀 관리 > '팀 정보' | 팀장 | 기본 |
| 08-03 | 우리 팀 | [08-team_03-team-home-member.png](screens/08-team_03-team-home-member.png) | 팀 탭 | 팀원 | 기본 |
| 08-04 | 팀 정보 · 멤버 검색 | [08-team_04-team-info-search.png](screens/08-team_04-team-info-search.png) | 이름 검색 | 팀장 | 결과 있음 |
| 08-05 | 팀 정보 · 멤버 검색 결과 없음 | [08-team_05-team-info-search-none.png](screens/08-team_05-team-info-search-none.png) | 없는 이름 검색 | 팀장 | 결과 없음 |
| 08-06 | 팀 정보 · 나 혼자 | [08-team_06-team-info-alone.png](screens/08-team_06-team-info-alone.png) | 팀원이 아직 없을 때 | 팀장 | 멤버 1명 |
| 08-07 | 팀원 초대 | [08-team_07-invite.png](screens/08-team_07-invite.png) | '초대하기' 또는 '팀원 초대' | 팀장 | 시트 |
| 08-08 | 팀원 초대 · 코드 복사함 | [08-team_08-invite-copied.png](screens/08-team_08-invite-copied.png) | '코드 복사' | 팀장 | 시트, 복사함 |
| 08-09 | 멤버 관리 | [08-team_09-members-admin.png](screens/08-team_09-members-admin.png) · [전체 길이](screens/08-team_09-members-admin-full.png) | 팀 관리 > '팀원 관리' | 팀장 | 기본 |
| 08-10 | 팀 멤버 | [08-team_10-members-member.png](screens/08-team_10-members-member.png) · [전체 길이](screens/08-team_10-members-member-full.png) | 우리 팀 > '전체 보기' | 팀원 | 기본 |
| 08-11 | 멤버 검색 | [08-team_11-members-search.png](screens/08-team_11-members-search.png) | 이름 검색 | 팀장 | 결과 있음 |
| 08-12 | 멤버 검색 · 결과 없음 | [08-team_12-members-search-none.png](screens/08-team_12-members-search-none.png) | 없는 이름 검색 | 팀장 | 결과 없음 |
| 08-13 | 멤버 정보와 관리 | [08-team_13-member-sheet-admin.png](screens/08-team_13-member-sheet-admin.png) | 멤버 이름 누르기 | 팀장 | 시트, 실력 정함 |
| 08-14 | 멤버 정보 · 나 | [08-team_14-member-sheet-self.png](screens/08-team_14-member-sheet-self.png) | 내 이름 누르기 | 팀장 | 시트, 나 |
| 08-15 | 멤버 정보 · 다른 팀장 | [08-team_15-member-sheet-other-admin.png](screens/08-team_15-member-sheet-other-admin.png) | 다른 팀장 이름 누르기 | 팀장 | 시트, 팀장 |
| 08-16 | 멤버 정보 | [08-team_16-member-sheet-member.png](screens/08-team_16-member-sheet-member.png) | 멤버 이름 누르기 | 팀원 | 시트 |
| 08-17 | 멤버 정보 · 내보낼 수 없음 | [08-team_17-member-sheet-owes.png](screens/08-team_17-member-sheet-owes.png) | 끝나지 않은 정산이 있는 멤버에게 '팀에서 내보내기' | 팀장 | 시트, 안내 문구 |
| 08-18 | 팀 설정 | [08-team_18-settings.png](screens/08-team_18-settings.png) | 팀 관리의 톱니바퀴 | 팀장 | 기본 |
| 08-19 | 팀 설정을 저장한 직후 | [08-team_19-settings-saved.png](screens/08-team_19-settings-saved.png) | 이름을 바꾸고 '변경 사항 저장' | 팀장 | 완료 |
| 08-20 | 정기 경기 | [08-team_20-regular-match.png](screens/08-team_20-regular-match.png) | 팀 설정 > '정기 경기' | 팀장 | 시트, 요일 정함 |
| 08-21 | 정기 경기 · 정하기 전 | [08-team_21-regular-match-empty.png](screens/08-team_21-regular-match-empty.png) | 팀 설정 > '정기 경기' | 팀장 | 시트, 정하기 전 |
| 08-22 | 정기 경기 · 시간 빈칸 안내 | [08-team_22-regular-match-required.png](screens/08-team_22-regular-match-required.png) | 요일만 고르고 '이대로 정하기' | 팀장 | 시트, 입력 오류 |
| 08-23 | 정기 경기 · 시작 시간 고르기 | [08-team_23-regular-match-time.png](screens/08-team_23-regular-match-time.png) | 정기 경기에서 '시작 시간' | 팀장 | 시트 |
| 08-24 | 활동 지역 찾기 | [08-team_24-region.png](screens/08-team_24-region.png) | 팀 설정 > '지역 찾기' | 팀장 | 검색 전 |
| 08-25 | 활동 지역 찾기 · 검색 결과 | [08-team_25-region-results.png](screens/08-team_25-region-results.png) | 지역 이름 검색 | 팀장 | 결과 있음 |
| 08-26 | 활동 지역 찾기 · 결과 없음 | [08-team_26-region-none.png](screens/08-team_26-region-none.png) | 없는 지역 검색 | 팀장 | 결과 없음 |
| 08-27 | 팀원 모집 | [08-team_27-hiring.png](screens/08-team_27-hiring.png) | 팀 관리 > '팀원 모집' | 팀장 | 입력 전 |
| 08-28 | 팀원 모집 · 입력 후 | [08-team_28-hiring-filled.png](screens/08-team_28-hiring-filled.png) | 제목과 소개 입력, 초대 링크 켜기 | 팀장 | 입력 후 |
| 08-29 | 팀원 모집 · 빈칸 안내 | [08-team_29-hiring-required.png](screens/08-team_29-hiring-required.png) · [전체 길이](screens/08-team_29-hiring-required-full.png) | 제목 없이 '모집 글 보내기'(공유 창은 열리지 않음) | 팀장 | 입력 오류 |
| 08-30 | 공지사항 | [08-team_30-notices-admin.png](screens/08-team_30-notices-admin.png) | 홈의 '공지' | 팀장 | 기본 |
| 08-31 | 공지사항 | [08-team_31-notices-member.png](screens/08-team_31-notices-member.png) | 홈의 '공지' | 팀원 | 기본 |
| 08-32 | 공지 상세 | [08-team_32-notice-admin.png](screens/08-team_32-notice-admin.png) | 공지 누르기 | 팀장 | 고정 공지 |
| 08-33 | 공지 상세 | [08-team_33-notice-member.png](screens/08-team_33-notice-member.png) | 공지 누르기 | 팀원 | 일반 공지 |
| 08-34 | 공지 작성 | [08-team_34-notice-write.png](screens/08-team_34-notice-write.png) | 공지사항 > '작성' | 팀장 | 시트, 입력 전 |
| 08-35 | 공지 작성 · 입력 후 | [08-team_35-notice-write-filled.png](screens/08-team_35-notice-write-filled.png) | 제목과 내용 입력 | 팀장 | 시트, 입력 후 |
| 08-36 | 공지 작성 · 빈칸 안내 | [08-team_36-notice-write-required.png](screens/08-team_36-notice-write-required.png) | 비운 채 '공지 등록' | 팀장 | 시트, 입력 오류 |
| 08-37 | 공지 수정 | [08-team_37-notice-edit.png](screens/08-team_37-notice-edit.png) | 공지 상세의 연필 버튼 | 팀장 | 시트, 기존 값 |
| 08-38 | 팀 투표 만들기 | [08-team_38-poll-write.png](screens/08-team_38-poll-write.png) | 공지사항 > '투표 만들기' | 팀장 | 시트, 입력 전 |
| 08-39 | 팀 투표 만들기 · 입력 후 | [08-team_39-poll-write-filled.png](screens/08-team_39-poll-write-filled.png) · [전체 길이](screens/08-team_39-poll-write-filled-full.png) | 질문과 선택지 셋 입력, 마감 정하기 | 팀장 | 시트, 입력 후 |
| 08-40 | 투표 마감 고르기 | [08-team_40-poll-write-deadline.png](screens/08-team_40-poll-write-deadline.png) | 투표 만들기에서 '직접 설정' | 팀장 | 시트 |
| 08-41 | 팀 투표 만들기 · 빈칸 안내 | [08-team_41-poll-write-required.png](screens/08-team_41-poll-write-required.png) | 비운 채 '투표 만들기' | 팀장 | 시트, 입력 오류 |
| 08-42 | 팀 투표 | [08-team_42-poll-admin.png](screens/08-team_42-poll-admin.png) | 공지사항에서 투표 누르기 | 팀장 | 시트, 투표 전 |
| 08-43 | 팀 투표 · 고름 | [08-team_43-poll-member.png](screens/08-team_43-poll-member.png) | 선택지 누르기 | 팀원 | 시트, 선택함 |
| 08-44 | 팀 투표 · 투표함 | [08-team_44-poll-voted.png](screens/08-team_44-poll-voted.png) | '투표 완료' 뒤 다시 열기 | 팀원 | 시트, 투표 후 |
| 08-45 | 팀 투표 · 마감 | [08-team_45-poll-closed.png](screens/08-team_45-poll-closed.png) | 마감이 지난 투표 누르기 | 팀원 | 시트, 마감 |
| 08-46 | 투표를 밀어서 지운 직후 | [08-team_46-poll-deleted-undo.png](screens/08-team_46-poll-deleted-undo.png) | 투표 줄을 왼쪽으로 밀기 | 팀장 | 되돌리기 안내 |

### 09. 내 정보와 설정 (20장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 09-01 | 내 정보 | [09-profile_01-profile-admin.png](screens/09-profile_01-profile-admin.png) | 내 정보 탭 | 팀장 | 기본 |
| 09-02 | 내 정보 | [09-profile_02-profile-member.png](screens/09-profile_02-profile-member.png) | 내 정보 탭 | 팀원 | 기본 |
| 09-03 | 마이페이지 | [09-profile_03-mypage-admin.png](screens/09-profile_03-mypage-admin.png) | 내 정보 > '프로필과 팀 설정' | 팀장 | 기본 |
| 09-04 | 마이페이지 | [09-profile_04-mypage-member.png](screens/09-profile_04-mypage-member.png) | 내 정보 > '프로필과 팀 설정' | 팀원 | 기본 |
| 09-05 | 내 팀 고르기 | [09-profile_05-my-teams.png](screens/09-profile_05-my-teams.png) | 마이페이지 > '내 팀' | 팀장 | 시트 |
| 09-06 | 팀을 바꾼 직후 | [09-profile_06-team-switched.png](screens/09-profile_06-team-switched.png) | 내 팀에서 다른 팀 누르기 | 팀원 | 안내 문구 |
| 09-07 | 기록 · 통계 | [09-profile_07-records.png](screens/09-profile_07-records.png) | 내 정보 > '기록 · 통계' | 팀장 | 기본 |
| 09-08 | 설정 | [09-profile_08-settings-admin.png](screens/09-profile_08-settings-admin.png) | 내 정보의 톱니바퀴 | 팀장 | 기본 |
| 09-09 | 설정 | [09-profile_09-settings-member.png](screens/09-profile_09-settings-member.png) | 내 정보의 톱니바퀴 | 팀원 | 기본(어느 팀에서도 팀장이 아님) |
| 09-10 | 설정 · 알림 꺼짐 | [09-profile_10-settings-permission-off.png](screens/09-profile_10-settings-permission-off.png) | 기기에서 알림을 끈 상태 | 팀장 | 알림 꺼짐 |
| 09-11 | 설정 · 이용약관 | [09-profile_11-settings-tos.png](screens/09-profile_11-settings-tos.png) · [전체 길이](screens/09-profile_11-settings-tos-full.png) | 설정 > '이용약관' | 팀장 | 시트 |
| 09-12 | 설정 · 개인정보처리방침 | [09-profile_12-settings-privacy.png](screens/09-profile_12-settings-privacy.png) · [전체 길이](screens/09-profile_12-settings-privacy-full.png) | 설정 > '개인정보처리방침' | 팀장 | 시트 |
| 09-13 | 회원 탈퇴 확인 | [09-profile_13-delete-account-handover.png](screens/09-profile_13-delete-account-handover.png) | 설정 > '회원 탈퇴' | 팀장 | 시트, 다른 팀장에게 넘어감 |
| 09-14 | 회원 탈퇴 확인 | [09-profile_14-delete-account-mixed.png](screens/09-profile_14-delete-account-mixed.png) | 설정 > '회원 탈퇴' | 팀장 | 시트, 삭제되는 팀과 남는 팀 |
| 09-15 | 회원 탈퇴 확인 | [09-profile_15-delete-account-alone.png](screens/09-profile_15-delete-account-alone.png) | 설정 > '회원 탈퇴' | 팀장 | 시트, 나 혼자인 팀 |
| 09-16 | 회원 탈퇴 확인 | [09-profile_16-delete-account-member.png](screens/09-profile_16-delete-account-member.png) | 설정 > '회원 탈퇴' | 팀원 | 시트, 팀은 그대로 |
| 09-17 | 알림 | [09-profile_17-notifications.png](screens/09-profile_17-notifications.png) | 홈의 종 버튼 | 팀장 | 안 읽은 알림 있음 |
| 09-18 | 알림 · 모두 읽음 | [09-profile_18-notifications-read.png](screens/09-profile_18-notifications-read.png) | '모두 읽음' | 팀장 | 모두 읽음 |

### 10. 매치데이(시작 전과 종료 후) (43장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 10-01 | 매치데이 · 경기 없는 날 | [10-matchday_01-no-match-admin.png](screens/10-matchday_01-no-match-admin.png) | 홈의 '매치데이' | 팀장 | 경기 없는 날 |
| 10-02 | 매치데이 · 경기 없는 날 | [10-matchday_02-no-match-member.png](screens/10-matchday_02-no-match-member.png) | 홈의 '매치데이' | 팀원 | 경기 없는 날 |
| 10-03 | 매치데이 · 전날, 팀 나누기 전 | [10-matchday_03-eve-unsplit.png](screens/10-matchday_03-eve-unsplit.png) | 경기 전날 매치데이 | 팀장 | 편성 전 |
| 10-04 | 매치데이 · 전날, 팀 나눔 | [10-matchday_04-eve-split-admin.png](screens/10-matchday_04-eve-split-admin.png) | '팀 나누기' 뒤 | 팀장 | 편성 후 |
| 10-05 | 매치데이 · 전날, 팀 나눔 | [10-matchday_05-eve-split-member.png](screens/10-matchday_05-eve-split-member.png) | 경기 전날 매치데이 | 팀원 | 편성 후 |
| 10-06 | 매치데이 · 전날, 팀 나누기 전 | [10-matchday_06-eve-unsplit-member.png](screens/10-matchday_06-eve-unsplit-member.png) | 경기 전날 매치데이 | 팀원 | 편성 전 |
| 10-07 | 매치데이 · 선수 고름 | [10-matchday_07-eve-player-picked.png](screens/10-matchday_07-eve-player-picked.png) · [전체 길이](screens/10-matchday_07-eve-player-picked-full.png) | 편성에서 선수 누르기 | 팀장 | 선수 고름 |
| 10-08 | 매치데이 · 세 팀 편성 | [10-matchday_08-eve-three-teams.png](screens/10-matchday_08-eve-three-teams.png) | '팀 추가' 뒤 | 팀장 | 세 팀 |
| 10-09 | 매치데이 · 인원이 많은 편성 | [10-matchday_09-eve-many.png](screens/10-matchday_09-eve-many.png) · [전체 길이](screens/10-matchday_09-eve-many-full.png) | 참석자가 많은 경기의 전날 매치데이 | 팀장 | 편성 후, 16명 |
| 10-10 | 매치데이 · 전날, 대외전 | [10-matchday_10-eve-external.png](screens/10-matchday_10-eve-external.png) | 대외전 전날 매치데이 | 팀장 | 대외전 |
| 10-11 | 매치데이 · 당일 시작 전 | [10-matchday_11-dday-member.png](screens/10-matchday_11-dday-member.png) · [전체 길이](screens/10-matchday_11-dday-member-full.png) | 경기 당일 시작 전 매치데이 | 팀원 | 시작 전 |
| 10-12 | 경기 결과 | [10-matchday_12-result-admin.png](screens/10-matchday_12-result-admin.png) · [전체 길이](screens/10-matchday_12-result-admin-full.png) | 경기를 끝낸 뒤 매치데이 | 팀장 | 종료 후 |
| 10-13 | 경기 결과 | [10-matchday_13-result-member.png](screens/10-matchday_13-result-member.png) · [전체 길이](screens/10-matchday_13-result-member-full.png) | 경기를 끝낸 뒤 매치데이 | 팀원 | 종료 후, MVP 고르기 전 |
| 10-14 | 경기 결과 · MVP 고름 | [10-matchday_14-result-voted.png](screens/10-matchday_14-result-voted.png) · [전체 길이](screens/10-matchday_14-result-voted-full.png) | MVP를 고른 뒤 | 팀원 | 종료 후, MVP 고름 |
| 10-15 | 오늘의 MVP 선택 | [10-matchday_15-result-mvp.png](screens/10-matchday_15-result-mvp.png) | 경기 결과에서 '선택하기' | 팀원 | 시트 |
| 10-16 | 경기 결과 · 기록 없음 | [10-matchday_16-result-no-record.png](screens/10-matchday_16-result-no-record.png) · [전체 길이](screens/10-matchday_16-result-no-record-full.png) | 점수를 적지 않고 끝낸 경기 | 팀장 | 기록 없음 |
| 10-17 | 경기 결과 · 대외전 | [10-matchday_17-result-external.png](screens/10-matchday_17-result-external.png) · [전체 길이](screens/10-matchday_17-result-external-full.png) | 대외전을 끝낸 뒤 | 팀장 | 종료 후 |
| 10-18 | 경기 결과 · 자동 종료 | [10-matchday_18-result-auto-admin.png](screens/10-matchday_18-result-auto-admin.png) · [전체 길이](screens/10-matchday_18-result-auto-admin-full.png) | 시작 4시간 뒤까지 끝내지 않았을 때 | 팀장 | 자동 종료, 확정 전 |
| 10-19 | 경기 결과 · 자동 종료 | [10-matchday_19-result-auto-member.png](screens/10-matchday_19-result-auto-member.png) · [전체 길이](screens/10-matchday_19-result-auto-member-full.png) | 시작 4시간 뒤까지 끝내지 않았을 때 | 팀원 | 자동 종료 |
| 10-20 | 경기를 종료할까요? | [10-matchday_20-result-confirm.png](screens/10-matchday_20-result-confirm.png) | 자동 종료된 경기에서 '결과 확정하기' | 팀장 | 시트 |
| 10-21 | 점수 수정 | [10-matchday_21-score-fix.png](screens/10-matchday_21-score-fix.png) · [전체 길이](screens/10-matchday_21-score-fix-full.png) | 경기 결과 > '점수 수정' | 팀장 | 종료 후 |
| 10-22 | 득점 기록 · 득점자 | [10-matchday_22-score-fix-goal.png](screens/10-matchday_22-score-fix-goal.png) | 점수 수정 > '득점' | 팀장 | 시트, 득점자 고르기 |
| 10-23 | 득점 기록 · 도움 | [10-matchday_23-score-fix-assist.png](screens/10-matchday_23-score-fix-assist.png) | 득점자를 누른 뒤 | 팀장 | 시트, 도움 고르기 |
| 10-24 | 득점 기록 · 상대 팀 | [10-matchday_24-score-fix-opponent.png](screens/10-matchday_24-score-fix-opponent.png) | 대외전 점수 수정 > 상대 '득점' | 팀장 | 시트, 상대 득점 |
| 10-25 | 경기 결과 · 기록 올리는 중 | [10-matchday_25-result-waiting.png](screens/10-matchday_25-result-waiting.png) · [전체 길이](screens/10-matchday_25-result-waiting-full.png) | 연결이 끊겨 기록이 기기에만 있을 때 | 팀장 | 안내 문구 |
| 10-26 | 경기 결과 · 기록을 불러오지 못함 | [10-matchday_26-result-load-error.png](screens/10-matchday_26-result-load-error.png) · [전체 길이](screens/10-matchday_26-result-load-error-full.png) | 연결이 좋지 않아 기록을 불러오지 못했을 때 | 팀장 | 오류 |
| 10-27 | 경기 결과 · 정산 있음 | [10-matchday_27-result-settled.png](screens/10-matchday_27-result-settled.png) · [전체 길이](screens/10-matchday_27-result-settled-full.png) | 이 경기의 정산을 만든 뒤 | 팀장 | 종료 후, 정산 있음 |
| 10-28 | 경기 결과 · 올리지 못한 기록 | [10-matchday_28-result-unsent.png](screens/10-matchday_28-result-unsent.png) · [전체 길이](screens/10-matchday_28-result-unsent-full.png) | 서버가 받지 않은 기록이 기기에 남아 있을 때 | 팀장 | 안내 문구 |

### 11. 로딩, 빈 화면, 오류, 오프라인 (85장)

| 번호 | 화면 | 파일 | 들어가는 방법 | 역할 | 상태 |
| --- | --- | --- | --- | --- | --- |
| 11-01 | 홈 · 불러오는 중 | [11-states_01-home-loading.png](screens/11-states_01-home-loading.png) | 홈을 처음 여는 동안 | 팀장 | 로딩 |
| 11-02 | 홈 · 첫 경기 만들기 | [11-states_02-home-empty-admin.png](screens/11-states_02-home-empty-admin.png) | 경기를 한 번도 만들지 않은 팀 | 팀장 | 빈 화면 |
| 11-03 | 홈 · 잡힌 경기 없음 | [11-states_03-home-empty-member.png](screens/11-states_03-home-empty-member.png) | 경기가 없는 팀 | 팀원 | 빈 화면 |
| 11-04 | 홈 · 다음 경기 없음 | [11-states_04-home-empty-after-games.png](screens/11-states_04-home-empty-after-games.png) | 지난 경기만 있을 때 | 팀장 | 빈 화면 |
| 11-05 | 홈 · 불러오지 못함 | [11-states_05-home-error.png](screens/11-states_05-home-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-06 | 홈 · 오프라인 | [11-states_06-home-offline.png](screens/11-states_06-home-offline.png) | 인터넷이 끊긴 채 홈 | 팀장 | 오프라인, 저장된 일정 있음 |
| 11-07 | 홈 · 오프라인 | [11-states_07-home-offline-empty.png](screens/11-states_07-home-offline-empty.png) | 저장된 일정 없이 인터넷이 끊김 | 팀장 | 오프라인, 저장된 일정 없음 |
| 11-08 | 전체 오류 | [11-states_08-connection-error.png](screens/11-states_08-connection-error.png) | 앱을 열었는데 서버에 닿지 않을 때 | 팀장 | 오류 |
| 11-09 | 전체 오류 · 저장된 일정 없음 | [11-states_09-connection-error-no-saved.png](screens/11-states_09-connection-error-no-saved.png) | 저장된 일정 없이 서버에 닿지 않을 때 | 팀장 | 오류 |
| 11-10 | 전체 오류 · 로그인 정보를 열지 못함 | [11-states_10-login-info-locked.png](screens/11-states_10-login-info-locked.png) | 기기에 저장된 로그인을 열지 못했을 때 | 팀장 | 오류 |
| 11-11 | 저장된 일정 | [11-states_11-saved-schedule.png](screens/11-states_11-saved-schedule.png) | 전체 오류에서 '저장된 일정 보기' | 팀장 | 오프라인 |
| 11-12 | 경기 · 불러오는 중 | [11-states_12-match-list-loading.png](screens/11-states_12-match-list-loading.png) | 경기 탭을 처음 여는 동안 | 팀장 | 로딩 |
| 11-13 | 경기 · 예정된 경기 없음 | [11-states_13-match-list-empty-admin.png](screens/11-states_13-match-list-empty-admin.png) | 경기가 없을 때 경기 탭 | 팀장 | 빈 화면 |
| 11-14 | 경기 · 예정된 경기 없음 | [11-states_14-match-list-empty-member.png](screens/11-states_14-match-list-empty-member.png) | 경기가 없을 때 경기 탭 | 팀원 | 빈 화면 |
| 11-15 | 경기 · 내 참여 없음 | [11-states_15-match-list-mine-empty.png](screens/11-states_15-match-list-mine-empty.png) | 참석한 경기가 없을 때 '내 참여' | 팀원 | 빈 화면 |
| 11-16 | 경기 · 불러오지 못함 | [11-states_16-match-list-error.png](screens/11-states_16-match-list-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-17 | 월간 일정 · 불러오는 중 | [11-states_17-calendar-loading.png](screens/11-states_17-calendar-loading.png) | 일정을 처음 여는 동안 | 팀장 | 로딩 |
| 11-18 | 월간 일정 · 불러오지 못함 | [11-states_18-calendar-error.png](screens/11-states_18-calendar-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-19 | 경기 상세 · 찾을 수 없음 | [11-states_19-match-not-found.png](screens/11-states_19-match-not-found.png) | 보고 있던 경기가 취소됐을 때 | 팀원 | 오류 |
| 11-20 | 참석 현황 · 찾을 수 없음 | [11-states_20-roster-not-found.png](screens/11-states_20-roster-not-found.png) | 보고 있던 경기가 취소됐을 때 | 팀원 | 오류 |
| 11-21 | 경기 수정 · 찾을 수 없음 | [11-states_21-match-edit-not-found.png](screens/11-states_21-match-edit-not-found.png) | 고치던 경기가 취소됐을 때 | 팀장 | 오류 |
| 11-22 | 경기 만들기 · 권한 없음 | [11-states_22-match-form-no-permission.png](screens/11-states_22-match-form-no-permission.png) | 화면을 연 사이 팀장이 아니게 됐을 때 | 팀원 | 오류 |
| 11-23 | 구장 예약 기록 · 불러오는 중 | [11-states_23-booking-loading.png](screens/11-states_23-booking-loading.png) | 예약 기록을 여는 동안 | 팀장 | 로딩 |
| 11-24 | 구장 예약 기록 · 불러오지 못함 | [11-states_24-booking-error.png](screens/11-states_24-booking-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-25 | 구장 예약 기록 · 찾을 수 없음 | [11-states_25-booking-not-found.png](screens/11-states_25-booking-not-found.png) | 보고 있던 경기가 취소됐을 때 | 팀장 | 오류 |
| 11-26 | 정산 · 불러오는 중 | [11-states_26-costs-loading.png](screens/11-states_26-costs-loading.png) | 정산 탭을 처음 여는 동안 | 팀장 | 로딩 |
| 11-27 | 정산 · 비용을 볼 경기 없음 | [11-states_27-costs-empty.png](screens/11-states_27-costs-empty.png) | 경기가 없는 팀의 정산 탭 | 팀장 | 빈 화면 |
| 11-28 | 정산 · 내역 없음 | [11-states_28-costs-history-empty.png](screens/11-states_28-costs-history-empty.png) | 비용 기록이 없는 팀의 '내역' | 팀장 | 빈 화면 |
| 11-29 | 정산 · 불러오지 못함 | [11-states_29-costs-error.png](screens/11-states_29-costs-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-30 | 내 정산 · 불러오는 중 | [11-states_30-settlement-loading.png](screens/11-states_30-settlement-loading.png) | 정산 탭을 처음 여는 동안 | 팀원 | 로딩 |
| 11-31 | 납부 현황 · 진행 중인 정산 없음 | [11-states_31-settlement-empty-admin.png](screens/11-states_31-settlement-empty-admin.png) | 진행 중인 정산이 없을 때 | 팀장 | 빈 화면 |
| 11-32 | 정산 · 진행 중인 정산 없음 | [11-states_32-settlement-empty-member.png](screens/11-states_32-settlement-empty-member.png) | 진행 중인 정산이 없을 때 정산 탭 | 팀원 | 빈 화면 |
| 11-33 | 내 정산 · 불러오지 못함 | [11-states_33-settlement-error.png](screens/11-states_33-settlement-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀원 | 오류 |
| 11-34 | 납부 현황 · 새 내용을 불러오지 못함 | [11-states_34-settlement-refresh-error.png](screens/11-states_34-settlement-refresh-error.png) · [전체 길이](screens/11-states_34-settlement-refresh-error-full.png) | 보던 내용이 있는데 새로 고침이 실패했을 때 | 팀장 | 오류 |
| 11-35 | 정산 만들기 · 정산할 경기 없음 | [11-states_35-settlement-form-empty.png](screens/11-states_35-settlement-form-empty.png) | 끝난 경기가 없을 때 | 팀장 | 빈 화면 |
| 11-36 | 정산 만들기 · 찾을 수 없음 | [11-states_36-settlement-form-not-found.png](screens/11-states_36-settlement-form-not-found.png) | 고른 경기가 취소됐을 때 | 팀장 | 오류 |
| 11-37 | 정산 만들기 · 불러오지 못함 | [11-states_37-settlement-form-error.png](screens/11-states_37-settlement-form-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-38 | 정산 만들기 · 권한 없음 | [11-states_38-settlement-form-no-permission.png](screens/11-states_38-settlement-form-no-permission.png) | 화면을 연 사이 팀장이 아니게 됐을 때 | 팀원 | 오류 |
| 11-39 | 계좌 등록 · 권한 없음 | [11-states_39-bank-account-no-permission.png](screens/11-states_39-bank-account-no-permission.png) | 화면을 연 사이 팀장이 아니게 됐을 때 | 팀원 | 오류 |
| 11-40 | 지난 정산 · 불러오는 중 | [11-states_40-past-settlements-loading.png](screens/11-states_40-past-settlements-loading.png) | 지난 정산을 처음 여는 동안 | 팀장 | 로딩 |
| 11-41 | 지난 정산 · 없음 | [11-states_41-past-settlements-empty.png](screens/11-states_41-past-settlements-empty.png) | 끝낸 정산이 없을 때 | 팀장 | 빈 화면 |
| 11-42 | 지난 정산 · 불러오지 못함 | [11-states_42-past-settlements-error.png](screens/11-states_42-past-settlements-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-43 | 팀 관리 · 잡힌 경기 없음 | [11-states_43-club-empty.png](screens/11-states_43-club-empty.png) | 경기가 없는 팀의 팀 탭 | 팀장 | 빈 화면 |
| 11-44 | 팀 관리 · 불러오는 중 | [11-states_44-club-loading.png](screens/11-states_44-club-loading.png) | 팀 탭을 처음 여는 동안 | 팀장 | 로딩 |
| 11-45 | 팀 관리 · 일정을 불러오지 못함 | [11-states_45-club-error.png](screens/11-states_45-club-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-46 | 팀 정보 · 불러오는 중 | [11-states_46-team-info-loading.png](screens/11-states_46-team-info-loading.png) | 팀 정보를 처음 여는 동안 | 팀장 | 로딩 |
| 11-47 | 팀 정보 · 불러오지 못함 | [11-states_47-team-info-error.png](screens/11-states_47-team-info-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-48 | 멤버 관리 · 불러오는 중 | [11-states_48-members-loading.png](screens/11-states_48-members-loading.png) | 멤버 관리를 처음 여는 동안 | 팀장 | 로딩 |
| 11-49 | 멤버 관리 · 불러오지 못함 | [11-states_49-members-error.png](screens/11-states_49-members-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-50 | 팀 설정 · 불러오는 중 | [11-states_50-team-settings-loading.png](screens/11-states_50-team-settings-loading.png) | 팀 설정을 여는 동안 | 팀장 | 로딩 |
| 11-51 | 팀 설정 · 불러오지 못함 | [11-states_51-team-settings-error.png](screens/11-states_51-team-settings-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-52 | 팀 설정 · 권한 없음 | [11-states_52-team-settings-no-permission.png](screens/11-states_52-team-settings-no-permission.png) | 화면을 연 사이 팀장이 아니게 됐을 때 | 팀원 | 오류 |
| 11-53 | 활동 지역 찾기 · 찾는 중 | [11-states_53-region-loading.png](screens/11-states_53-region-loading.png) | 검색 직후 | 팀장 | 로딩 |
| 11-54 | 활동 지역 찾기 · 불러오지 못함 | [11-states_54-region-error.png](screens/11-states_54-region-error.png) | 검색 중 연결 실패 | 팀장 | 오류 |
| 11-55 | 활동 지역 찾기 · 권한 없음 | [11-states_55-region-no-permission.png](screens/11-states_55-region-no-permission.png) | 화면을 연 사이 팀장이 아니게 됐을 때 | 팀원 | 오류 |
| 11-56 | 팀원 모집 · 권한 없음 | [11-states_56-hiring-no-permission.png](screens/11-states_56-hiring-no-permission.png) | 화면을 연 사이 팀장이 아니게 됐을 때 | 팀원 | 오류 |
| 11-57 | 공지사항 · 불러오는 중 | [11-states_57-notices-loading.png](screens/11-states_57-notices-loading.png) | 공지사항을 처음 여는 동안 | 팀장 | 로딩 |
| 11-58 | 공지사항 · 없음 | [11-states_58-notices-empty-admin.png](screens/11-states_58-notices-empty-admin.png) | 공지와 투표가 없을 때 | 팀장 | 빈 화면 |
| 11-59 | 공지사항 · 없음 | [11-states_59-notices-empty-member.png](screens/11-states_59-notices-empty-member.png) | 공지와 투표가 없을 때 | 팀원 | 빈 화면 |
| 11-60 | 공지사항 · 불러오지 못함 | [11-states_60-notices-error.png](screens/11-states_60-notices-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-61 | 공지 상세 · 불러오는 중 | [11-states_61-notice-loading.png](screens/11-states_61-notice-loading.png) | 알림이나 링크로 공지를 여는 동안 | 팀원 | 로딩 |
| 11-62 | 공지 상세 · 찾을 수 없음 | [11-states_62-notice-not-found.png](screens/11-states_62-notice-not-found.png) | 지워진 공지를 열었을 때 | 팀원 | 오류 |
| 11-63 | 공지 상세 · 불러오지 못함 | [11-states_63-notice-error.png](screens/11-states_63-notice-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀원 | 오류 |
| 11-64 | 내 정보 · 불러오는 중 | [11-states_64-profile-loading.png](screens/11-states_64-profile-loading.png) | 내 정보 탭을 처음 여는 동안 | 팀장 | 로딩 |
| 11-65 | 내 정보 · 기록을 불러오지 못함 | [11-states_65-profile-error.png](screens/11-states_65-profile-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-66 | 내 정보 · 기록 없음 | [11-states_66-profile-empty.png](screens/11-states_66-profile-empty.png) | 아직 뛴 경기가 없을 때 | 팀원 | 빈 화면 |
| 11-67 | 기록 · 통계 · 불러오는 중 | [11-states_67-records-loading.png](screens/11-states_67-records-loading.png) | 기록을 처음 여는 동안 | 팀장 | 로딩 |
| 11-68 | 기록 · 통계 · 없음 | [11-states_68-records-empty.png](screens/11-states_68-records-empty.png) | 아직 뛴 경기가 없을 때 | 팀원 | 빈 화면 |
| 11-69 | 기록 · 통계 · 불러오지 못함 | [11-states_69-records-error.png](screens/11-states_69-records-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-70 | 기록 · 통계 · 득점 기록 없음 | [11-states_70-records-no-goals.png](screens/11-states_70-records-no-goals.png) | 득점 기록을 볼 수 없을 때 | 팀장 | 빈 화면 |
| 11-71 | 회원 탈퇴 확인 · 불러오지 못함 | [11-states_71-delete-account-error.png](screens/11-states_71-delete-account-error.png) | 팀 상태를 확인하지 못했을 때 | 팀장 | 오류 |
| 11-72 | 알림 없음 | [11-states_72-notice-sheet-empty.png](screens/11-states_72-notice-sheet-empty.png) | 알림이 없을 때 종 버튼 | 팀장 | 빈 화면, 시트 |
| 11-73 | 알림 오류 | [11-states_73-notice-sheet-error.png](screens/11-states_73-notice-sheet-error.png) | 알림을 불러오지 못했을 때 종 버튼 | 팀장 | 오류, 시트 |
| 11-74 | 알림 불러오는 중 | [11-states_74-notice-sheet-loading.png](screens/11-states_74-notice-sheet-loading.png) | 알림을 불러오는 동안 종 버튼 | 팀장 | 로딩, 시트 |
| 11-75 | 알림 화면 · 없음 | [11-states_75-notifications-empty.png](screens/11-states_75-notifications-empty.png) | 알림이 없을 때 홈 팀 소식의 '전체 보기' | 팀장 | 빈 화면 |
| 11-76 | 알림 화면 · 불러오는 중 | [11-states_76-notifications-loading.png](screens/11-states_76-notifications-loading.png) | 홈 팀 소식의 '전체 보기'를 누른 직후 | 팀장 | 로딩 |
| 11-77 | 알림 화면 · 불러오지 못함 | [11-states_77-notifications-error.png](screens/11-states_77-notifications-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-78 | 매치데이 · 불러오는 중 | [11-states_78-matchday-loading.png](screens/11-states_78-matchday-loading.png) | 매치데이를 처음 여는 동안 | 팀장 | 로딩 |
| 11-79 | 매치데이 · 예정된 경기 없음 | [11-states_79-matchday-empty-admin.png](screens/11-states_79-matchday-empty-admin.png) | 경기가 없는 팀의 매치데이 | 팀장 | 빈 화면 |
| 11-80 | 매치데이 · 예정된 경기 없음 | [11-states_80-matchday-empty-member.png](screens/11-states_80-matchday-empty-member.png) | 경기가 없는 팀의 매치데이 | 팀원 | 빈 화면 |
| 11-81 | 매치데이 · 불러오지 못함 | [11-states_81-matchday-error.png](screens/11-states_81-matchday-error.png) | 연결이 좋지 않아 불러오지 못했을 때 | 팀장 | 오류 |
| 11-82 | 매치데이 · 편성을 불러오지 못함 | [11-states_82-matchday-lineup-error.png](screens/11-states_82-matchday-lineup-error.png) · [전체 길이](screens/11-states_82-matchday-lineup-error-full.png) | 경기 전날 편성을 불러오지 못했을 때 | 팀장 | 오류 |
| 11-83 | 저장 실패 안내 | [11-states_83-toast-save-failed.png](screens/11-states_83-toast-save-failed.png) | 공지사항이 아닌 화면의 저장이 실패했을 때(예: 계좌 저장) | 팀장 | 오류, 안내 문구 |

## 찍지 못한 화면

| 화면 | 포함되는 것 | 이유 |
| --- | --- | --- |
| 타이머와 휘슬이 있는 매치데이 화면 | 경기 당일 팀장 화면(당일 편성과 '경기 시작'), 경기 기록, 시간 조정 시트, 당일 '오늘의 팀 편성' 시트, 쿼터 종료 뒤, 기록 복구 시트 | 여는 것만으로 타이머와 휘슬 준비 코드(`AdminDay`의 `useTimer`, `prepareWhistle`)가 붙는다. 실행 금지 대상이라 열지 않았다. |
| 팀원의 경기 진행 중 화면 | 매치데이 탭, 점수와 진행 중 표시 | 시작 전과 종료 후만 찍기로 했다. 홈의 '진행 중인 경기' 줄은 타이머 코드가 없어 찍었다(05-12, 05-13). |
| 서버가 없어 숨긴 화면 | 경기 찾기, 경기 필터, 관심 경기, 공개 경기 상세(참여자·정보·채팅), 참석 확인, 경기 등록, 가입 신청 관리, 공개 경기 검색 결과 없음, 신고·차단 시트, 공개 경기 참여 시트, '내 레벨' 줄과 시트, 경기 레벨 칸 | 출시 설정에서 들어가는 길이 없다. 보이는 화면이 아니다. |
| 휴대폰 기본 확인창 | 회원 탈퇴, 작성 그만두기(공지·투표), 공지 삭제, 투표 삭제, 경기 취소, 재설정 그만두기, 정산 없이 끝내기, 납부 처리, 입금 확인 되돌리기, 모두 입금 확인, 팀장 지정과 팀원 변경, 팀에서 내보내기, 저장하지 않고 나가기, 로그아웃, 기기 기록 지우기, 득점 지우기, 쿼터 종료, 시간 처음부터 | 앱이 그리는 화면이 아니라 휴대폰 운영체제의 창(`Alert.alert`)이다. 웹에서는 브라우저 창으로 바뀌어 화면에 찍히지 않는다. 뒤의 둘은 타이머 화면 안에만 있다. |
| 휴대폰 운영체제의 창 | 알림·위치 권한을 묻는 창, 공유 창, 푸시 알림, 앱을 켤 때 잠깐 나오는 시작 이미지 | 웹에는 없다. 앱 안의 권한 안내 화면은 찍었다(01-09, 01-10). |
| 밖으로 나가는 화면 | 카카오·네이버·Google 로그인 창, 지도 앱, 구장 예약 페이지, 은행 앱 | 실행하지 않기로 한 동작이다. |
| 진짜 카카오 지도 | 구장 지도에서 지도와 핀이 나온 모습, 핀을 누른 모습 | 지도 키와 외부 요청이 필요하다. 불러오는 중과 불러오지 못한 화면만 찍었다(06-50~06-52). |
| 송금 방법 시트의 은행 앱 버튼 | 휴대폰에만 나오는 토스, 카카오뱅크, 국민은행, 신한은행 버튼 | 웹에서는 코드가 버튼을 숨긴다. 07-28~07-30은 버튼이 없는 모습이다. |
| 팀이 없을 때의 일정·정산 탭 | '팀에 가입하면…' 안내 | 코드에는 있지만 팀이 없으면 먼저 '내 팀 시작하기'가 열려 들어갈 수 없다. |
| 이메일 주소 오타 제안 | 이메일 칸 아래 '혹시 … 아닌가요?' 줄 | 실제로 쓰이는 메일 도메인을 넣어야 나온다. 공개 저장소라 넣지 않았다. |

## 90개 화면 표와 대조

[90개 화면 표](https://github.com/vkvkvbvb125-crypto/football-apps/blob/captures/full-app/docs/kickday-kit-full/screens.md)의 모든 줄이다. 숫자는 위 목록의 번호다. 표에 없던 화면과 상태도 위 목록에 함께 넣었다.

| # | 화면 | 결과 |
| --- | --- | --- |
| 1 | 스플래시 | 찍음 · 01-02 |
| 2 | 불러오는 중 | 찍음 · 01-01 |
| 3 | 서비스 소개 | 찍음 · 01-03 |
| 4 | 팀 초대 안내 | 찍음 · 01-04 |
| 5 | 일정 안내 | 찍음 · 01-05 |
| 6 | 팀 편성 안내 | 찍음 · 01-06 |
| 7 | 정산 안내 | 찍음 · 01-07 |
| 8 | 시작 안내 | 찍음 · 01-08 |
| 9 | 권한 안내 | 찍음 · 01-09 |
| 10 | 로그인 | 찍음 · 02-01 |
| 11 | 이메일 로그인 | 찍음 · 02-06 |
| 12 | 간편 로그인 | 찍음 · 02-14 |
| 13 | 회원가입 | 찍음 · 02-17 |
| 14 | 약관 보기 | 찍음 · 02-24 |
| 15 | 비밀번호 찾기 | 찍음 · 02-29 |
| 16 | 비밀번호 재설정 | 찍음 · 02-35 |
| 17 | 팀 시작 | 찍음 · 03-01 |
| 18 | 팀 만들기 | 찍음 · 03-02 |
| 19 | 초대 코드 입력 | 찍음 · 03-12 |
| 20 | 팀장 홈 | 찍음 · 05-01 |
| 21 | 팀원 홈 | 찍음 · 05-02 |
| 22 | 첫 경기 만들기 | 찍음 · 11-02 |
| 23 | 홈 오류 | 찍음 · 11-05 |
| 24 | 홈 로딩 | 찍음 · 11-01 |
| 25 | 참석자 명단 | 찍음 · 06-24 |
| 26 | 투표 완료 | 찍음 · 05-03 |
| 27 | 월간 일정 | 찍음 · 06-04 |
| 28 | 경기 상세 | 찍음 · 06-11 |
| 29 | 경기 관리 메뉴 | 찍음 · 06-22 |
| 30 | 경기 수정 | 찍음 · 06-42 |
| 31 | 구장 예약 기록 | 찍음 · 06-53 |
| 32 | 일정 없음 | 찍음 · 06-07 |
| 33 | 일정 오류 | 찍음 · 11-18 |
| 34 | 경기 만들기 | 찍음 · 06-31 |
| 35 | 직접 마감 설정 | 찍음 · 06-39 |
| 36 | 구장 검색 | 찍음 · 06-43 |
| 37 | 구장 상세 | 찍음 · 06-49 |
| 38 | 경기 전 팀 편성 | 찍음 · 10-04. 전날 편성만 찍음. 당일 편성은 못 찍음(타이머 화면) |
| 39 | 경기 기록 | 못 찍음(타이머 화면) |
| 40 | 경기 종료 | 찍음 · 10-12 |
| 41 | 팀원 경기 화면 | 찍음 · 10-11. 시작 전만 찍음. 진행 중은 못 찍음(시작 전·종료 후만 허용) |
| 42 | 자동 종료 | 찍음 · 10-18 |
| 43 | 기록 복구 | 못 찍음(타이머 화면) |
| 44 | 경기 없는 날 | 찍음 · 10-01 |
| 45 | 팀장 정산 | 찍음 · 07-06 |
| 46 | 팀원 정산 | 찍음 · 07-27 |
| 47 | 지난 정산 | 찍음 · 07-36 |
| 48 | 정산 없음 | 찍음 · 11-31 |
| 49 | 송금 방법 | 찍음 · 07-28 |
| 50 | 정산 만들기 | 찍음 · 07-15 |
| 51 | 계좌 등록 | 찍음 · 07-23 |
| 52 | 은행 선택 | 찍음 · 07-25 |
| 53 | 팀장용 팀 홈 | 찍음 · 08-02 |
| 54 | 팀원용 팀 홈 | 찍음 · 08-03 |
| 55 | 멤버 관리 | 찍음 · 08-09 |
| 56 | 멤버 검색 | 찍음 · 08-11 |
| 57 | 검색 결과 없음 | 찍음 · 08-12 |
| 58 | 공지 목록 | 찍음 · 08-30 |
| 59 | 공지 상세 | 찍음 · 08-32 |
| 60 | 공지 작성 | 찍음 · 08-34 |
| 61 | 투표 만들기 | 찍음 · 08-38 |
| 62 | 활동 지역 검색 | 찍음 · 08-24 |
| 63 | 팀 설정 | 찍음 · 08-18 |
| 64 | 팀 설정 오류 | 찍음 · 11-51 |
| 65 | 마이페이지 | 찍음 · 09-03 |
| 66 | 앱 설정 | 찍음 · 09-08 |
| 67 | 계정 삭제 확인 | 찍음 · 09-13 |
| 68 | 알림 | 찍음 · 09-17 |
| 69 | 알림 없음 | 찍음 · 11-72 |
| 70 | 알림 오류 | 찍음 · 11-73 |
| 71 | 전체 오류 | 찍음 · 11-08 |
| 72 | 오프라인 | 찍음 · 11-11 |
| 73 | 경기 찾기 | 숨겨진 화면(서버 대기) |
| 74 | 경기 필터 | 숨겨진 화면(서버 대기) |
| 75 | 관심 경기 | 숨겨진 화면(서버 대기) |
| 76 | 공개 경기 상세·참여자 | 숨겨진 화면(서버 대기) |
| 77 | 공개 경기 상세·정보 | 숨겨진 화면(서버 대기) |
| 78 | 공개 경기 상세·채팅 | 숨겨진 화면(서버 대기) |
| 79 | 참석 확인 | 숨겨진 화면(서버 대기) |
| 80 | 내 참여 경기 | 찍음 · 06-03 |
| 81 | 경기 등록 | 숨겨진 화면(서버 대기) |
| 82 | 팀 관리 | 찍음 · 08-01 |
| 83 | 팀원 모집 | 찍음 · 08-27 |
| 84 | 가입 신청 관리 | 숨겨진 화면(서버 대기) |
| 85 | 이번 경기 비용 | 찍음 · 07-01 |
| 86 | 비용 내역 | 찍음 · 07-05 |
| 87 | 내 정보 | 찍음 · 09-01 |
| 88 | 검색 결과 없음 | 숨겨진 화면(서버 대기) |
| 89 | 개인 기록 | 찍음 · 09-07 |
| 90 | 참석 후 구장 안내 | 찍음 · 05-14 |
