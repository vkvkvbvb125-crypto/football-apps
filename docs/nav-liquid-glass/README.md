# 하단 네비게이션 시안: A안 지금 / B안 큰 유리 렌즈

상태: **시안 완료, CEO 선택 대기** (2026-12-26). 앱에는 아무것도 반영하지 않았다. 기준 코드: `integration/kickday-next` 4ba85e4e.

![움직임](captures/08-motion-ab.gif)

| 볼 것 | 파일 |
|---|---|
| 홈·정산·내 정보 선택 (뒤 화면은 모두 같은 홈) | [01](captures/01-home-selected-ab.png) · [02](captures/02-settlement-selected-ab.png) · [03](captures/03-profile-selected-ab.png) |
| 네비게이션만 크게 | [04](captures/04-nav-closeup-ab.png) |
| **B안과 B안의 Android 예상 모습** | [05](captures/05-b-vs-android-expected.png) |
| 스크롤해서 글자·카드가 바 뒤로 지나갈 때 | [06](captures/06-scrolled-home-a-b-android.png) |
| 360px 폭 | [07](captures/07-width-360-nav.png) |
| 움직임 (홈 → 정산 → 내 정보 → 홈, 50fps) | [GIF](captures/08-motion-ab.gif) · [MP4](captures/08-motion-ab.mp4) |
| 홈 → 정산 연속 장면 | [09](captures/09-motion-sequence-home-to-settlement.png) |

**01~04, 06의 B안과 영상은 웹 시안이다.** 첫 출시인 Android에서 지금 있는 라이브러리로 낼 수 있는 모습은 05의 오른쪽이다. 그것도 실제 기기 화면이 아니라 웹에서 만든 예상이다.

## B안 값

| | A안 (지금) | B안 |
|---|---|---|
| 선택 표시 | 66×58, 바 안쪽 | 96×82, 바 위아래로 6씩 넘침 (탭 칸 폭의 1.4배) |
| 그림 / 글자 | 24.6 / 12 | 31 / 15.1 (A안의 1.26배) |
| 이동 | 스프링 320/30 | 스프링 200/24.3, 자리 잡기까지 0.54~0.61초 |
| 늘어남 | 없음 | 이동 중 가로 최대 17%, 도착하면 한 번 작게 출렁 |
| 동작 줄이기 | 바로 놓임 | 바로 놓임 |
| 360px 폭 | | 렌즈 87×82, 화면 끝까지 약 10 남음 |

바·아이콘·글자·배지·탭 순서·터치 칸(68×70, 360px에서 62×70)은 앱의 것 그대로다. 새 색은 없다. 아이콘·글자·배지는 렌즈 위에 그려 가려지지 않는다.

## 어디서 무엇이 되나

앱에 지금 있는 것: Expo 57.0.34, expo-blur 57.0.3, react-native-svg 15.15.4. 아래는 문서와 설치된 코드로 확인한 것이고, 기기에서 돌려 보지는 않았다.

| | 웹 시안 | iOS 26 | iOS 25 이하 | Android 12 이상 | Android 11 이하 |
|---|---|---|---|---|---|
| 뒤 화면이 휘어 보임 | 됨 (WebGL) | `expo-glass-effect` 추가 필요. 휘는 정도는 시스템이 정함 | 안 됨 | 지금은 안 됨. **Android 13 이상만** 새 라이브러리로 가능 | 안 됨 |
| 뒤 화면 흐림 | 됨 | 됨 | 됨 (`expo-blur`) | 됨 (`expo-blur`) | 쓰지 않음. 거의 불투명한 면 |
| 렌즈 안 확대 | 됨 | 됨 | 됨 | 됨 | 됨 |
| 하이라이트·테두리·민트 번짐 | 됨 | 됨 (SVG) | 됨 (SVG) | 됨 (SVG) | 됨 (SVG) |
| 미끄러짐·출렁임 | 됨 | 됨 | 됨 | 됨 | 됨 |

