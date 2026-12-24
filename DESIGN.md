# 킥데이 DESIGN.md

기준은 Kickday 패키지(`docs/kickday-kit/`)다. 화면별 대조와 패키지와 다르게 한 이유는 `docs/kickday-kit-renewal-plan.md`, 90개 화면의 파일·동작·캡처는 `docs/kickday-kit-full/screens.md`에 있다. 예전 초록(`#6EFF87`) 디자인의 규칙은 쓰지 않는다(git 기록에 남아 있다).

값은 `src/theme.ts`의 이름으로 쓴다. 이 파일에 값을 옮겨 적은 것은 자주 쓰는 것뿐이고, 둘이 다르면 `theme.ts`가 맞다.

## 색

| 역할 | 토큰 | 값 |
| --- | --- | --- |
| 바탕 | `bgRoot`, `bgScreen` | `#0E1113` |
| 카드, 시트, 입력칸 | `card`, `modal`, `fieldBg` | `#1B2024` |
| 카드 위 컨트롤, 꺼진 칩 | `modalRaised`, `chipTones.off` | `#292F33` |
| 선 / 카드 가장자리 | `border` / `cardEdge` | `#303739` / `#262D31` |
| 글자 / 보조 글자 | `text` / `textMuted` | `#F7FAF9` / `#AEB9B5` |
| 강조, 주 버튼 / 그 위 글자 | `green`, `greenFill` / `onGreen` | `#45F5A5` / `#062517` |
| 고른 면 / 초록 카드 | `greenSurface` / `heroTop` | `#193C30` / `#123D30` |
| 기다림 / 오류, 미납 / B팀 | `gold` / `danger` / `blue` | `#FFC373` / `#FF9696` / `#9FCDF4` |

- 민트는 누를 곳과 지금 상태에만 쓴다. 새 강조 색을 더하지 않는다.
- 깊이는 면 밝기와 1px 선으로만 낸다. 그림자는 떠 있는 패널(`shadow.floating`)에만 쓴다.
- 달력과 요일의 주말만 토 `saturday`, 일 `sunday`로 칠한다.
- 글자 대비는 4.5:1 이상이다(`scripts/check-chip-contrast.ts`).

## 글자, 간격, 모서리

- Pretendard 하나만 쓴다. 크기는 `font`의 단계를 쓰고, 굵기는 700까지다(800을 적어도 700으로 나간다).
- 바뀌는 숫자에는 `font.num`을 쓴다.
- 간격과 높이는 8의 배수를 쓴다. 패키지 비율과 부딪히면 패키지가 이긴다. 화면 좌우 여백은 `size.inset`(18)이다.
- 누르는 곳은 44 이상, 버튼과 입력칸은 48이다.
- 모서리는 `radius`를 쓴다: 카드 19, 버튼 15, 칩·세그먼트 12.

## 부품

새로 만들기 전에 `src/components/`를 먼저 본다: `TabHeader`, `StackHeader`, `PrimaryButton`, `IconButton`, `Chip`, `Segmented`, `Sheet`, `FormScreen`, `Field`, `ListGroup`·`ListRow`·`SectionTitle`, `ForestSurface`, `EmptyState`, `ErrorRetry`, `Skeleton`, `Toast`.

- 아이콘은 `src/kickday/Icon.tsx`를 쓴다. 이모지를 아이콘 대신 쓰지 않는다.
- 움직임은 이미 있는 것만 쓰고 '동작 줄이기'를 따른다.

## 내용

- 없는 자료를 지어내지 않는다. 없으면 숨기거나 없다고 적는다.
- 서버가 없는 기능은 된 것처럼 보이게 하지 않고 입구를 숨긴다.
- 불러오는 중, 없음, 오류도 본 화면과 같은 완성도로 만든다. 늦게 온 자료가 누를 버튼을 밀지 않게 한다.
