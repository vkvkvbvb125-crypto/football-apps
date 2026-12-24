# 구장 예약 외부 연동 조사

조사일 2026-12-25. 로그인, 예약, 문의 발송은 하지 않고 공개된 페이지만 사람이 읽듯 열어 봤다. 예약 페이지를 자동으로 긁어 오는 방법은 검토하지 않았다.

표시: **[확인]** 공식 페이지에서 직접 봄 · **[검색]** 검색 결과에 나온 공식 페이지 내용으로, 직접 열어 보지는 못함 · **[추측]** 근거가 부족함

## 한 줄 결론

- **앱 안에서 빈 시간을 보고 바로 예약하는 '실시간 예약'은 지금 당장은 안 된다.** 살펴본 민간 예약처 어디에도, 다른 앱이 가져다 쓸 수 있는 공개 예약 API가 보이지 않았다. 제휴가 필요하다.
- **예약 페이지로 보내고, 돌아와 기록하는 것은 지금 된다.** 이번에 만들었다.
- **공개 API로 제휴 없이 쓸 수 있는 곳은 서울시 공공서비스예약뿐이었다.** 목록과 예약 페이지 링크까지다. 예약 자체는 서울시 사이트에서 해야 한다.

## 예약처별 표

| 예약처 | 공개 API | 제휴 창구 | 특정 구장으로 가는 링크 | 앱 링크 | 예약 완료를 우리에게 돌려주는 방법 | 약관·제한 |
| --- | --- | --- | --- | --- | --- | --- |
| **아이엠그라운드** | 찾지 못함 | 구장용 입점 문의만 있음 **[확인]** ([입점 안내][ig]). 앱끼리의 제휴 창구는 못 찾음. 대표번호 070-7825-3300 **[확인]** | `https://www.iamground.kr/futsal/detail/번호` **[검색]** ([예][ig807]) | 확인 못 함 | 찾지 못함 | 약관을 읽지 못했다. **`www`·`m` 사이트의 보안 인증서가 2026-10-18에 만료돼 있다 [확인]**. 휴대폰에서 링크를 열면 경고가 뜰 수 있다 |
| **플랩풋볼** | 약관에 'Open API'라는 말은 있으나 ([약관][plterm] 4조) 개발 문서는 찾지 못함 | 구장 제휴 supply@plabfootball.com, 마케팅·제휴 marketing@plabfootball.com **[확인]** ([사이트 아래쪽][plrent], [구장 제휴][plven]) | `https://www.plabfootball.com/stadium/번호` **[확인]** (주소가 열리는 것까지) | 앱 연결 파일이 비어 있어 웹으로 열림 **[확인]** ([iPhone][plaasa], [Android][plal]) | 찾지 못함 | 자동 접속 프로그램으로 서버에 부담을 주는 행위, 허락 없는 복제·배포 금지 **[확인]** ([약관][plterm]) |
| **네이버 예약** | [오픈 API 목록][nvapi]에 예약이 없음 **[확인]** | [네이버 제휴 제안][nvprop]의 '기술·API 제휴' **[확인]** | `booking.naver.com/booking/…/bizes/번호` 꼴로 알려져 있음 **[추측]**. 공식 설명을 못 찾음 | 확인 못 함 | 찾지 못함 | 허락 없이 봇·스크래퍼로 이용하는 것 금지 **[확인]** ([약관][nvterm]). 예약 사이트는 검색 로봇도 막아 둠 **[확인]** ([robots][nvrob]) |
| **카카오맵 (장소 페이지)** | 장소 검색 API 있음 **[확인]** ([문서][kklocal]). 예약 정보는 없음 | – | `https://map.kakao.com/link/map/장소번호` **[확인]** ([카카오 안내][kkurl]) | iPhone에서 카카오맵 앱으로 연결되도록 등록돼 있음 **[확인]** ([파일][kkaasa]) | 없음 | 받은 자료를 저장해 두고 옛것을 그대로 쓰면 안 됨 **[확인]** ([운영정책][kkterm]) |
| **카카오톡 예약하기** | 공개 예약 API는 찾지 못함 | 구장이 직접 입점하거나 공식협력사를 거침 **[확인]** ([안내][kkbook], [입점][kkbook2]) | 확인 못 함 | 확인 못 함 | 찾지 못함. 공식협력사는 자기 시스템의 상품을 연결할 수 있음 **[확인]** | 협력사 조건은 공개돼 있지 않음 |
| **서울시 공공서비스예약** | **있음. 무료, 이용허락 제한 없음 [확인]** ([서울 열린데이터][sl], [공공데이터포털][dgk]). 이름·분류·상태·접수 기간·좌표·전화·예약 주소가 들어 있음 | 담당 02-2133-2986 **[확인]** | `https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?rsv_svc_id=번호` **[확인]** (API의 `SVCURL`) | 웹 | 없음. 빈 시간표도 API에 없음 **[확인]** | 예약은 서울시 사이트에서 로그인해서 해야 함 **[확인]** |
| **공유누리 (전국 공공시설)** | 있음. 체육시설 목록 API가 따로 있음 **[확인]** ([목록][es], [공공데이터포털][esdgk]). 다른 자원 API에는 '해당기관 예약 URL' 칸이 있음 **[확인]** ([회의실][es12]) | 인증키 신청 뒤 담당자 승인, 하루 1,000건 **[확인]** | 기관마다 다름 | 웹 | 찾지 못함 | 기관마다 자료가 얼마나 채워져 있는지는 확인 못 함 |
| **지자체 통합예약 (안양·시흥·김해·대구·세종 등)** | 하나씩 보지 않음 | 각 지자체 | 사이트마다 다름 | 웹 | – | 공유누리가 이 사이트들로 연결함 **[확인]** |
| **구장 자체 누리집·전화** | – | 구장 | 팀장이 직접 적은 주소 | – | – | – |

