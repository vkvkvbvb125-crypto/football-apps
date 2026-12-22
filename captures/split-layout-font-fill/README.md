# 분리 배치 보강 — Pretendard 바로잡기 + 구체 빛 배경 A + 빈 곳 채우기

- 전: origin/feature/split-layout a69c832
- 후: origin/feature/split-layout ccf4e7c
- 헤드리스 Chromium 웹 내보내기, 390x844 2배율, 시각 2026-12-22 20:20 KST 고정, 총무 화면, 외부 요청 차단
- 데이터: 저장소 미리보기 진입점(scripts/matchday-preview) 샘플. 전·후 같은 데이터. 홈은 `?tab=home&phase=pre`
- 창을 띄우거나 마우스·키보드 포커스를 쓰지 않았다

## 이미지 (왼쪽 전, 오른쪽 후)
- `00-font-zoom.png` 글자 굵기 확대 (홈 첫 화면 위쪽)
- `01·02` 홈 / `03·04` 경기 중(2쿼터) / `05·06` 경기 전 / `07·08` 경기 후 — 홀수는 첫 화면, 짝수는 전체 길이

## 폰트
Pretendard는 이미 전역 래퍼(src/components/nativeText.tsx)로 들어가 있었지만 웹에서 세 가지가 틀려 있었다.
1. 굵기 파일이 전부 weight=normal로 등록돼, fontWeight 600~800 글자에 브라우저가 가짜 굵게를 한 번 더 입혔다 (실제 ExtraBold보다 두껍게 번짐). 안드로이드도 같은 구조.
2. 굵기를 안 적은 안쪽 `<Text>`가 바깥 굵기를 잃고 Regular 파일로 떨어졌다 (홈 2곳, 경기 전 3곳).
3. `fontWeight: '900'`(골 점수)이 Regular로 떨어졌다.
후: 화면의 모든 글자가 Pretendard 굵기 파일 그대로(합성 없음), 안쪽 글자는 바깥 파일을 따른다.

## 배경
시안 `captures/split-layout-bg-glow`의 A(절제). 홈·매치데이에만. 구체 위치는 안전 영역 높이만큼 내린다.
