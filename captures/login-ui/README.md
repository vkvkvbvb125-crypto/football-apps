# 킥데이 캡처 (390px, 헤드리스 Chromium 웹 빌드)

- 기준 커밋: origin/master `f0b0e8b` (로그인 UI 병합 PR #26)
- 작업 브랜치: `design/login-remove-bubbles` @ `87ba5be` (커밋 범위 `f0b0e8b..87ba5be`)
- 모든 캡처는 헤드리스 Chromium, 390×844, 2배율. CEO 화면·마우스·키보드는 쓰지 않았습니다.

## 캡처 방식 (화면별)
모든 화면은 **목 데이터**로 찍었습니다. 운영 Supabase·실제 계정에는 접속하지 않았습니다.
`127.0.0.1:54399`의 로컬 가짜 Supabase 서버가 응답하고(팀 1개, 팀원 8명, 경기 3개, 공지 2개, 투표 2개, 지난 정산 1건), 앱은 실제 웹 빌드 그대로입니다.
**부품 단위로 떼어 렌더한 캡처는 없습니다.** 모두 앱의 실제 화면 이동(탭·버튼 클릭)으로 찍었습니다.

| 폴더 | 무엇 | 로그인 방식 |
|---|---|---|
| `remove-bubbles/` | 왼쪽 master, 오른쪽 작업 브랜치 | 로그인 전 화면 |
| `master-screens/` | master 기준 주요 화면 | 가짜 서버 세션을 저장소에 넣고 앱 실행 (목 세션) |
| `final/` | 작업 브랜치 최종 상태 전체 세트 | 위와 같음 (목 세션) |
| `events/` | 버튼·이벤트 상태별 + 영상 | 앱의 실제 로그인 화면에 입력해 로그인 (가짜 서버, 실제 로그인 화면 경로) |

## 화면 이름 대응
- 홈 `home` · 일정 `schedule` · 팀 `team`
- 행성 매치데이 `planet-matchday`: 하단 가운데 행성 탭(경기운영)
- 기록: 별도 '기록' 화면은 없습니다. 경기운영의 스코어 `record-score`와 정산 탭 `record-settlement` 두 장으로 대신했습니다.
- 구장 찾기 `venue-finder`: 경기 만들기 → 지도 검색 → 경기 장소 검색 모달 (검색 결과도 목 데이터)
- 그 밖에: `final/`에 로그인·온보딩 포함, 경기 만들기 시트 `create-match-sheet`

## remove-bubbles/ — 로그인 유리 버블 제거
- `login-first-390.png` 첫 화면 · `login-email-390.png` 이메일 폼 펼침 · `login-social-390.png` 간편 로그인 펼침
- 온보딩 버블과 GlassBubbles 컴포넌트는 그대로 두었습니다.

## events/ — 이벤트 상태별
- 로그인 버튼: `btn-1-default` 기본 · `btn-2-pressed` 눌림(0.97) · `btn-3-loading` 진행 중(로그인 중… + 로딩 표시) · `btn-5-failure-shake` 실패 직후 흔들림 · `btn-5-failure` 실패(입력칸 오류색 + 문구) · `btn-4-after-success` 성공 직후 화면
  - 성공 체크(✓)는 웹에서는 세션이 서는 순간 화면이 바뀌어 잡히지 않습니다. 앱(네이티브 페이드 전환)에서만 잠깐 보입니다(미검증).
- `login-button-states.gif` 위 상태를 이은 GIF · `login-and-events.webm` 로그인부터 이벤트까지 헤드리스 녹화
- 1 세그먼트 미끄럼 `ev1-segment-mid/done` · 2 카드 순차 등장 `ev2-stagger-mid/done` · 3 참석 토스트 `ev3-vote-toast` · 4 골 축하 `ev4-goal-pop/label/after`
- 6 뼈대(목록 응답을 멈춰 둠) `ev6-skeleton-home/schedule/team/settlement`
- 7 밀어서 삭제 `ev7-swipe-mid` → 되돌리기 토스트 `ev7-swipe-undo-toast` → 되돌림 `ev7-undone`
- 5 당겨서 새로고침: 웹 RefreshControl은 당기기 동작이 없어 캡처하지 않았습니다(네이티브 전용).
- 8 MVP 연출: 앱에 MVP 표시·선정 화면이 없어 적용하지 않았습니다.

이 브랜치는 캡처 전용 고아 브랜치이며 코드가 없습니다. 병합하지 않습니다.
