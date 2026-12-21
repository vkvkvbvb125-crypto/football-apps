# assets

## 앱 아이콘 (행성 중심)

`planet.png`(행성)에서 `python scripts/make-app-icons.py`로 생성. 행성 디자인을 바꾸면 스크립트를 다시 돌리면 된다.

| 파일 | 규격 | 쓰는 곳 |
|---|---|---|
| `icon.png` | 1024×1024, 불투명, 행성 82% | `expo.icon` |
| `android-icon-foreground.png` | 1024×1024, 투명, 행성 62%(안전영역 66% 안) | `android.adaptiveIcon.foregroundImage`, 스플래시 이미지 |
| `android-icon-background.png` | 1024×1024, `#07100D` + 초록 빛 | `android.adaptiveIcon.backgroundImage` |
| `android-icon-monochrome.png` | 1024×1024, 흰색+투명 | Android 13 테마 아이콘 |
| `notification-icon.png` | 96×96, 흰색+투명 | `expo-notifications` 플러그인 `icon` |
| `favicon.png` | 48×48 | `web.favicon` |

## 이미지 파일

| 파일 | 크기 | 쓰는 곳 |
|---|---|---|
| `soccer-ball.png` | 512×512 | 홈 히어로(표시 300pt) |
| `planet-surface.png` | 1600×382 | 홈 행성 자전 — 흐르는 표면(1200px마다 반복). `python scripts/make-planet-spin.py`로 생성 |
| `planet-shade.png` | 567×567, 투명 | 홈 행성 자전 — 멈춰 있는 음영·고리·입자. 같은 스크립트로 생성 |
| `kickday_logo.png` | 128×134 | 팀 시작 화면 |
