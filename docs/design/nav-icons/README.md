# 하단 네비게이션·홈 빠른 버튼 (확정, 적용됨)

CEO 최종 결정: **떠 있는 둥근 유리 바 + 가운데 행성('팀')**. 예전 시안(`origin/feature/split-layout`의 `src/navigation/MainTabNavigator.tsx`)의 모양을 지금 색으로 되살렸다. 유리 효과는 이 바에만 쓴다.

## 규칙
- 순서: 홈·경기·팀·정산·내 정보. 다섯 탭 모두 이름표가 있다.
- 민트 빛(그림·글자·알약)은 선택된 탭에만. 나머지는 `#AEB9B5`.
- 행성은 늘 보인다. 선택되지 않으면 고리 `#47605A`·행성 60%, 선택되면 고리 `#45F5A5` + 빛 + 행성 100%.
- 아이콘은 선 2, 긴 변 탭 22·빠른 버튼 24. 같은 곳으로 가면 같은 그림(경기=유니폼, 정산=지갑).
- 탭 화면을 만들 때는 스크롤 맨 끝에 `<TabBarSpace />`를 넣는다. 바 높이·안전 영역·큰 글씨만큼 비워 준다.

## 예전과 다른 점과 이유
| | 예전 | 지금 | 이유 |
|---|---|---|---|
| 이름표 | 없음 | 다섯 개 모두 | 지시. 처음 쓰는 사람도 뜻을 안다 |
| 바 높이 | 62 | 70 | 이름표 자리 |
| 고리 / 행성 | 48 / 34 | 44 / 31 | 바 안에 이름표와 함께 들어가게 같은 비율로 |
| 어두운 막 | 0.22 | 0.78 | 밝은 버튼·글자가 뒤를 지나도 이름표가 읽히게. 비침은 예전보다 약하다 |
| 선택 표시 | 흰 유리 원, 미끄러짐 | 민트 빛 알약, 제자리에서 바뀜 | 선택된 탭에만 민트 빛. 이동 움직임은 넣지 않았다 |
| 선택 안 된 행성 | 늘 밝은 민트 고리 | 가라앉은 고리 | 선택된 것처럼 보이지 않게 |
| 아이콘 | 달력·카드·사람들 | 유니폼·지갑·사람 | 지금 앱의 그림과 일치 |

여백(좌우 18, 아래 18)과 고리 테 2는 예전 그대로다. 아래 안전 영역이 14보다 크면 그 위로 4 띄운다(아이폰 34 → 38, Android 버튼식 48 → 52). 글자를 치는 동안은 바를 숨긴다. Android 11 이하는 흐림 대신 거의 불투명한 면(0.95)이다.

## 행성 회전
예전 탭바의 행성도 멈춘 그림이었다(홈의 큰 행성만 3D로 돌았다). 지금도 멈춰 있다.
돌린다면 그림 한 장을 네이티브 애니메이션으로 천천히 돌리는 것은 부담이 작을 것으로 보이지만, 공이 도는 것이 아니라 그림이 도는 모습이다. 바 뒤 흐림도 함께 다시 그려질 수 있어 실제 기기 측정이 먼저다. 3D로 돌리는 것은 모든 탭에서 계속 그려야 하므로 권하지 않는다.

## 캡처 (`final/`, 3배)
| 파일 | 내용 |
|---|---|
| 01-home, 02-team, 03-settlement | 전체 화면, 각 탭 선택 |
| 04-old-vs-new | 왼쪽 예전, 오른쪽 지금 (홈 / 매치데이) |
| 05-bar-old-vs-new | 바만: 위 홈 선택, 아래 팀 선택 |
| 06-bar-five-tabs | 다섯 탭을 하나씩 선택 |
| 07-360 | 360폭 |
| 08-iphone-android-bottom | 왼쪽 아이폰(34), 오른쪽 Android 버튼식(48) |

`docs/kickday-kit-full`에서 바나 빠른 버튼이 보이는 기존 캡처도 새 모습으로 바꿨다.

## 확인한 것
- `scripts/check-tab-bar.mjs`: 아홉 화면 × 팀장·팀원에서 켜진 탭은 하나, 고리·빛은 팀일 때만, 이동, 배지, 낭독 이름, 키보드.
- `scripts/kickday-preview/motion.mjs` '떠 있는 탭바…': 28개 화면·상태에서 마지막 내용과 바 사이 16 이상, 토스트와 8 이상, 큰 글씨 1.3배, 터치 44 이상, 뒤가 꽉 찬 민트·흰색이어도 이름표 대비 4.8 이상.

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
`01`~`09` 그림은 솟은 원(raised)·바 안의 칸(inset) 시안이다. 기록으로만 남겼고 코드는 지웠다.
