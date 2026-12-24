# 폰 웹 미리보기 (iPhone Safari)

실제 `App.tsx` 를 웹으로 빌드해 링크·QR 로 연다. 서버 호출은 `fakeServer.ts` 가 브라우저 안(localStorage)에서 대신 받는다. 운영 Supabase·외부 API 에는 요청이 나가지 않는다.
키·주소·빌드·로그는 저장소 밖 `%LOCALAPPDATA%\kickday-phone-preview` 에만 있다. **전체 링크와 키를 커밋하지 않는다.**

## 명령 (저장소 루트에서)

| 할 일 | 명령 |
| --- | --- |
| 내용 바꾸기 (주소 그대로) | `node scripts/phone-preview/preview.mjs update <커밋 또는 작업공간 폴더>` |
| 켜기 (새 주소·새 키, 최대 72시간) | `node scripts/phone-preview/preview.mjs start` |
| 주소·종료 시각 보기 | `node scripts/phone-preview/preview.mjs status` |
| 끄기 | `node scripts/phone-preview/preview.mjs stop` |
| 켜진 링크를 WebKit 으로 전부 눌러 보기 | `node scripts/phone-preview/verify.mjs [묶음 이름…]` |

- 묶음이 끝날 때: `update ../butterfish` (커밋 안 한 변경까지 포함) 또는 `update feature/kickday-kit-full` (커밋된 것만). 그 작업공간은 읽기만 한다. 폰에서는 새로고침하면 된다.
- 검증한 빌드만 올리기: `KICKDAY_PREVIEW_HOME` 을 다른 폴더로 두고(`bin`·`tools` 는 원래 폴더로 정션) `update` → `start 3` → `verify.mjs`. 통과하면 이 환경변수 없이 `preview.mjs adopt <그 폴더>` 로 같은 빌드를 공개 주소에 올린다.
- `SEED_VERSION` 을 올리면 폰에 남은 예전 예시 데이터는 버려지고 새 예시로 시작한다 (폰에서 눌러 둔 투표·기록도 처음으로).
- 빌드 결과에 실제 `.env` 값·Supabase 주소·키 모양·소스맵이 있으면 교체하지 않고 멈춘다.
- 패키지가 바뀐 커밋은 `pnpm install` 을 마친 작업공간 폴더로 지정한다.

## 주소 값

- `?role=admin` 팀장 · `?role=member` 팀원 (데이터는 따로 저장)
- `&today=1` 다음 경기를 오늘로 → 홈의 매치데이. 팀장은 편성(38)부터 시작해 기록(39)·종료(40)로 이어지고, 팀원은 2쿼터 진행 중(41)으로 열린다. 일정에서 어제 경기를 열면 자동 종료(42), 기록하다 새로고침하면 기록 복구(43). 날이 바뀌면 새 예시로 시작한다. 경기 없는 날(44)은 `&today=1` 없이. 예시 경기는 밤 8시 시작이라, 8시 전에 끝내고 "이 경기 정산하기"를 누르면 앱이 "정산할 경기가 없어요"를 보여 준다(시작 시각이 지난 경기만 정산하는 앱 규칙)
- `?start=1` 처음 쓰는 사람: 소개(1~8) → 로그인(10~16) → 권한(9) → 팀 만들기·초대 코드(17~19). 열거나 새로고침할 때마다 처음부터다. 팀장·팀원 자료와 섞이지 않는다
  - 넣은 이름·이메일·비밀번호는 메모리에만 있다가 사라진다 (보내지도 저장하지도 않는다). 오른쪽 위 점선 버튼 '예시로 채우기' 로 직접 넣지 않아도 된다. 이 버튼은 미리보기에만 있다
  - 재설정 메일 안내 화면에서는 그 버튼이 '메일 링크 누르기 (예시)' 가 되어 새 비밀번호 화면(16)으로 간다
  - 간편 로그인은 실제 서비스로 가지 않고 확인 창으로 묻는다 (취소 = 로그인 취소). 권한 창도 실제로 띄우지 않는다
  - 예시 초대 코드 `SAMPLE-01`. `&invite=1` 을 붙이면 초대 링크로 들어온 것처럼 코드가 채워진다
  - 오류 안내 보기: 로그인에 `wrong@example.com`(맞지 않음)·`unconfirmed@example.com`(가입 확인 전), 가입에 `exists@example.com`(이미 가입)
- 팀장과 팀원 화면은 자료가 이어져 있지 않다 (팀장 화면에서 넣은 골이 팀원 화면에 가지 않는다)
- `verify.mjs` 는 경기 시작·재개·쿼터 시작 버튼을 누르지 않고, 눌리려 하면 막고 실패로 적는다 (소리 금지)
- `?role=admin&open=1` · `?role=member&open=1` **미리보기에서만 되는 화면.** 공개 경기(73~79·81·88)와 가입 신청(84)이 열린 뒤의 모습이다. 이 기능의 서버(표·함수)는 아직 없고 지금 출시 빌드에는 입구도 없다. 기본 주소(`open=1` 없음)가 지금 앱과 같다
  - 예시 자료와 가짜 서버는 `open.ts` 에만 있다. 앱의 `openMatches`·`recruiting` 자리만 바꿔 끼우고 화면은 앱 코드 그대로다. 규칙은 `docs/server-approval/05`·`08` 을 따른다
  - 자료는 기본 주소와 따로 저장된다. 신청·채팅·신고는 이 브라우저 안에만 남고 아무에게도 가지 않는다
  - 화면에는 미리보기 표시가 없다. 주소에 `open=1` 이 있는지로 구분한다
- `?role=admin&today=1&fail=goal` 처음 넣은 골이 한 번 끊긴 뒤 서버에서 거절된다 → 경기 종료 창에서 결과 확정이 막히고, 그 골을 지우면 끝낼 수 있다. 다시 보려면 `&reset=1` 을 함께 붙인다
- `?role=admin&fail=team` 또는 `?start=1&fail=team` 팀은 만들어졌는데 답을 못 받는다 → '방금 만든 팀인가요?' 창. 열 때마다 한 번
- `&reset=1` 예시 데이터로 되돌리기
- `&offline=1` 서버에 닿지 않는 상태로 열기 (연결 오류 화면). 연 뒤에 비행기 모드를 켜면 오프라인 일정 화면

## 먼저 끊기는 경우

PC 꺼짐·재부팅·로그아웃·절전, 인터넷 끊김, cloudflared 종료. 다시 `start` 하면 주소가 바뀐다 (재부팅처럼 끄지 않고 끊긴 경우 키와 종료 시각은 그대로 이어진다).

## 준비 (새 PC 에서 한 번)

1. `%LOCALAPPDATA%\kickday-phone-preview\bin\cloudflared.exe` — https://github.com/cloudflare/cloudflared/releases 의 `cloudflared-windows-amd64.exe`. 릴리스의 SHA256 과 서명(Cloudflare, Inc.)을 확인한다.
2. `%LOCALAPPDATA%\kickday-phone-preview\tools` 에서 `npm i playwright qrcode jsqr pngjs` → `npx playwright install webkit`

## 새 화면이 새 표·RPC 를 쓰면

없는 표·함수는 실제 서버처럼 `PGRST205`·`PGRST202` 를 돌려준다. `fakeServer.ts` 의 `seed`·`FKS`·`rpc` 에 더하고, 모양이 바뀌면 `SEED_VERSION` 을 올린다.
