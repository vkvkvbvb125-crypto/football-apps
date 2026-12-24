# 구장 예약 바로가기와 예약 기록 연결

브랜치 `feature/venue-booking-link` (시작점 `feature/kakao-venue-map` f993e5db). 2026-12-25. 외부 연동 조사는 [research.md](research.md).

## 어떻게 동작하나

1. 팀장이 구장 정보에서 '예약하러 가기'를 누르면 바깥 브라우저(또는 그 서비스 앱)로 예약 페이지가 열린다.
2. 그 순간 앱은 뒤에 그 경기의 '구장 예약 기록'을 깔아 둔다. 돌아오면 구장, 경기 날짜와 시간, 아는 구장비와 예약 링크가 채워져 있다.
3. '기록 저장'을 눌러야 그 경기에 저장된다. 누르지 않으면 아무것도 남지 않는다. 구장비가 정산으로 이어지는 규칙은 그대로다.

**여는 주소.** 이 경기 기록 → 자주 가는 구장 → 같은 구장의 가장 최근 기록 순으로 팀이 적어 둔 `https` 주소를 찾는다. 없으면 카카오 검색에서 이름과 자리(100m 안)가 모두 같은 구장을 찾아 카카오맵 구장 페이지를 연다. 그것도 없으면 버튼 대신 '예약 주소를 모르는 구장이에요'라고 적는다. 이름으로 주소를 만들지 않는다.

**나가는 곳은 셋이다.**

| 나가는 곳 | 돌아오면 |
| --- | --- |
| 경기 상세·홈의 구장 정보(90) | 그 경기의 예약 기록 |
| 예약 기록에서 연 구장 찾기(37). 장소 미정 경기 | 고른 구장이 채워진 그 기록 |
| 경기 만들기·수정에서 연 구장 찾기(37) | 고른 구장이 채워진 양식. 경기를 저장하면 뜨는 안내의 '예약 기록하기'로 이어진다 |

| 상황 | 처리 |
| --- | --- |
| 예약하지 않고 돌아옴 | 창을 띄우지 않는다. 나가면 끝이고, 경기 상세 '구장 예약' 줄에 '예약했다면 눌러서 기록해 주세요'만 남는다 |
| 예약 중 앱이 꺼짐 | 어느 경기에서 나갔는지만 기기에 둔다. 다시 켜면 위의 줄로 이어진다. 로그아웃하면 지운다 |
| 다른 구장으로 바꿈 | 예전 구장의 대관비·번호·링크를 새 구장에 채우지 않는다. 예전 기록이 있으면 무엇이 바뀌는지 적는다 |
| 두 번 누름 | 한 번만 저장한다. 경기마다 기록은 하나다(기존 서버 규칙) |
| 그사이 다른 팀장이 먼저 기록 | 한 번 멈추고 그 내용을 알린다. 다시 누르면 바꾼다 |
| 돌아온 순간 연결이 끊김 | 쓰던 칸을 지우지 않는다 |
| 페이지를 못 엶 | 안내하고 그 자리에 있는다 |
| 서버에 예약 표가 없음 | 예약 페이지는 열린다. 기록 화면은 '아직 예약을 기록할 수 없어요'라고 적고, 소용없는 '다시 시도'를 보이지 않는다 |

권한은 그대로다. '예약하러 가기'와 기록은 팀장에게만 보인다. 결제는 연결하지 않았고 서버 변경(SQL)도 없다.

## 달라진 기존 동작

- 예약 상태 글자를 '예약 완료/예약 전'에서 **'기록 있음/기록 전'**으로 바꿨다. 앱은 실제 예약 여부를 모른다.
- 예약 링크는 이제 `https`만 받고 연다. 전에 `http`로 적은 기록은 고쳐 적어야 다시 저장된다.
- 자주 가는 구장으로 경기를 만들면 대관비가 저절로 기록되던 규칙은 그대로다. 단, **예약하러 다녀온 구장이면 그 날짜의 경기는 저절로 기록하지 않고** 팀장이 확인하게 했다.

## 파일

- 주소 고르기·열기 `src/features/booking/bookingLink.ts:16` `:23` `:45`
- 버튼 `src/features/booking/VenueBookingAction.tsx:14` `:47`
- 다녀온 경기 기억 `src/features/booking/bookingVisit.ts:27`, 기록 비교 `src/features/booking/bookingRecord.ts`
- 채워진 기록·중복 막기 `src/features/booking/BookingScreen.tsx:42` `:100` `:106`
- 표가 없는 서버 `src/features/booking/bookingStore.ts:107`
- 구장 정보 `src/features/home/components/VenueInfoSheet.tsx:22`, `src/features/attendance/components/VenueDetailSheet.tsx:34`
- 이어지는 화면 `src/features/attendance/screens/MatchDetailScreen.tsx:166` `:251`, `MatchFormScreen.tsx:170`, `src/features/home/screens/HomeScreen.tsx:432`
- 점검 `scripts/check-booking-visit.mjs`, `scripts/kickday-preview/motion.mjs`의 '구장 예약: 나갔다 돌아와 기록'

## 캡처

390폭, 헤드리스. 구장과 예약 주소(`booking.example.com`)는 미리보기 예시다.

| 파일 | 내용 |
| --- | --- |
| [01-venue-book](captures/01-venue-book.png) | 경기의 구장 정보, 예약 버튼 |
| [02-finder-book](captures/02-finder-book.png) | 구장 찾기의 구장 정보, 예약 버튼 |
| [03-venue-place](captures/03-venue-place.png) | 예약 주소는 모르고 카카오맵 구장 페이지는 아는 구장 |
| [04-venue-unknown](captures/04-venue-unknown.png) | 예약 주소가 없는 구장 |
| [05-back-filled](captures/05-back-filled.png) | 돌아온 뒤 채워진 기록 |
| [06-not-booked](captures/06-not-booked.png) | 저장하지 않고 나온 경기 상세 |
| [07-saved-linked](captures/07-saved-linked.png) | 저장 뒤 경기와 연결된 모습 |
| [08-made-match](captures/08-made-match.png) | 경기를 만든 뒤 이어지는 안내 |
| [09-no-table](captures/09-no-table.png) | 서버에 예약 표가 없을 때 |

## 검사 결과

- `tsc` 통과, `scripts/check-*` 54개 통과.
- 새 점검은 코드를 일부러 망가뜨린 11가지(주소 규칙, 다른 구장, 두 번 저장, 덮어쓰기, 저절로 기록 등)를 모두 잡았다.
- motion 30개: 첫 전체 실행은 모두 통과. 최종 빌드의 전체 실행 두 번에서는 각각 4개, 3개가 실패했다. '구장 시트', '탭 전환', '소개', '늦게 온 자료'이고, 하나씩 두 번 돌리면 모두 통과했다. 프레임을 재는 항목이고 그때 CPU가 100%였다. 새 항목은 매번 통과했다.
- Android 내보내기 통과. 390×844와 360×640에서 글자 겹침·잘림·44 미만 터치 없음.

## 확인하지 못한 것

- 진짜 휴대폰에서 나갔다 돌아오기(iPhone·Android), 앱을 강제로 끈 뒤 이어지기
- 진짜 예약 사이트와 카카오 장소 검색에 이어진 모습. 미리보기는 주소를 열지 않고 적어만 둔다
- 진짜 서버에 저장하기. 로컬 데이터베이스와 가짜 응답으로만 확인했다