서울시 API를 예시 키로 한 번 불러 보니 풋살장 항목이 100건 나왔다 **[확인]**. 다만 '12월 평일 월드컵난지천공원 풋살장'처럼 **달마다 항목이 새로 생겨서**, 한 번 저장한 주소는 다음 달에 쓸모없어질 수 있다.

### 약관에서 특히 볼 것

- **화면 끼워 넣기.** 남의 예약 페이지를 우리 앱 화면 안에 띄우는 것을 허락한다는 문구는 어디에서도 못 찾았다. 그래서 늘 바깥 브라우저나 그 서비스의 앱으로 연다.
- **단순히 링크로 보내는 것**을 막는 문구는 읽은 약관(플랩, 네이버, 카카오)에서 못 봤다. 법률 검토를 한 것은 아니다.

## 단계별 추천

### 지금 가능
1. **예약 페이지로 보내고 돌아와 기록하기** (이번에 구현). 팀이 적어 둔 예약 주소를 쓰고, 모르면 카카오맵 구장 페이지를 연다.
2. **서울시 풋살장 예약 안내.** 공개 API로 접수 중인 풋살장과 예약 주소를 구장 찾기에 넣을 수 있다. 제휴는 필요 없고 인증키 발급과 서버 함수가 필요하다. 이번에는 만들지 않았다.

### 제휴가 있어야 가능
3. **빈 시간 보여 주기.** 예약처가 빈 시간 자료를 줘야 한다.
4. **예약이 되면 저절로 기록.** 예약처가 예약 완료를 우리 서버로 알려 주거나, 앱으로 돌아올 때 예약번호를 붙여 줘야 한다.
5. **앱 안에서 예약과 결제.** 3·4에 더해 결제·환불 책임까지 정해야 한다. 가장 나중이 맞다.

제휴 상대는 풋살장 예약이 본업인 **아이엠그라운드와 플랩풋볼**부터가 좋겠다. 네이버는 다루는 업종이 넓어 뒤로 미루는 편이 낫다. 이 순서는 내 판단이다.

