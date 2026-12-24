# CEO 콘솔 작업 순서 — 알림 · 실시간 · 소셜 로그인

2026-12-25 기준. 위에서부터 차례로 하면 된다. 앞 단계의 결과를 뒤 단계에서 쓴다.

- **완료**: 근거가 있다. **확인 필요**: 콘솔에 로그인해야 보여서 우리가 확인하지 못했다. **할 일**: 아직 안 됐다.
- 메뉴 이름은 공식 문서에 적힌 그대로다. 문서로 확인하지 못한 이름은 `(메뉴 이름 문서 미확인)`이라고 적었다.
- 지금 앱은 카카오·네이버·구글 모두 **브라우저를 열어** 로그인한다. 그래서 **패키지명, 키 해시, SHA-1은 어느 로그인 콘솔에도 넣지 않아도 된다.**

## 키를 다루는 법

**비밀 키는 Slack, 채팅, 메일, 문서에 붙이지 않는다.** 나온 자리에서 복사해 넣을 콘솔에 바로 붙인다. 넣었으면 "넣었음"이라고만 알려 준다.

| 이름 | 종류 | 넣는 곳 |
| --- | --- | --- |
| 카카오 REST API 키 | 공개 (앱에 들어감) | EAS `EXPO_PUBLIC_KAKAO_REST_API_KEY`, Supabase `KAKAO_CLIENT_ID` (같은 값) |
| 카카오 클라이언트 시크릿 | **비밀** | Supabase `KAKAO_CLIENT_SECRET` |
| 카카오 JavaScript 키 (지도) | 공개 | EAS `EXPO_PUBLIC_KAKAO_MAPS_JS_KEY` |
| 네이버 Client ID | 공개 | EAS `EXPO_PUBLIC_NAVER_CLIENT_ID`, Supabase `NAVER_CLIENT_ID` (같은 값) |
| 네이버 Client Secret | **비밀** | Supabase `NAVER_CLIENT_SECRET` |
| 구글 Client ID | 공개 | Supabase의 Google 설정 |
| 구글 Client Secret | **비밀** | Supabase의 Google 설정 |
| `google-services.json` | 앱에 들어가는 설정 파일. 저장소에는 넣지 않는다 | EAS `GOOGLE_SERVICES_JSON` (파일) |
| Firebase 서비스 계정 키(JSON) | **비밀** | EAS의 FCM V1 자리. 올린 뒤 내 컴퓨터의 파일은 지운다 |

## 한눈에 보기

| 순서 | 할 일 | 비공개 테스트에 | 상태 |
| --- | --- | --- | --- |
| 1 | Firebase 설정 파일을 EAS에 넣기 | **필수** (푸시) | 할 일 |
| 2 | Firebase 비밀 키가 EAS에 있는지 | **필수** (푸시) | 완료(옛 기록). 지금도 있는지 확인 필요 |
| 3 | Supabase 돌아올 주소와 인증 메일 | **필수** (로그인) | 확인 필요 |
| 4 | 카카오 콘솔 | **필수** (카카오를 켤 때) | 확인 필요 |
| 5 | 네이버 | 건너뜀 | 버튼을 숨김. 10번으로 옮김 |
| 6 | 구글 콘솔 | **필수** (구글을 켤 때) | 켜져 있음. 세부는 확인 필요 |
| 7 | 서버 작업 승인 | **필수** | 승인 대기 |
| 8 | 빌드 번호 확인 → 새 빌드 → Play에 올리기 | **필수** | 할 일 |
| 9 | 휴대폰으로 확인 | **필수** | 할 일 |
| 10 | 네이버 로그인 켜기와 검수, 구글 브랜드 확인 | 나중 (정식 출시 전) | 할 일 |
| 11 | Play 앱 서명 키 지문 | 나중 (지금은 쓸 곳 없음) | 첫 업로드 뒤에 나옴 |
| 12 | iOS | 나중 | 하지 않음 |

---

## 1. Firebase 설정 파일을 EAS에 넣기 — 필수 · 할 일

