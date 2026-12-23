# 행성 매치데이 완료 보고 (Codex 검수용)

브랜치 `feature/planet-matchday`, 기준 `origin/design/v8-apple-clean` (c192e37). 개발하고 푸시까지만 했습니다.
PR·병합·배포·운영 DB 적용은 하지 않았습니다. 네비게이션 검토는 [navigation-review.md](navigation-review.md)에 있습니다.

## 공통 검증 (마지막 커밋 기준)
- `npx tsc --noEmit`: 통과 (오류 0)
- 테스트 13개 모두 통과. 기존 11개 + 새로 추가한 3개(아래 ★)입니다.
  - Node 직접 실행: `check-booking-split.ts`, `check-kst.ts`, `check-queue-teams.ts`, ★`check-matchday.ts`, `check-attendance-screen-team-switch.mjs`, `check-booking-team-switch.mjs`, `check-create-match-team-switch.mjs`, ★`check-matchday-store.mjs`
  - pglite가 설치된 폴더에서 `node <script> <저장소 경로>`: `check-migration-order.mjs`, `check-booking-sql.mjs`, `check-booking-link-sql.mjs`, `check-settlement-targets.mjs`, ★`check-matchday-sql.mjs`

## 1단계: 기록 저장 구조 (616f7e9)
- `supabase/migrations/20261220000100_matchday_records.sql`: 파일만 추가했고 운영에는 적용하지 않았습니다.
  - 테이블: `match_checkins`, `match_goals`(side A~E/OPP, 득점자·도움), `match_quarters`(쿼터 종료 + 점수 스냅샷), `match_mvp_votes`(1인 1표, 본인 제외, 종료된 경기만)
  - 뷰: `member_match_records`(security_invoker, 내 팀만 보임)
  - RLS: 읽기는 `is_team_member`, 경기 기록 쓰기는 `is_team_admin`, 체크인·MVP는 본인 멤버십만. 다른 팀 경기나 선수는 거부합니다.
  - Realtime publication이 있으면 새 테이블을 추가합니다.
- `src/types/database.ts`: 새 타입 추가
- `src/features/matchday/services/matchdayService.ts`: 테이블이 없으면(PGRST205/42P01) `RecordsUnavailableError`를 던집니다.
- `scripts/check-matchday-sql.mjs`: RLS 점검 6개 그룹

## 2단계: 매치데이 상태·화면 (327c147)
- `src/features/matchday/utils/matchday.ts` (순수 함수)
  - 단계 판정: `completed`면 종료 후. 시작 후 4시간이 지나도 자동으로 종료 후. KST로 같은 날이거나 시작 시각이 지났으면 당일. 나머지는 경기 전.
  - 띄울 경기: 당일 경기 → 36시간 안에 끝난 경기 → 다음 경기 순서
  - 두 번 탭 득점: 득점자를 탭한 뒤 도움 선수를 탭합니다. 같은 선수를 두 번 탭하면 단독 골, 다른 편을 탭하면 득점자를 바꿉니다.
  - 그 밖에 점수, 쿼터, MVP, "지금 할 일" 계산
- `stores/matchdayStore.ts`: 테이블이 없는 서버면 `available=false`로 두고 기기 안에서만 기록하며 안내 배너를 띄웁니다. 그 밖의 실패는 되돌리고 오류를 표시합니다. 팀을 바꾸면 기록을 비우고, 늦게 온 응답은 무시합니다.
- `screens/MatchdayScreen.tsx`, `components/GoalRecorder.tsx`
- `assignment/components/TeamSplitCard.tsx`: 경기운영 화면의 팀 분배 카드를 그대로 옮겼습니다.
- `home/screens/HomeScreen.tsx`: `useMatchWeather`, `ddayLabel`를 export만 했습니다.
- 재사용한 기존 기능: 참석 투표, 정원·대기 계산(`resolveCapacity`), 날씨, 팀 분배 store, `TimerPanel`, 정산 store와 화면

