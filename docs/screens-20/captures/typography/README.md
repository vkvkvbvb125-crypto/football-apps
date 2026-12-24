# 글꼴: Pretendard 정리 (CEO 지시 2026-12-24)

## 이전 폰트
앱은 이미 Pretendard 를 쓰고 있었다 (`src/lib/fonts.ts` + `src/components/nativeText.tsx` 래퍼, OTF 5벌: Regular·Medium·SemiBold·Bold·ExtraBold).
문제는 폰트가 아니라 쓰는 방식이었다: 크기 31가지(0.5 단위 5종 포함), 굵기 400~900 혼재(800·900 이 144곳, 실제로는 Bold 로 나감), 고정폭 숫자는 37곳만.

## 라이선스 (원문 확인)
SIL Open Font License 1.1 — https://github.com/orioncactus/pretendard/blob/main/LICENSE
"The fonts, including any derivative works, can be bundled, embedded, redistributed and/or sold with any software" — 무료, 상업 앱 내장 배포 가능.
조건: 폰트 파일만 따로 팔지 않기, 저작권 고지와 라이선스를 함께 둘 것 → `assets/fonts/LICENSE-Pretendard-OFL.txt` 추가. 'Pretendard' 는 예약 이름이라 파일을 고쳐 배포할 때는 이름을 바꿔야 함(이번엔 원본 그대로).

## 넣은 굵기와 크기 변화
Regular 400 · Medium 500 · SemiBold 600 · Bold 700 (4벌). ExtraBold 800 은 뺐다 (굵기 상한 700, 쓰던 곳은 GradientText 하나 → Bold).
- 폰트 파일: 7,887,296 → 6,318,784 바이트 (−1,568,512, −19.9%)
- 웹 번들 전체(expo export, 미리보기): 14,578,193 → 13,008,805 바이트 (−1.57MB). 앱(AAB)에도 같은 OTF 가 들어가므로 같은 양이 준다.

## 굵기·크기 체계 (src/theme.ts `font`, DESIGN.md 표와 같음)
| 역할 | 토큰 | 크기/줄높이/굵기/자간 |
|---|---|---|
| 큰 숫자 | 화면별 | 32~92 / 700 / 약 -4% |
| 히어로 | hero | 26/32/700/-0.8 |
| 큰 제목 | title | 24/32/700/-0.6 |
| 화면 제목 | screenTitle | 21/28/700/-0.5 |
| 시트·섹션 제목 | sheetTitle | 20/28/700/-0.4 |
| 카드 안 섹션 | section | 17/24/700/-0.3 |
| 목록·카드 제목 | itemTitle | 16/22/700/-0.3 |
| 행 제목 | rowTitle | 15/20/700/-0.2 |
| 작은 제목·보조 버튼 | cardTitle | 14/20/700/-0.1 |
| 본문 | body | 14/20/500 (13→14, 읽기 편하게) |
| 글자 링크 | link | 13/600 |
| 보조 | meta | 12/400 (600→400, 가볍게) |
| 라벨·배지 | label | 11/600 |
| 입력칸 | input | 15/500 |
| 주 버튼 | button | 16/700 |
| 칩·세그먼트 | control | 13/700 |
meta·label·link·control 은 칩·배지 높이를 안 바꾸려고 줄 높이를 비워 둔다.

토큰으로 옮긴 곳: 홈(13), 팀(21), 매치데이(22), 탭 머리(8 — 알림 패널 포함), 숫자 띠 라벨, 설정·마이페이지 행 제목.
앱 전체 기계적 정리: 굵기 800·900 → 700 (144곳, 보이는 굵기 같음), 크기 11.5/12.5 → 12, 13.5/14.5 → 14, 15.5 → 16.

## 고정폭 숫자
`nativeText` 의 Text·TextInput 이 기본으로 `fontVariant: ['tabular-nums']` 를 깐다 → 금액·시간·인원·퍼센트·스코어·D-day 가 모든 화면에서 고정폭. 한글·영문 글자에는 영향 없음.

## 확인
잘림·넘침: 캡처 8장(홈·매치데이 3단계·팀·설정·마이페이지·권한) 전체 높이로 확인 — 없음. 홈은 줄 높이를 정해 전체 높이가 2668→2716px(@2x) 늘었다.
노란 강조 글씨·아이콘 색·초록 버튼·행성 구·흰 제목/회색 보조 색은 그대로. 간격·터치 크기는 바꾸지 않았다(check-grid-8 통과).

## 2차 — 앱 전체 (CEO: 같은 역할은 앱 전체에서 같은 굵기·크기)
정산·일정·모든 시트/모달·로그인·회원가입·비밀번호·팀 설정·팀 시작·타이머까지 raw 글자 값(fontSize/fontWeight/letterSpacing/lineHeight)을 `...font.<역할>` 로 바꿨다 — 52개 파일, 약 420곳.
크기·굵기 → 역할: 26 hero · 24 title · 21 screenTitle · 18~20 sheetTitle · 17 section · 16 itemTitle(굵게)/input · 15 rowTitle(굵게)/input · 14 cardTitle(굵게)/body · 13 control(굵게)/body · 12 overline(600 이상)/meta · 11 이하 label.
새 단계 `overline` 12/600 — 입력칸 이름·작은 소제목. 12/600~700 라벨 약 80곳이 보조(400)로 가벼워지지 않게 따로 둠.
raw 로 남긴 것: 큰 숫자 표시(홈 시각·인원·회비, 매치데이 스코어, 정산 1인당·내 회비, 타이머, 초대 코드, 숫자 띠 값, 일정 날짜 숫자)와 온보딩 애니메이션 안 글자(화면 폭에 맞춰 계산), 아바타 이니셜(원 크기 비례).
캡처: `all-before/` · `all-after/` — 로그인, 설정, 정산(진행 중 정산 샘플 `&settle=1`), 정산 빈 화면, 일정, 경기 만들기 시트(`&open=create`), 참석 명단 시트, 홈, 팀, 매치데이 경기 후. 잘림·넘침 없음.

## 남은 것
없음(글자 토큰 기준). 큰 숫자 크기는 화면별로 다르게 둔 것이 의도 — 한 단계로 묶을지는 CEO 판단.
