# 로그인에서 홈으로

기준은 `ef64fa8f`다. 이메일과 간편 로그인 모두 사용자가 요청한 인증이 성공해 세션이 생긴 뒤에만 다음 화면을 그린다. 인증 대기 중에는 기존 화면과 진행 표시가 남는다. 실패와 취소는 그 화면에서 처리한다. 저장된 세션으로 열거나 동작 줄이기가 켜져 있으면 전환을 시작하지 않는다.

## 녹화본

390×844 크기의 실제 앱 화면을 React Native Web 미리보기에서 헤드리스 Chromium으로 녹화했다. 예시 계정으로 이메일, Google, 홈 자료가 1.7초 늦는 이메일 순서다. 외부 요청은 차단했다. 인증과 데이터 응답은 미리보기에서만 모의 처리했다.

| 파일 | 재생 |
| --- | --- |
| [normal.mp4](normal.mp4) | 25fps, 16.92초. 35 + 35 + 71 = 141프레임을 세 번 반복해 423프레임 |
| [slow.mp4](slow.mp4) | 같은 141프레임을 6.25fps로 한 번 재생. 4배 느리게, 22.56초 |
| [frames.png](frames.png) | 위부터 같은 세 경우. 행마다 정상 속도 영상에서 연속 12프레임, 40ms 간격 |

두 영상은 H.264, yuv420p, 무음이다. 중간 프레임은 만들지 않았다. 녹화 당시 전환 시작부터 입력 차단 해제까지 각각 339, 324, 331ms였다. 이때 브라우저에서 수집한 화면 갱신 표본은 각각 22, 20, 22개다. 25fps 영상의 전환 자체는 약 8~9프레임이어서 모든 디스플레이 갱신을 담지는 않는다.

## 조율한 부분

- `Animated.timing` 한 개에 336ms, `Easing.out(Easing.quad)`, 네이티브 드라이버를 쓴다. 로그인 화면은 제자리에서 사라진다. 홈은 처음에 8px 아래에서 기다리다가 글자가 읽히기 시작할 때 탭과 함께 올라와 감속한다. 바탕색은 계속 `bgRoot`다.
- 첫 녹화에서는 인증 직후 버튼이 잠시 원래 문구로 돌아왔고, 로그인 입력칸 사이로 불러오는 중 화면이 보였다. 진행 표시를 유지하고 홈이 선명해지는 시점을 늦췄다. 다시 녹화해 세 경우의 연속 프레임을 대조했다.
- 공 위치 측정과 숨김, 별도 전환용 그림을 제거했다. 버튼과 탭의 모양과 화면 구성은 유지했다. 전환 중에는 터치와 뒤로 가기를 막고 화면 회전이나 앱 이탈 시 종료한다. 완료 콜백이 누락되면 486ms에 정리하도록 했다.
- 홈 자료가 늦으면 기존 로딩 화면으로 전환한다. 로그인 중 마운트된 홈은 이후 카드가 생겨도 따로 올라오지 않는다. 로딩 자리와 실제 내용의 기존 높이 차이는 유지했다. 홈 투어는 전환이 끝난 뒤에만 시작할 수 있다.

## 확인

- 타입 검사 `npx tsc --noEmit` 통과. Android용 `expo export --platform android` 통과. 예시 환경값으로 Hermes 번들을 만들었다.
- `scripts/checks.mjs`와 같은 목록 중 66개를 개별 실행해 모두 통과했다. 휘슬과 경기 타이머 금지 범위를 보수적으로 적용해 `check-whistle.mjs`, `check-timer-clock.ts` 두 개는 제외했다. 마지막 조율 후 인증, 홈 투어, 카카오, 탭 바, 화면 열기, 주 버튼 검사를 다시 통과했다.
- 처음에는 삭제한 공의 도착점을 읽는 기존 검사가 실패했다. 공 좌표 대신 시작 위치, 양쪽 불투명도와 위치의 단조 변화, 입력 차단, 탭 포함 여부, 종료 시간과 중복 요청을 검사하게 바꿨다. 인증 지연과 실패 시 홈 노출, 동작 줄이기 시 첫 프레임, 로그아웃 후 재로그인도 확인한다.
- 움직임 39개를 한 그룹씩 실행해 모두 통과했다. 35개 통과 후 임시 실행 폴더에서 지도 예시 파일을 찾지 못해 중단됐다. 같은 `fake-kakao-sdk.js`를 복사한 뒤 나머지 4개를 재실행해 통과했다. 최종 조율과 인증 시각 검사 추가 뒤 로그인 5개를 별도로 다시 통과했다. 이때 이메일 336ms, Google 332ms, 홈 지연 337ms, 팀 지연 351ms였다.
- Android 에뮬레이터는 백그라운드로 부팅했지만 설치된 앱은 디버깅이 불가능한 릴리스였고 이 브랜치의 예시 번들을 로드하지 못했다. 실제 기기에서의 프레임 속도, Android 물리 뒤로 가기, iOS 가장자리 제스처, 실서비스 로그인은 확인하지 못했다. 뒤로 가기는 미리보기의 이메일 화면에서 돌아온 뒤 다시 로그인하는 경로를 확인했다.

## 변경 파일

- `src/navigation/RootNavigator.tsx`, `src/features/auth/LoginHandoff.tsx`, `src/lib/handoff.ts`에서 로그인 스택과 인증 뒤 스택의 수명 및 전환을 관리한다.
- `src/features/auth/services/authService.ts`, `src/features/auth/screens/EmailLoginScreen.tsx`, `src/features/auth/screens/SocialLoginScreen.tsx`에서 직접 로그인한 경우와 대기 표시를 처리한다.
- `src/features/home/components/MatchHero.tsx`, `src/features/home/screens/HomeScreen.tsx`, `src/components/Appear.tsx`, `src/features/tour/useHomeTour.ts`에서 공의 종전 도착 처리와 중복 움직임을 정리했다.
- `scripts/kickday-preview/start.tsx`, `scripts/kickday-preview/motion.mjs`, `scripts/check-home-tour.mjs`, `scripts/check-kakao-relay.mjs`에서 예시 응답과 검사를 맞췄다.
