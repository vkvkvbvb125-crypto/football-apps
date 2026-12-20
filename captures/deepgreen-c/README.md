# 딥그린 절제형(C) 시안 — 전/후 캡처

- 기준(전): origin/master `f0b0e8b`. 홈·일정·매치데이·스코어·정산·팀·구장 찾기는 `captures/login-ui/master-screens/`(같은 커밋, 목 데이터 앱 실제 화면)를 그대로 복사했습니다. 로그인·온보딩은 master 웹 빌드를 헤드리스로 새로 찍었습니다(로그아웃 상태).
- 시안(후): `design/mock-c/index.html` 정적 HTML 시안. **앱 코드는 바꾸지 않았습니다.** `node design/mock-c/capture.mjs captures/deepgreen-c`(playwright-core, 헤드리스 Chromium)로 찍었습니다.
- 해상도: 모두 390×844, 2배율(780×1688). 화면·마우스·키보드는 쓰지 않았습니다.
- 폰트: Pretendard(OFL 1.1) 4종을 시안 폴더에 넣었습니다(앱과 같은 글꼴).

| 화면 | 전 | 후 |
|---|---|---|
| 홈 | before/home.png | home.png |
| 일정 | before/schedule.png | schedule.png |
| 행성 매치데이(팀 나누기) | before/planet-matchday.png | planet-matchday.png |
| 기록 · 스코어 | before/record-score.png | record-score.png |
| 기록 · 정산 | before/record-settlement.png | record-settlement.png |
| 팀 | before/team.png | team.png |
| 구장 찾기 | before/venue-finder.png | venue-finder.png |
| 로그인 | before/login.png | login.png |
| 온보딩 | before/onboarding.png | onboarding.png |

## 토큰
- 색: 배경 `#08130F` · 올린 면 `#0D1A15` · 구분선 `#18261F` · 버튼/입력 테두리 `#243630` · 글자 `#EEF2F0 / #A7B3AD / #77857E / #4E5C55` · 포인트 `#3FD37F`(위 글자 `#04110A`) 하나만.
- 글자(Pretendard): 화면 제목 26/700 · 큰 수치 28–64/700(고정폭 숫자) · 섹션 15/700 · 행 제목 15/600 · 메타 13/400–500 · 라벨 12/600 · 탭 10.5/500.
- 간격: 좌우 20 · 섹션 위 28 · 행 높이 46–52 · 버튼 48(로그인·온보딩 52) · 모서리 8(작은 버튼 6). 그림자·그라데이션·블러 없음.

이 브랜치는 캡처 전용 고아 브랜치입니다. 병합·PR·배포 대상이 아닙니다.