## 3단계: 연결·마무리 (ee2fdbc)
- `MainTabNavigator.tsx`: 가운데 탭을 Matchday로 바꿨습니다. 탭바 스타일, 정산 탭, 미납 배지는 그대로입니다.
- 삭제한 파일: `AssignmentScreen.tsx`(기능은 매치데이로 옮김), `ScoreboardPanel.tsx`(저장되지 않던 +/- 스코어 → 득점 기록으로 대체)
- `useTeamRealtime.ts`: 기록 테이블은 별도 채널로 구독합니다.
- `scripts/matchday-preview/`: 가짜 데이터로 띄우는 웹 미리보기 진입점과 헤드리스 캡처 스크립트

## 캡처 (헤드리스 chromium-headless-shell, 390×844 @2x)
- `docs/matchday/captures/matchday-pre.png`, `matchday-pre-full.png`
- `docs/matchday/captures/matchday-day.png`, `matchday-day-full.png`
- `docs/matchday/captures/matchday-post.png`, `matchday-post-full.png`

## 바꾸지 않은 것
- 용병·게스트 매칭, 채팅: 손대지 않았고 추가하지도 않았습니다.
- v8 색상, 글래스 내비 스타일: `theme.ts`와 탭바 스타일 모두 변경 없음
- 정산 대상 규칙(`settlementTargetIds`, `create_settlement`): 변경 없음. 매치데이는 정산 화면으로 이동만 시킵니다.

## 검증하지 못한 것
- 실제 Supabase 연동: 운영 DB와 스테이징에 연결하지 않았습니다. RLS는 pglite로만 점검했습니다.
- 마이그레이션 전 Realtime 동작: 없는 테이블을 구독하면 채널이 실패할 것으로 보고 채널을 분리했지만, 실제 Realtime 서버에서는 확인하지 않았습니다.
- iOS·Android 실기기: 웹 번들로만 캡처했습니다. 진동, 휘슬 소리, Android 블러는 확인하지 않았습니다.
- 캡처는 가짜 데이터 기준입니다. 날씨는 네트워크를 막아서 비어 있습니다.
- 동작 변화(검수 시 판단 필요)
  - 예전 경기운영 탭에서는 참석자가 있는 모든 경기를 한 화면에서 나눌 수 있었습니다. 이제는 매치데이에 뜬 경기 하나만 나눕니다. 경기 전 단계는 총무에게만 보입니다.
  - 타이머가 0이 되어도 쿼터가 자동 저장되지 않습니다. 총무가 "N쿼터 종료 저장"을 눌러야 합니다.
- MVP 후보는 체크인한 사람입니다. 체크인이 하나도 없으면 확정 참석자가 후보가 됩니다. 투표권은 팀 멤버 전체에 있습니다(RLS 기준).

## Codex 검수 높음 2건 수정

1. 자동 종료 후 ↔ MVP 권한 불일치
   - 원인: 앱은 "시작 4시간 지남"도 종료 후로 보는데, MVP 투표 RLS는 `status = 'completed'`만 허용. 경기 종료 버튼도 당일 단계에만 있어 자동 전환 뒤엔 누를 곳이 없었음.
   - 수정: 앱 `isMatchOver()` 하나로 단계 판정·종료 처리 버튼을 판정, 서버는 같은 기준의 `match_is_over()` (새 마이그레이션 `20261220000200_matchday_match_over.sql`, 운영 미적용)로 MVP 정책 교체. 종료 후 단계에서 총무에게 "경기 종료 처리" 버튼.
   - 점검: `check-matchday-sql.mjs` 5b (4.1시간 전 경기 투표 허용·3.9시간 전 거부, 서버·앱 판정 일치), `check-matchday.ts` isMatchOver.
2. 로컬 기록 유실 방지
   - 기기 기록을 `matchday:local:<팀>:<경기>` 키(AsyncStorage)에 보관 → 재시작·경기/팀 전환 뒤 복원. 골 id는 앱에서 uuid로 만들어 재업로드해도 중복 없음(upsert ignore-duplicates).
   - 테이블이 생기면 load/"다시 시도" 때 올리고 성공해야 보관 기록 삭제. 실패하면 기록 유지 + 오류 안내.
   - 점검: `check-matchday-store.mjs` (d).
   - 캡처: `captures/matchday-autopost*.png` (종료 미처리 + 시간 경과 + 테이블 없음).

## master 병합: 경기 기록 구조 통합 (2026-12-21)

