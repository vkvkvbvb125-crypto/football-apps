# 양자 점 공 — 실제 앱 코드 적용 (feature/split-layout 00ed515)

시안 `captures/planet-rings`(선 없이 초록 점 동심원, 중심 밝음, 흩어졌다 모임)를 앱 코드에 넣었다. 홈 행성과 하단 네비 가운데 공이 같은 렌더러·같은 움직임을 쓴다. 분리 배치·Pretendard·배경 A·기존 색은 그대로, 강조 색 추가 없음.

## 파일
- `quantum-dots-home.mp4`: 홈 화면 전체(배경 A), 7초, 30fps, 390x844 2배율.
- `sheet.png`: 1.2초 간격 6장 — 위 홈 행성 2배 확대, 아래 네비 가운데 3배 확대.
- `home-orb-*.png`: 홈 행성 확대 연속 캡처 6장. `nav-orb-*.png`: 네비 가운데 확대 연속 캡처 6장.
- `home-full-*.png`: 같은 순간의 홈 전체 화면 6장.
- `reduced-motion-still.png`: 동작 줄이기 켰을 때(GL 없이 SVG 점 정지 그림).
- `capture.mjs`: 캡처 스크립트.

## 코드
- 새 파일 `src/components/DotOrb.tsx`: 점 배치 + 정지 그림 + 컴포넌트. 홈 7겹 약 520점, 네비 3겹 약 60점(점 크기 2.8배).
- 새 파일 `src/components/dotOrbRenderer.ts`: 기존 three.js(+expo-gl) 위 점 셰이더. 7초 주기, 30fps 고정, 멈춤/이어가기.
- `OrbSurface.tsx`: 네트워크 구 외에 점 공도 그리고 `running`으로 멈출 수 있게. 온보딩은 동작 그대로.
- `NetworkOrb.tsx`: `useMotion` 내보내기만.
- `HomeScreen.tsx`: `PlanetStill` → `DotOrb` (다른 탭이면 멈춤). 행성 뒤 글로우 원은 뺌(점만).
- `MainTabNavigator.tsx`: 가운데 `PlanetStill` → `DotOrb` (링 안쪽 44pt).
- 새 의존성 없음.

## 검사
- `tsc --noEmit` 통과, `node scripts/checks.mjs` 24개 모두 통과.

## 캡처 방법
헤드리스 Chromium(SwiftShader), 저장소 미리보기 진입점 `scripts/matchday-preview` `?tab=home&phase=pre`, 시각 2026-12-22 20:20 KST, 가짜 시계 1/30초씩, 외부 요청 차단.

## 남은 문제
- 실기기(Android 저사양·iOS, expo-gl) 성능·모양 미확인 — 웹 캡처만.
- 홈 탭에서는 GL 화면 2개(홈+네비)가 동시에 돈다. 네비 공은 앱이 켜져 있으면 모든 탭에서 돈다(30fps, 약 60점).
- 매치데이 화면 행성·온보딩 구·정지 이미지 `planet.png`는 예전 네트워크 구 그대로(이번 범위 밖).
- PR·병합·배포 없음.
