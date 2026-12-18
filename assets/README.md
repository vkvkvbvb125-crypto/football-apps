# assets

## 디자인 파일 필요 (앱 아이콘)

`app.json`이 아래 파일을 가리키지만 저장소에 아직 없습니다. 이 파일이 없으면 `expo prebuild`/EAS Build가 실패합니다.
기존 에셋 중 정사각형 1024px 이상 원본이 없어서 새로 만들지 않았습니다. 디자이너가 아래 규격으로 넣어 주세요.

| 파일 | 규격 | 쓰는 곳 |
|---|---|---|
| `icon.png` | 1024×1024 PNG, **불투명**(투명 픽셀 없음), 모서리 둥글리기 없음 | `expo.icon` (iOS 앱 아이콘) |
| `android-icon-foreground.png` | 1024×1024 PNG, 투명 배경, 로고는 가운데 약 66% 안전영역 안 | `android.adaptiveIcon.foregroundImage` |
| `android-icon-background.png` | 1024×1024 PNG (단색이면 파일 없이 `backgroundColor: #07100D`만 써도 됨 → 그때는 `backgroundImage` 키 삭제) | `android.adaptiveIcon.backgroundImage` |
| `android-icon-monochrome.png` | 1024×1024 PNG, 단색 실루엣 + 투명 | `android.adaptiveIcon.monochromeImage` (Android 13 테마 아이콘) |
| `favicon.png` | 48×48 PNG | `web.favicon` |
| `notification-icon.png` | 96×96 PNG, **흰색 + 투명만** | `expo-notifications` 플러그인 `icon` — 받으면 `app.json`의 `./assets/icon.png`를 이 파일로 바꾸세요 (컬러 아이콘을 쓰면 Android 상태바에 흰 사각형으로 보임) |
| `splash-icon.png` (선택) | 1024×1024 PNG, 투명 배경 로고 | `expo-splash-screen` 플러그인에 `"image": "./assets/splash-icon.png", "imageWidth": 200` 추가 (지금은 배경색 `#07100D`만 지정) |

## 이미지 파일

| 파일 | 크기 | 쓰는 곳 |
|---|---|---|
| `onboarding-1.webp` | 1024×1536, WebP q85 (알파 유지) | 로그인 화면 (온보딩 그림은 코드로 그림: `src/features/onboarding/components`) |
| `soccer-ball.png` | 512×512 | 홈 히어로(표시 300pt) |
| `nav-ball.png` | 120×120 (40pt @3x) | 탭바 가운데 버튼 |
| `kickday_logo.png` | 128×134 | 팀 시작 화면 |
