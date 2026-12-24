# 하단 네비게이션·홈 빠른 버튼 (확정, 적용됨)

CEO 최종 결정: **떠 있는 둥근 유리 바 + 선택한 탭 뒤로 미끄러지는 유리 물방울 + 가운데는 팀 아이콘**. 물방울은 예전 시안(`origin/feature/split-layout`의 `src/navigation/MainTabNavigator.tsx`)을 되살렸다. 유리 효과는 이 바에만 쓴다.

## 규칙
- 순서: 홈·경기·팀·정산·내 정보. 다섯 탭 모두 이름표가 있고 모양이 같다.
- 선택된 탭: 뒤에 유리 물방울, 그림·글자는 민트 `#45F5A5`, 그림만 1.12배. 나머지는 `#AEB9B5`.
- 탭을 옮기면 물방울이 미끄러진다(`springs.toggle`). 동작 줄이기가 켜져 있으면 바로 놓인다.
- 아이콘은 선 2, 긴 변 탭 22·빠른 버튼 24. 같은 곳으로 가면 같은 그림(경기=유니폼, 팀=사람들, 정산=지갑).
- 탭 화면을 만들 때는 스크롤 맨 끝에 `<TabBarSpace />`를 넣는다. 바 높이·안전 영역·큰 글씨만큼 비워 준다.

## 가운데를 팀 아이콘으로 고른 이유
- 홈의 '팀 관리' 버튼과 같은 그림이라 '팀'으로 바로 읽힌다. 축구공은 '경기'로 읽혀 바로 옆 유니폼(경기)과 헷갈리고, 앱에 같은 선 굵기의 축구공 아이콘도 없다.
- 가운데 원은 뺐다. 넣어 보니 물방울 안에 원이 겹쳐 이름표까지 가렸고, 선택되지 않았을 때도 혼자 켜진 것처럼 보였다.
- `assets/planet.png`는 앱 아이콘을 만드는 `scripts/make-app-icons.py`의 원본이라 남겼다. 탭바는 더 이상 쓰지 않아 앱 묶음에는 들어가지 않는다.

## 예전 물방울과 다른 점과 이유
| | 예전 | 지금 | 이유 |
|---|---|---|---|
| 크기 | 60x46 | 66x60 (360폭은 62x60) | 이름표가 안에 들어가게 |
| 모서리 | 완전히 둥긂 | 26 | 큰 글씨의 '내 정보'가 둥근 아랫변에 닿지 않게 |
| 바탕 흰빛 | 5% | 8% | 바의 막이 예전보다 어두워(0.22 → 0.78) 같은 밝기로 보이게 |

테두리(흰색 24%), 위에서 아래로 옅어지는 빛(20% → 6% → 옅은 민트 8%), 미끄러지는 스프링, 그림 1.12배는 예전 코드 값 그대로다.

바는 이름표 때문에 높이가 62 → 70이고, 좌우·아래 여백 18은 예전과 같다. 아래 안전 영역이 14보다 크면 그 위로 4 띄운다. 글자를 치는 동안은 바를 숨긴다. Android 11 이하는 흐림 대신 거의 불투명한 면이다.

## 캡처 (`final2/`, 3배)
| 파일 | 내용 |
|---|---|
| 01-home, 02-team, 03-settlement | 전체 화면, 각 탭 선택 |
| 04-bar-five-tabs | 다섯 탭을 하나씩 선택 |
| 05-bar-old-8da8e947-now | 위부터 예전 시안·직전(8da8e947)·지금, 왼쪽 홈 선택, 오른쪽 팀(예전은 매치데이) 선택 |
| 06-ball-vs-team-screens | 축구공·팀 아이콘을 번갈아 (홈 둘, 팀 둘) |
| 07-ball-vs-team-bar | 위 축구공, 아래 팀 아이콘 |
| 08-bubble-moving | 홈 → 정산: 출발, 중간 셋, 도착 |

예전 시안 캡처는 같은 바의 다른 버전(`design/v8-apple-clean`, 물방울 60x65)으로 찍힌 것이다. `docs/kickday-kit-full`의 캡처는 직전(8da8e947) 모습이며 통합 때 다시 찍는다.

## 확인한 것
- `scripts/check-tab-bar.mjs`: 아홉 화면 × 팀장·팀원에서 켜진 탭은 하나, 물방울은 그 탭 뒤에 하나, 다섯 탭 같은 모양, 이동, 배지, 낭독 이름, 키보드.
- `scripts/kickday-preview/motion.mjs` '물방울이…': 프레임마다 재서 미끄러짐, 멈춘 자리, 동작 줄이기에서는 바로.
- 같은 파일 '떠 있는 탭바가…': 28개 화면·상태에서 마지막 내용과 바 사이 16 이상, 토스트와 8 이상, 큰 글씨 1.3배에서도 이름표가 물방울 안, 터치 44 이상, 뒤가 꽉 찬 민트·흰색이어도 이름표 대비 5 이상.

## 알아 둘 것
- 내리는 도중에는 내용이 바 뒤로 지나가고 양옆·아래로 조금 보인다(예전과 같음). 끝까지 내리면 모두 바 위에 있다.
- 실제 아이폰·Android 기기, 실제 화면 낭독기, 실제 키보드로는 확인하지 못했다. 특히 Android의 흐림은 기기에서 봐야 한다.

## '경기 찾기'가 아니라 '내 경기'인 이유
공개 경기 서버가 아직 없어 `src/features/discover/openMatchService.ts`의 `openMatches.ready`가 `false`다. `true`가 되면 '경기 찾기'와 돋보기로 바뀐다.

## 찾은 예전 시안
1. **바 안의 민트 고리** (전 시안 대부분에 나오는 모습): `origin/feature/split-layout`, `origin/design/v8-apple-clean`, `origin/feature/kickday-kit-renewal`의 `src/navigation/MainTabNavigator.tsx`. 바 62, 좌우·아래 여백 18, 고리 48, 테 2, 안쪽 행성 34. 바 위로 솟지는 않는다. v8은 선택 표시만 3 솟는다.
   - 캡처(`origin/captures/login-ui`의 `captures/`): `login-ui/final/home.png`, `astra-home-matchday/01-home.png`, `split-layout-original-colors/01-home-first.png`, `golmang-benchmark/01-home-first.png`. `origin/docs/design/captures`의 `docs/design/captures/home.png`도 같다.
2. **실제로 솟은 원**: `origin/design/planet-integration`(`origin/ux/home-quick-actions`도 같음)의 같은 파일. 바 60, 원 56, `marginTop: -14`.
3. **이름표가 있는 평평한 바 + 가운데 원**: `origin/captures/login-ui`의 `captures/deepgreen-c/home.png`. 지금 바와 구조가 가장 비슷하다.
4. 그 밖에 `origin/feature/nav-and-announcements`: 고리 60을 바 안에 둠.

## 채택하지 않은 시안
`01`~`09` 그림은 솟은 원(raised)·바 안의 칸(inset) 시안이다. `final/`은 가운데가 행성이고 민트 알약이던 직전 모습(8da8e947)이다. 기록으로만 남겼고 코드는 지웠다.