이 파일이 없으면 Android 앱이 알림 받을 주소를 만들지 못한다. 앱 코드는 준비됐다. 파일만 넣으면 다음 빌드부터 켜진다.

**1-1. 파일 받기**
1. https://console.firebase.google.com 에서 프로젝트 **`kickday-edf2e`** 를 연다. (옛 브랜치에 있는 설정 파일에서 확인한 이름이다. 새 프로젝트를 만들지 않는다.)
2. **Project settings(프로젝트 설정)** → **Your apps(내 앱)** 카드 → 패키지 이름 **`com.kickday.app`** 을 고른다.
3. **google-services.json** 을 누르면 파일이 받아진다.

**1-2. EAS에 넣기**
1. https://expo.dev 에서 계정 **`qiawns00`** 의 프로젝트 **`futsal-club`** 을 연다.
2. **Project settings → Environment variables → Add Variables**
3. 이렇게 넣는다. (종류와 파일 고르는 칸의 정확한 이름은 문서 미확인)
   - 이름: `GOOGLE_SERVICES_JSON`
   - 종류: 파일(file) — 받은 `google-services.json`을 고른다
   - 공개 범위: `Secret`
   - 환경: `production` (개발용 앱으로도 알림을 볼 거면 `development`도)
4. 저장한다.

**확인:** 목록에 `GOOGLE_SERVICES_JSON`이 보인다.