위 1단계의 `match_goals`(side)·`match_quarters`·`member_match_records` 와 두 마이그레이션 파일은 **없어졌습니다**. 지금은 `20261221000200_matchday_records.sql` 하나이고, 득점은 master 의 `20261220000200_match_records.sql` 표를 씁니다.

| 매치데이 | 저장되는 곳 |
|---|---|
| 쿼터 | `match_games.game_no`, 종료는 새 열 `ended_at` |
| 점수 | `match_game_scores` (유일한 기준) |
| 득점자·도움 | `match_goals` |
| 편 | `group_label`: 자체전 A~E, 대외전 US/OPP |
| 누적 | `team_member_records` + 새 열 `checkins`·`mvps` |
| 체크인·MVP 투표 | 새 표 `match_checkins`·`match_mvp_votes` |

- 골과 점수는 서버 함수 `record_match_goal`·`remove_match_goal` 이 한 번에 바꿉니다. 같은 골을 다시 올려도 점수는 한 번만 오릅니다. 쿼터 종료는 `end_match_game`.
- 승·무·패는 master 규칙대로 **판(쿼터)마다** 셉니다. 자체전 3팀 이상은 그 쿼터에 득점한 조만 점수 행이 생깁니다.
- 팀 삭제: 득점자·도움이 모두 있는 골이 있으면 삭제가 막히던 문제를 `teams_delete_games_first` 트리거로 고쳤습니다.
- `AssignmentScreen`·`ScoreboardPanel` 은 지웠고 '골!' 효과는 `GoalScore.tsx` 로 옮겼습니다.
- 점검: `check-matchday-sql.mjs`, `check-matchday-upgrade.mjs`, `check-matchday-store.mjs`

### Codex 재검수 반영 (2c7cd64 이후)
- 취소한 골은 `match_goal_removals` 에 남겨, 보관본이 다시 올라와도 되살아나지 않습니다.
- MVP 표를 다른 팀의 내 회원 id 로 옮길 수 없습니다. 자체전 득점은 지금 나눈 조에만 기록됩니다.
- 판정 함수는 로그인한 사용자만 실행할 수 있고, 표 권한(GRANT)은 마이그레이션에 넣었습니다.
- 통신 실패(연결 끊김·응답 없음·5xx)면 내 변경만 기기에 보관하고 1분마다, 앱으로 돌아올 때, 실시간 변경이 올 때 다시 올립니다. 서버가 거절하면 되돌리고 오류를 보입니다.
- 늦게 끝난 옛 조회가 최신 기록을 덮지 않습니다.
- 매치데이 아래쪽에서 아직 안 끝난 다른 자체전의 팀도 나눌 수 있고, 일반 회원도 경기 전에 명단을 봅니다.

### Codex 2차 재검수 반영 (99b0a2e 이후)
- 기록은 모두 항목별 보관함을 거칩니다. 올라간 항목은 바로 빠져 다시 보내지 않고, 통신 실패·5xx·401 은 자동으로 다시 보냅니다.
- 보관했던 것을 서버가 거절하면 기기에 남기고 자동 재전송만 멈춥니다. 다른 업로드와 조회는 계속되고, 오류 문구와 "다시 시도"가 보입니다. 거절된 골은 되돌리기로 지울 수 있습니다.
- 줄 서 있던 기록은 계정이나 경기가 바뀌어도 만든 사용자의 보관함에 남습니다.
- 취소한 골 id 는 표에 직접 넣어도 트리거가 막습니다. 표 권한은 모두 거둔 뒤 필요한 것만 줍니다.
- 판정 함수는 그 팀 멤버에게만 답합니다.

### Codex 3차 재검수 반영 (2e50ced 이후)
- 기기 저장이 실제로 끝난 뒤에만 "앱을 다시 켜도 유지"라고 알립니다. 저장에 실패하면 화면 값은 두고 "아직 기기에 저장되지 않았어요"를 보이며, 1분마다·앱 복귀 때 다시 저장합니다.
- 기기에서 늦게 읽은 옛 값은 그 사이 새로 저장한 값을 덮지 않습니다. 보관본을 지우지 못하면 빈 기록으로 덮습니다.
- 서버가 거절한 쿼터 종료는 현재 쿼터 계산에서 빠집니다.
