# 홈 빠른 버튼·하단 네비게이션 시안 (확정 전, 앱에는 적용 안 됨)

미리보기에서만 켜진다: `scripts/kickday-preview`에 `?nav=raised`(추천안) 또는 `?nav=inset`(비교안). 앱의 `navDraft.on`은 `null`이라 지금 모습 그대로다.

## CEO가 고를 것
1. 가운데 '팀': **추천안**(바 위로 솟은 원) 또는 비교안(바 안의 칸).
2. '경기' 그림: 추천은 유니폼. 지금의 체크 달력은 '일정' 달력과 나란히 서면 구분이 어렵다. 달력을 유지할 수도 있다.
3. 빠른 버튼 '정산' 그림: 추천은 정산 탭과 같은 지갑. 지금의 달러 동그라미를 유지할 수도 있다.

## 추천안과 비교안
| | 추천안 raised | 비교안 inset |
|---|---|---|
| 모양 | 지름 48 원, 바 위로 14 솟음 | 60x52 둥근 칸, 바 안에 들어앉음 |
| 다른 탭 선택 | 어두운 초록 면 + 가라앉은 초록 테 + 흰 그림 | 같음 |
| 팀 선택 | 원 전체가 민트 + 어두운 그림 + 민트 글자 | 칸 전체가 민트 + 어두운 그림·글자 |
| 화면 여백 | 여섯 화면의 아래 여백 16 → 24 | 바꿀 것 없음 |

- 추천 이유: 예전 앱의 고리 크기 48과 가장 오래된 시안의 솟음 14를 그대로 가져와 CEO가 기억하는 모습에 가장 가깝다. 꽉 찬 민트는 '팀이 선택됨'에만 써서 강조와 선택이 섞이지 않는다.
- 비교안 이유: 솟지 않아 내용을 가리지 않지만, 강조가 약하고 예전 느낌도 덜하다.
- 빛 번짐, 그라데이션, 유리 효과, 새 움직임은 쓰지 않았다.

## 아이콘 규칙
선 2, 둥근 끝, 눈에 보이는 긴 변(선 포함)은 탭 22·빠른 버튼 24(도형별 차이 약 1 이내), 같은 곳으로 가면 같은 그림.

- 빠른 버튼은 색을 `#7CDEB9`에서 민트 `#45F5A5`로 바꿨다. 네 개 모두 24 칸 가운데에 두고 글자와의 간격은 8이다.
- 잰 값(긴 변): 내 경기 24.0, 팀 관리 24.0, 정산 24.0, 일정 24.0, 경기 찾기 22.8 / 탭 22.0·22.0·22.0·22.0·20.9(내 정보). 가로 중심 차이 0.1 이하.
- 선택되지 않은 탭은 지금과 같은 `#AEB9B5`다.
- 정산 배지는 왼쪽을 고정해 12, 99+가 바깥으로 자란다.

## '경기 찾기'가 아니라 '내 경기'인 이유
공개 경기 서버가 아직 없어 `src/features/discover/openMatchService.ts`의 `openMatches.ready`가 `false`다. `HomeScreen`이 이 값을 보고 '내 경기'를 띄운다. `true`가 되면 '경기 찾기'와 돋보기로 바뀌며, 시안도 준비해 두었다(07의 셋째 줄).

## 찾은 예전 시안
1. **바 안의 민트 고리** (전 시안 대부분에 나오는 모습): `origin/feature/split-layout`, `origin/design/v8-apple-clean`, `origin/feature/kickday-kit-renewal`의 `src/navigation/MainTabNavigator.tsx`. 바 62, 좌우·아래 여백 18, 고리 48, 테 2, 안쪽 행성 34. 바 위로 솟지는 않는다. v8은 선택 표시만 3 솟는다.
   - 캡처(`origin/captures/login-ui`의 `captures/`): `login-ui/final/home.png`, `astra-home-matchday/01-home.png`, `split-layout-original-colors/01-home-first.png`, `golmang-benchmark/01-home-first.png`. `origin/docs/design/captures`의 `docs/design/captures/home.png`도 같다.
2. **실제로 솟은 원**: `origin/design/planet-integration`(`origin/ux/home-quick-actions`도 같음)의 같은 파일. 바 60, 원 56, `marginTop: -14`.
3. **이름표가 있는 평평한 바 + 가운데 원**: `origin/captures/login-ui`의 `captures/deepgreen-c/home.png`. 지금 바와 구조가 가장 비슷하다.
4. 그 밖에 `origin/feature/nav-and-announcements`: 고리 60을 바 안에 둠.

CEO가 이 중 어느 것을 말했는지는 기록에서 확인하지 못했다. 1의 크기와 2의 솟음을 합쳤다.

## 캡처 (3배)
| 파일 | 내용 |
|---|---|
| 01-home-current | 현재 홈 |
| 02-home-recommended | 추천안, 홈 선택 |
| 03-team-recommended | 추천안, 팀 선택 |
| 04-home-alternative | 비교안, 홈 선택 |
| 05-home-current-vs-recommended | 왼쪽 현재, 오른쪽 추천안 |
| 06-nav-compare | 위부터 현재·추천안·비교안, 왼쪽 홈 선택, 오른쪽 팀 선택 |
| 07-quick-compare | 위부터 현재·시안·시안('경기 찾기'일 때) |
| 08-home-recommended-360 | 추천안 360폭 |
| 09-safe-area-ios-android | 왼쪽 아이폰 아래 막대(34), 오른쪽 Android 버튼식(48) |

## 확인한 것
- tsc 통과, `scripts/check-*` 54개 모두 통과.
- 시안을 끈 상태의 18개 화면·상태를 찍은 22장이 수정 전 번들과 픽셀까지 같다.
- 추천안에서 끝까지 내렸을 때 원과 마지막 내용 사이는 탭 화면 아홉 개(팀장·팀원) 모두 10 이상. 아래 안전 영역 34·48과 360폭에서도 11.
- 하단 고정 버튼은 탭바가 없는 화면에만 있다. 구장 정보 시트는 원까지 덮는다.
- 터치는 폭 69 이상, 높이 48(가운데 71). 솟은 부분을 눌러도 팀으로 가고, 그 옆 빈 곳은 뒤 화면이 받는다.

## 알아 둘 것
- 내리는 도중에는 솟은 원이 가운데 글자 일부를 덮는다(09). 조금 더 내리면 보인다.
- 실제 아이폰·Android 기기에서는 보지 못했다. 안전 영역은 웹 미리보기에 값을 넣어 흉내 냈다.
- 큰 글씨 설정과 화면 낭독기는 확인하지 않았다.

## 확정되면
- `src/navigation/MainTabNavigator.tsx`: 고른 안만 남기고 옛 갈래 삭제 (약 40줄)
- `src/features/home/screens/HomeScreen.tsx`: 빠른 버튼 그림·색 (약 5줄)
- `src/kickday/Icon.tsx`: `EvenIcon`을 옮기고 `navDraft.tsx`는 삭제 (약 20줄)
- 추천안일 때만 홈·경기·정산·비용·팀 관리·매치데이 여섯 화면의 아래 여백을 `size.tabBarClearance`로 (한 줄씩)
- 서버, 새 의존성, 새 그림 파일은 없다.