### 하지 않는 게 나음
- 예약 페이지를 자동으로 읽어 빈 시간 가져오기. 약관에 걸리고 화면이 바뀌면 깨진다.
- 사용자의 예약처 아이디·비밀번호를 받아 대신 예약하기.
- 예약 페이지를 앱 화면 안에 끼워 넣기.
- 페이지를 열어 봤다고 '예약 완료'로 저장하기. 실제 예약 여부를 앱은 알 수 없다.
- 구장 이름으로 예약 주소를 짐작해 만들기.

## 제휴를 하려면 CEO가 할 일

| 어디에 | 무엇을 요청 |
| --- | --- |
| 플랩풋볼 supply@plabfootball.com (구장), marketing@plabfootball.com (제휴) | 아래 네 가지 |
| 아이엠그라운드 070-7825-3300 (평일 10:00~19:30) 또는 카카오톡 채널 | 제휴 담당자 연결, 아래 네 가지, **사이트 인증서 만료 알림** |
| 네이버 [제휴 제안][nvprop] → 기술·API 제휴 | 네이버 예약 외부 연동이 가능한지 |
| 서울 열린데이터광장 | 인증키 발급 (제휴 아님) |

요청할 네 가지:
1. 구장 목록과 구장별 예약 주소를 받아 우리 앱에서 링크로 써도 되는지
2. 날짜별 빈 시간과 가격을 읽는 API
3. 예약·변경·취소를 우리 서버로 알려 주는 방법. 안 되면 예약이 끝난 뒤 `https://kickday.app` 주소로 예약번호와 함께 돌아오게 하는 방법
4. 수수료, 환불 책임, 개인정보를 누가 어떻게 다루는지

## 확인하지 못한 것

- 아이엠그라운드 약관과 구장 페이지 (인증서 만료로 열지 않음)
- 네이버 예약 구장 주소의 공식 형식, 예약처 앱을 깐 휴대폰에서 링크가 앱으로 열리는지
- 어느 예약처든 공개하지 않은 제휴용 API가 있는지. 물어봐야 안다
- 공유누리 체육시설 자료에 풋살장이 얼마나 들어 있는지
- 그 밖의 작은 예약 앱은 검색에서 공식 자료가 나오지 않아 표에 넣지 않았다

[ig]: https://web.iamground.kr/entertheapp
[ig807]: https://www.iamground.kr/futsal/detail/807
[plterm]: https://policy.plabfootball.com/term
[plrent]: https://www.plabfootball.com/?tab=stadium
[plven]: https://www.plabfootball.com/partners/venue
[plaasa]: https://www.plabfootball.com/.well-known/apple-app-site-association
[plal]: https://www.plabfootball.com/.well-known/assetlinks.json
[nvapi]: https://developers.naver.com/products/intro/plan/plan.md
[nvprop]: https://www.navercorp.com/company/partnership
[nvterm]: https://policy.naver.com/rules/service.html
[nvrob]: https://booking.naver.com/robots.txt
[kklocal]: https://developers.kakao.com/docs/ko/local/dev-guide
[kkurl]: https://apis.map.kakao.com/web/guide/
[kkaasa]: https://map.kakao.com/.well-known/apple-app-site-association
[kkterm]: https://developers.kakao.com/terms/ko/site-policies
[kkbook]: https://kakaobusiness.gitbook.io/main/tool/booking
[kkbook2]: https://kakaobusiness.gitbook.io/main/tool/booking/pc/undefined
[sl]: https://data.seoul.go.kr/dataList/OA-2266/S/1/datasetView.do
[dgk]: https://www.data.go.kr/data/15134352/openapi.do
[es]: https://www.eshare.go.kr/OpenApi/Info/list.do
[esdgk]: https://www.data.go.kr/data/15076179/openapi.do
[es12]: https://www.eshare.go.kr/OpenApi/Info/detail.do?svcNo=12