- 흐림은 Android 12(SDK 31)부터 효율적이고, 앱이 쓰는 `dimezisBlurViewSdk31Plus`는 그 아래에서 흐림을 끈다: [Expo BlurView 57](https://docs.expo.dev/versions/v57.0.0/sdk/blur-view/), [Dimezis BlurView](https://github.com/Dimezis/BlurView)
- iOS 유리: `GlassView`는 iOS 26 이상만, 나머지는 일반 View가 된다: [Expo GlassEffect 57](https://docs.expo.dev/versions/v57.0.0/sdk/glass-effect/)
- Android에서 화면을 휘게 하는 셰이더(AGSL)는 Android 13 이상: [AGSL](https://developer.android.com/develop/ui/views/graphics/agsl), [RenderEffect](https://developer.android.com/reference/android/graphics/RenderEffect)
- Android 굴절 후보: [@uginy/react-native-liquid-glass](https://github.com/uginy/react-native-liquid-glass) (Android 13 이상, 별 19개의 작은 프로젝트), [Kyant backdrop](https://github.com/Kyant0/AndroidLiquidGlass) (Compose용이라 연결 모듈을 직접 만들어야 함). [@callstack/liquid-glass](https://github.com/callstack/liquid-glass)는 iOS 전용
- 움직임은 앱이 이미 쓰는 React Native `Animated`의 옮기기·크기 바꾸기로 낸다: [Animations](https://reactnative.dev/docs/animations)

## 앱에 넣는다면 (승인 전에는 하지 않음)

Android 예상 모습 기준: 새 라이브러리는 없다.

- 바꿀 파일: `src/navigation/MainTabNavigator.tsx`(물방울 → 렌즈, 지나가는 탭 확대와 색), `src/navigation/TabBarSpace.tsx`(렌즈가 위로 6 넘치는 만큼), `scripts/check-tab-bar.mjs`(1.12배·물방울 검사), 디자인 문서
- 양: 앱 코드 약 100~150줄로 추정
- 새 빌드: 필요하다. `expo-updates`가 없어 이미 깔린 앱에 코드만 보낼 수 없다
- 성능 위험: 바 뒤 흐림에 더해, 움직이는 렌즈 뒤도 매 장면 흐려야 한다. 중저가 Android에서 끊길 수 있다. 끊기면 렌즈의 흐림을 끄고 불투명한 면으로 대신한다
- 확인할 것: Android 11·12·14 실제 기기에서 이동 중 끊김, 늘어난 흐림 면의 모양과 둥근 모서리, 큰 글씨 1.3배, 배지 99+, 낭독기, 동작 줄이기, 키보드가 올라올 때, 마지막 줄 버튼과 렌즈 사이

굴절까지 넣으면 새 네이티브 라이브러리와 Android 13 이상 전용 처리가 더 들고, Android 12 이하는 예상 모습 그대로다.

## 두 안의 장단점과 추천

- **A안**: 이미 돌아가고 있고 가볍다. 본문을 덜 가린다. 대신 눈에 띄는 맛은 적다.
- **B안**: 지금 어느 탭인지 한눈에 보이고 누르는 재미가 있다. 대신 옆 탭과의 여백이 좁아지고(정산을 고르면 '내 정보' 글자와 몇 픽셀), 뒤가 비면 유리 느낌이 줄고, Android에서는 굴절이 빠진다.
- **추천**: 첫 출시는 A안. B안은 05의 오른쪽 모습이 마음에 들 때만 고르고, 출시 뒤 실제 기기에서 끊김을 확인한 다음 넣는다.

## 어떻게 만들었나

`scripts/kickday-preview`의 예시 데이터로 앱을 웹에 그리고, 그 위에 앱의 `KickdayTabBar`를 한 번 더 띄웠다. 뒤는 홈인 채로 다른 탭을 고른 모습을 보이기 위해서다. A안은 그 탭바 그대로이고, B안은 같은 탭바에서 물방울을 숨기고 렌즈를 얹었다. 시간을 멈추고 20ms씩 넘기며 찍었다.

```sh
node docs/nav-liquid-glass/prototype/build.mjs <임시>/dist
# 할 일마다: still scroll w360 motionA motionB check390 check360 reduced
node docs/nav-liquid-glass/prototype/shoot.mjs <임시>/dist <임시>/raw <headless chromium> <playwright-core 폴더> still
python docs/nav-liquid-glass/prototype/compose.py <임시>/raw docs/nav-liquid-glass/captures
```

## 검사

- 통과: 390·360px에서 이동 중에도 렌즈가 화면 안에 있음, 빠르게 연달아 눌러도 튀지 않음(16ms에 최대 25px), 터치 칸 44 이상, 동작 줄이기, 예시 이름은 지어낸 것만
- 참고: 무대에 띄운 A안과 앱이 원래 그린 탭바는 홈 그림 테두리의 미세한 차이만 빼고 같다
- 미검증: 실제 Android·iOS 기기, 성능, Android 예상 모습의 움직임, 큰 글씨, 배지 두 자리와 99+, 낭독기, 휘슬·매치데이 타이머(열지 않음), Codex 검수 대기
