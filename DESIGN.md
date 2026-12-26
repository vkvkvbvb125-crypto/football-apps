# 킥데이 DESIGN.md

기준은 Kickday 패키지(`docs/kickday-kit/`)다. 화면별 대조와 패키지와 다르게 한 이유는 `docs/kickday-kit-renewal-plan.md`, 90개 화면의 파일·동작·캡처는 `docs/kickday-kit-full/screens.md`에 있다. 예전 초록(`#6EFF87`) 디자인의 규칙은 쓰지 않는다(git 기록에 남아 있다).

값은 `src/theme.ts`의 이름으로 쓴다. 이 파일에 값을 옮겨 적은 것은 자주 쓰는 것뿐이고, 둘이 다르면 `theme.ts`가 맞다.

## 색

| 역할 | 토큰 | 값 |
| --- | --- | --- |
| 바탕 | `bgRoot`, `bgScreen` | `#0E1113` |
| 카드, 시트, 입력칸 | `card`, `modal`, `fieldBg` | `#1B2024` |
| 홈 상태 카드(오류, 팀원의 경기 없음) / 간편 로그인 계정 칸 | `cardForest` / `cardAccount` | `#192322` / `#20282A` |
| 카드 위 컨트롤, 꺼진 칩 | `modalRaised`, `chipTones.off` | `#292F33` |
| 선 / 카드 가장자리 | `border` / `cardEdge` | `#303739` / `#262D31` |
| 글자 / 보조 글자 | `text` / `textMuted` | `#F7FAF9` / `#AEB9B5` |
| 강조, 주 버튼 / 그 위 글자 | `green`, `greenFill` / `onGreen` | `#45F5A5` / `#062517` |
| 고른 면 / 초록 카드 | `greenSurface` / `heroTop` | `#193C30` / `#123D30` |
| 기다림 / 오류, 미납 / B팀 | `gold` / `danger` / `blue` | `#FFC373` / `#FF9696` / `#9FCDF4` |

- 민트는 누를 곳과 지금 상태에만 쓴다. 새 강조 색을 더하지 않는다. 고른 탭(`Segmented`), 홈 빠른 버튼, 날짜·종류 표시는 민트 면을 쓰지 않는다. 화면의 주인공이 묻힌다.
- 깊이는 면 밝기와 1px 선으로만 낸다. 그림자는 떠 있는 패널(`shadow.floating`)과 주 버튼의 빛 번짐(`glow`)에만 쓴다.
- 새 그라데이션(`gradients`)은 두 곳에만 쓴다: 주 버튼 면과 강조 글자. 배경, 카드, 탭에는 더하지 않는다.
- 달력과 요일의 주말만 토 `saturday`, 일 `sunday`로 칠한다.
- 글자 대비는 4.5:1 이상이다(`scripts/check-chip-contrast.ts`).

## 글자, 간격, 모서리

- Pretendard 하나만 쓴다. 크기는 `font`의 단계를 쓰고, 굵기는 700까지다(800을 적어도 700으로 나간다).
- 바뀌는 숫자에는 `font.num`을 쓴다.
- 간격과 높이는 8의 배수를 쓴다. 패키지 비율과 부딪히면 패키지가 이긴다. 화면 좌우 여백은 `size.inset`(18)이다.
- 누르는 곳은 44 이상, 버튼과 입력칸은 48이다.
- 모서리는 `radius`를 쓴다: 카드 19, 버튼 15(작은 버튼 10, 참석 투표 13), 칩·세그먼트 12.

## 부품

새로 만들기 전에 `src/components/`를 먼저 본다: `TabHeader`, `StackHeader`, `PrimaryButton`, `IconButton`, `Chip`, `Segmented`, `Sheet`, `FormScreen`, `Field`, `ListGroup`·`ListRow`·`SectionTitle`, `ForestSurface`, `EmptyState`, `ErrorRetry`, `Skeleton`, `Toast`.

- 채운 민트 주 버튼은 `PrimaryButton`으로만 만든다. 참석 투표(`VoteButtons`)만 같은 면(`MintFace`)을 따로 쓴다. 화면에서 민트 면을 새로 칠하면 `scripts/check-primary-button.mjs`가 실패한다.
- 채운 주 버튼은 한 화면에 하나다. 머리 줄에 이미 있으면 빈 화면·오류 안내의 버튼은 보조(`quiet`)로 둔다. 입금 확인을 기다리는 사람이 둘 이상이면 '모두 입금 확인'만 채우고 줄마다 있는 버튼은 보조로 둔다. '승인'과 소개 3번 장의 예시 카드만 예외다. `shots.mjs`가 둘 이상이면 알린다.
- 주 버튼 상태: 꺼짐은 옅게 하고 빛 번짐을 끈다. 눌림은 공용 `Pressable`의 축소(0.97)와 투명도 0.88이고, '동작 줄이기'면 투명도만 바뀐다.
- 강조 글자(`GradientText`)는 화면마다 많아야 한 곳이다: 로그인·온보딩의 강조 문구, 홈 인사말, 정산(팀장은 모인 금액, 팀원은 낼 금액), 비용의 1인 부담액, 지난 정산 합계, 정산 만들기의 1인당 금액. 본문, 목록, 작은 글자, 상태 색, 버튼 글자에는 쓰지 않는다.
- 아이콘은 `src/kickday/Icon.tsx`를 쓴다. 이모지를 아이콘 대신 쓰지 않는다.
- 움직임은 이미 있는 것만 쓰고 '동작 줄이기'를 따른다.
- 로그인에 성공했을 때의 공 전환은 `features/auth/LoginHandoff` 하나다. 홈 카드의 공(`MatchHero`)이 도착 자리이고, 1초 안에 반드시 걷힌다. 시작 그림·첫 화면·로그인의 로고는 `OPENING_LOGO` 크기로 화면 한가운데에 둔다.
- Android·iOS 에서 안쪽 여백이 있는 상자의 배경 `Svg` 는 `ForestSurface` 의 `Backdrop` 으로 감싼다. 바로 두면 배경이 여백만큼 모자란다.

## 내용

- 투표 마감은 `isVoteClosed`, 날짜 차이는 `daysUntil`·`agoText`(한국 날짜), 금액 입력칸은 `moneyDigits`·`moneyText`만 쓴다. 화면에서 따로 셈하지 않는다.
- 남은 일은 숫자로 적는다: 남은 자리와 마감, 남은 금액, '3단계 중 2단계'. 진행 막대는 `ProgressBar`다.
- 글자만 있는 링크는 밑줄이나 화살표로 눌리는 곳임을 보인다. 되돌릴 수 없는 일(취소, 탈퇴)은 작은 글자 버튼으로 떨어뜨리고 한 번 더 묻는다.
- 참석 투표와 입금 확인은 화면을 먼저 바꾸고, 실패하면 되돌린 뒤 알린다. 은행을 모르는 계좌번호는 짐작해서 끊지 않는다.
- 없는 자료를 지어내지 않는다. 없으면 숨기거나 없다고 적는다.
- 서버가 없는 기능은 된 것처럼 보이게 하지 않고 입구를 숨긴다.
- 불러오는 중, 없음, 오류도 본 화면과 같은 완성도로 만든다. 늦게 온 자료가 누를 버튼을 밀지 않게 한다.
