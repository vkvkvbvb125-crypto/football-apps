# 홈 행성 자전 — 영상과 연속 캡처

- 구현: `design/home-planet-spin` @ `b8ad619` (기준 origin/master `ad33500`)
- 실제 웹 빌드(`expo export -p web`), 헤드리스 Chromium, 390×844. 127.0.0.1 가짜 Supabase와 목 세션으로 실제 홈 화면을 띄웠습니다. 이름·경기는 모두 목 데이터이고 운영 DB에는 접속하지 않았습니다.

| 파일 | 내용 |
|---|---|
| `home-realtime.webm` | 홈 전체, 실제 시계로 녹화(31초, 앞 약 5초는 로딩) |
| `planet-closeup.webm` | 행성 확대 22초. 가상 시계로 한 프레임씩 찍어 30fps로 이은 것 |
| `home-00s` ~ `home-20s.png` | 홈 전체 0/5/10/15/20초 (가상 시계, 2배율) |
| `planet-00s` ~ `planet-20s.png` | 행성 확대 0/5/10/15/20초 (4배율) |
| `planet-strip-0-5-10-15-20s.png` | 위 다섯 장을 나란히 |
| `home-before-master.png` | 변경 전 홈 (master) |
| `other-screens/` | 다른 화면 변경 전(`before`)·후(`after`) |

- 0초와 20초 캡처는 픽셀까지 같습니다.
- 다른 화면: 경기 운영·로그인·온보딩은 전후 픽셀 일치. 일정·정산·팀은 하단 탭의 작은 행성에서만 최대 20/255 차이가 납니다. 같은 이미지·같은 코드이며, 홈에서 큰 `planet.png`를 쓰지 않게 되어 브라우저의 축소 캐시가 달라진 결과입니다(master 빌드에서 홈 행성만 숨겨도 똑같이 재현).
- 실기기 Android/iOS는 확인하지 않았습니다.