문서: [Firebase 설정 파일 받기](https://support.google.com/firebase/answer/7015592) · [EAS 환경 변수](https://docs.expo.dev/eas/environment-variables/manage/)

## 2. Firebase 비밀 키(FCM V1)가 EAS에 있는지 보기 — 필수 · 완료(옛 기록)

근거: `feature/landing-v3`의 `docs/session-2026-08.md`에 "등록했고 발송·수신까지 확인"이라고 적혀 있다. 지금도 남아 있는지는 우리가 볼 수 없다.

1. https://expo.dev → `futsal-club` → **Project settings → Credentials → Android** → `com.kickday.app`
2. **Service credentials → FCM V1 service account key** 에 키가 있는지 본다. **있으면 끝.** 키의 프로젝트가 `kickday-edf2e`인지도 본다. 1번 파일과 프로젝트가 다르면 알림이 가지 않는다.
3. 없으면 Firebase → **Project settings → Service accounts → Generate new private key → Generate key** 로 JSON을 받는다. **비밀 키다.**
4. 2의 자리에서 **Add a service account key** 를 눌러 올리고 **Save**. 내 컴퓨터의 파일은 지운다.

문서: [Expo FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/)

## 3. Supabase 주소와 인증 메일 — 필수 · 확인 필요

**3-1. 로그인 뒤 돌아올 주소**
1. https://supabase.com/dashboard/project/_/auth/url-configuration 에서 킥데이 프로젝트를 고른다.
2. **Redirect URLs** 에 아래 셋이 모두 있는지 보고, 없는 것을 넣는다.
   ```
   kickday://auth-callback
   https://kickday.app/auth/confirm
   https://kickday.app/auth/reset
   ```
   첫 줄이 없으면 구글 로그인을 해도 앱으로 돌아오지 않는다. 뒤의 둘은 가입 확인과 비밀번호 재설정 메일이 쓴다.

**3-2. 인증 메일**
이메일로 가입하면 확인 메일을 눌러야 한다(공개 설정에서 확인). Supabase 기본 메일은 **우리 조직 팀원의 주소로만 가고 한 시간에 2통**이다. 이대로면 테스터가 이메일로 가입할 수 없다.
1. https://supabase.com/dashboard/project/_/auth/smtp 에서 custom SMTP가 켜져 있는지 본다.
2. 꺼져 있으면 메일 발송 서비스의 서버 주소, 사용자, 비밀번호(**비밀**)를 넣고 켠다. 어떤 서비스를 쓸지는 CEO가 정한다.

문서: [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## 4. 카카오 콘솔 — 카카오를 켤 때 필수 · 확인 필요

https://developers.kakao.com → 킥데이 앱. **지도 키도 같은 콘솔이니 4-5까지 한 번에 끝낸다.**

**4-1.** **[카카오 로그인] → [사용 설정]** 의 상태를 **ON**. (꺼져 있으면 KOE004 오류)

**4-2.** **[앱] → [플랫폼 키] → [REST API 키]** 의 리다이렉트 URI에 넣는다. (한 글자라도 다르면 KOE006 오류)
```
https://kickday.app/auth/kakao
```

**4-3.** **[카카오 로그인] → [동의항목]** 에서 **닉네임**(`profile_nickname`)과 **프로필 사진**(`profile_image`)을 켠다. 이메일은 켜지 않는다.

**4-4. 키 옮기기**
- REST API 키(공개): EAS `production`에는 `EXPO_PUBLIC_KAKAO_REST_API_KEY`가 **이미 있다(완료, 이름으로 확인).** 값이 이 앱의 키와 같은지만 본다.
- 클라이언트 시크릿(**비밀**): **[앱] → [플랫폼 키] → REST API 키 [수정] → [보안] → [클라이언트 시크릿]**. **재발급하면 이전 값은 바로 못 쓴다.** 이미 있으면 재발급하지 말고 그대로 쓴다.
- https://supabase.com/dashboard/project/_/functions/secrets 에 `KAKAO_CLIENT_ID`(REST API 키와 같은 값)와 `KAKAO_CLIENT_SECRET`이 있는지 보고, 없으면 넣고 **Save**.

**4-5. 카카오 지도 키 — 자리만 표시**
> 다른 작업자가 정리하고 있다. **[앱] → [플랫폼 키] → [JavaScript 키]** 와 JavaScript SDK 도메인이 여기에 해당한다. 넣을 도메인은 그 작업의 문서를 따른다.
> EAS `production`에 `EXPO_PUBLIC_KAKAO_MAPS_JS_KEY` 이름은 이미 있다.

**중요:** 콘솔을 다 끝내도 **7-1(카카오 돌아오기 페이지 올리기) 전에는 카카오 로그인이 되지 않는다.** 2026-12-25에 주소를 열어 보니 소개 페이지가 나왔다.

문서: [카카오 로그인 설정](https://developers.kakao.com/docs/latest/ko/kakaologin/prerequisite) · [앱 설정](https://developers.kakao.com/docs/latest/ko/app-setting/app)

## 5. 네이버 — 지금은 건너뛴다

비공개 테스트에서는 네이버 버튼을 숨긴다(CEO 결정 2026-12-25). 콘솔과 EAS에서 할 일이 없다. 이미 넣은 값은 지우지 않는다. 다시 켤 때는 10번을 본다.

## 6. 구글 콘솔 — 구글을 켤 때 필수 · 켜져 있음, 세부 확인 필요

근거: Supabase 공개 설정에서 구글 로그인이 켜져 있다. 끝까지 로그인되는지는 해 보지 않았다.

1. Supabase → **Authentication → Providers → Google** 을 열고 화면에 보이는 **콜백 URL**을 복사한다. `https://<프로젝트>.supabase.co/auth/v1/callback` 모양이다.
2. https://console.cloud.google.com/auth/overview → **Clients** → 종류가 **Web application** 인 클라이언트 → **Authorized redirect URIs** 에 1의 주소가 있는지 본다. 없으면 넣는다. **Android 종류는 만들지 않아도 된다.**
3. **Client ID**(공개)와 **Client Secret**(**비밀**)이 1의 Supabase 화면에 들어 있는지 본다.
4. **Audience** 의 상태가 **Testing** 이면 등록한 100명만 된다. **Publish app** 을 눌러 **In production** 으로 바꾼다.

문서: [Supabase 구글 로그인](https://supabase.com/docs/guides/auth/social-login/auth-google) · [구글 앱 공개 상태](https://support.google.com/cloud/answer/15549945)

## 7. 서버 작업 승인 — 필수 · CEO 답이 필요

CEO가 콘솔에서 직접 누르지 않는다. **"승인"이라고만 답하면** 작업자가 진행한다. 1~6번과 따로 진행해도 된다.

| 번호 | 승인할 것 | 하지 않으면 |
| --- | --- | --- |
| 7-1 | `kickday.app`에 카카오 돌아오기 페이지 올리기. **지금 사이트와 합친 뒤에 올려야 한다.** 이 브랜치의 `web/`에는 카카오 페이지 하나뿐이라 그대로 올리면 나머지 페이지가 사라진다 | 카카오 로그인이 앱으로 돌아오지 않는다 |
| 7-2 | 운영 DB 상태 확인 → 백업 → 기존 마이그레이션 적용 ([순서](../closed-test/integration-report.md)) | 새 앱의 팀 만들기, 매치데이, 계정 삭제가 안 된다. 대기자 승격 알림도 안 간다 |
| 7-3 | `notify-team`, `kakao-login` 새 버전 배포 (`naver-login`은 네이버를 켤 때) | 보낸 사람 수가 틀릴 수 있고 앱을 지운 휴대폰에도 계속 보낸다 |
| 7-4 | `notify-promotion` 배포 (7-2 뒤). 지금 서버에 없다 | 대기하다 참석이 확정된 사람이 알림을 못 받는다 |
| 7-5 | [10번 SQL](../server-approval/10-realtime-more-tables.sql) — 공지, 투표, 알림함 실시간 (7-2 뒤) | 새 공지가 앱을 나갔다 와야 보인다. **나중에 해도 된다** |
| 7-6 | [11번 SQL](../server-approval/11-push-token-owner.sql) — 휴대폰 한 대에 알림 계정 하나 (7-2 뒤) | 같은 휴대폰을 쓴 앞사람의 알림이 계속 올 수 있다 |
| 7-7 | [04번 SQL](../server-approval/04-admin-only-columns.sql) — 멤버와 역할 실시간. **새 앱이 퍼진 뒤에만** | 팀장이 바뀐 것을 앱에 돌아올 때에야 안다. **나중에 해도 된다** |

7-4에서 CEO가 넣을 값이 둘 있다. Supabase의 **Vault**에 넣는다. (Vault 메뉴 경로 문서 미확인)
- `project_url`: `https://<프로젝트>.supabase.co` (공개)
- `notify_promotion_secret`: Supabase의 `sb_secret_…` 키 (**비밀**)

7-1을 미루려면 EAS `production`에서 `EXPO_PUBLIC_KAKAO_REST_API_KEY`를 뺀다. 카카오 버튼이 사라져 테스터가 막힌 버튼을 누르지 않는다.

**실시간 확인:** 7-2 뒤에 https://supabase.com/dashboard/project/_/database/publications 의 `supabase_realtime`에 `matches`, `attendance_votes`, `team_assignments`, `settlements`, `settlement_shares`, `match_bookings`가 들어 있어야 한다. CEO가 직접 켤 것은 없다.

## 8. 새 빌드와 Play — 필수 · 할 일

**1~6번을 끝내고 빌드한다.** EAS에 넣은 값은 새 빌드에만 들어간다. 이미 만든 빌드는 바뀌지 않는다.

1. **빌드 번호 확인.** 옛 빌드는 21, 새 빌드(2026-12-23)는 2였다. Play Console에서 이 앱에 올린 파일이 있는지 본다.
   - 올린 적이 없으면 그대로 진행한다.
   - 21이 올라가 있으면 2는 거절된다. 작업자에게 알려 주면 22부터 시작하게 맞춘다.
2. 작업자에게 "빌드 시작"이라고 알려 준다. `production` 환경을 쓴다. **`preview` 환경에는 값이 하나도 없어 그 빌드는 열리지 않는다.**
3. https://play.google.com/console 에서 앱을 만들고 비공개 테스트에 올린다. 자세한 것은 [Play 체크리스트](../closed-test/play-console-checklist.md)에 있다. 옛 기록에는 개발자 계정이 아직 없다고 되어 있다. **확인 필요.** 신원 확인에 며칠 걸릴 수 있으니 계정이 없으면 **1번과 함께 오늘 시작한다.**
4. 개인 계정이고 2023-11-13 뒤에 만들었다면 정식 출시 전에 테스터 12명이 14일 연속 참여해야 한다. ([문서](https://support.google.com/googleplay/android-developer/answer/14151465))

## 9. 휴대폰으로 확인 — 필수 · 할 일

Play에서 받은 앱으로, 휴대폰 두 대와 계정 두 개를 쓴다.

- [ ] 간편 로그인에 카카오와 Google만 보인다. 각각 로그인하고 앱으로 돌아온다
- [ ] 로그인 창을 닫으면 "취소했어요"가 나온다
- [ ] 알림을 허용한 뒤 다른 휴대폰에서 공지를 올리면 알림이 온다. 앱을 보고 있을 때와 닫았을 때 모두
- [ ] 알림을 누르면 공지사항 화면이 열린다
- [ ] 팀장이 경기를 취소하면 다른 휴대폰에 날짜, 시간, 구장이 적힌 알림이 온다. 누르면 알림함이 열린다
- [ ] 두 대를 켜 둔 채 한쪽에서 참석을 누르면 다른 쪽 숫자가 바뀐다

알림이 안 오면 1번 파일과 2번 키의 프로젝트가 같은지부터 본다.

---

## 나중에 할 것

**10. 정식 출시 전**

**10-1. 네이버 로그인 켜기**

https://developers.naver.com → **Application → 내 애플리케이션** → 킥데이 앱

1. **API 설정** 탭
   - 서비스 URL: `https://kickday.app`
   - 네이버 로그인 Callback URL: `https://kickday.app/auth/naver` (이 페이지는 이미 열린다)
   - 제공 정보는 **별명**과 **프로필 사진**만 고른다.
2. **멤버관리** 탭 → 테스터의 네이버 ID를 넣는다. **검수 전에는 등록자, 관리자, 여기 넣은 테스터만 로그인된다.**
3. **Client ID**(공개): EAS `production`에 `EXPO_PUBLIC_NAVER_CLIENT_ID`가 **이미 있다(완료, 이름으로 확인).**
4. https://supabase.com/dashboard/project/_/functions/secrets 에 `NAVER_CLIENT_ID`(같은 값)와 `NAVER_CLIENT_SECRET`(**비밀**)이 있는지 보고, 없으면 넣는다.

5. 작업자에게 "네이버 켜기"라고 알려 준다. 코드 한 곳(`src/features/auth/services/authService.ts`의 `SHOW_NAVER`)을 바꿔 새로 빌드한다. 콘솔만 바꿔서는 버튼이 나오지 않는다.
6. 테스터로 로그인되는 것을 확인하고 화면을 찍어 아래 검수를 요청한다.

문서: [네이버 로그인 검수](https://developers.naver.com/docs/login/verify/verify.md) · [애플리케이션 등록](https://developers.naver.com/docs/common/openapiguide/appregister.md)

**10-2. 검수와 브랜드 확인**
- **네이버 검수:** **네이버 로그인 검수 상태** 탭 → 검수 요청. 영업일 2~3일. 로그인 전 과정 화면, 로고, 이름이 필요하다. 10-1이 끝나야 화면을 찍을 수 있다.
- **구글 브랜드 확인:** https://console.cloud.google.com/auth/branding . 로그인 화면에 앱 이름과 로고를 보이려면 필요하다. 며칠 걸린다.

**11. Play 앱 서명 키 지문**
- 첫 파일을 Play에 올린 **뒤에** 나온다(옛 기록 기준, 공식 문서에는 시점이 없다).
- 자리: **Protected with Play → Play Store distribution → Manage Play app signing → App signing key** ([문서](https://support.google.com/googleplay/android-developer/answer/9842756))
- **지금은 넣을 곳이 없다.** 나중에 카카오톡 앱으로 바로 로그인하는 방식이나 `https://` 앱 링크를 붙일 때 쓴다. 신규 앱은 지문이 여러 개일 수 있으니 그때 모두 등록한다.

**12. iOS**
- 애플 개발자 계정, 애플 로그인, iOS 알림 키(APNs)가 필요하다. Android 비공개 테스트 뒤에 한다.
