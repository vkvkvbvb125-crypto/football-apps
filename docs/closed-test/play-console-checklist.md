# Play Console 비공개 테스트 체크리스트

대상: `release/closed-test` 브랜치, Android 패키지 `com.kickday.app`.
빌드: `eas build -p android --profile production` → AAB (`eas.json` production에 `buildType: app-bundle`).

## 0. 앱 올리기 전에 (개발)

- [ ] 운영 DB 마이그레이션 적용 — [integration-report.md](integration-report.md#3-운영-db에-새로-적용해야-할-마이그레이션) 목록·주의사항대로. 백업 → 복사본 연습 → 적용
- [ ] Edge Function 배포 (`notify-team`, `notify-promotion`, `kakao-login`, `naver-login`, `search-places`, `fetch-weather`, `invite-redirect`)
- [ ] 푸시: Firebase `google-services.json` + FCM V1 키 EAS 등록 — [integration-report.md](integration-report.md#4-푸시-알림-준비-상태)
- [ ] 카카오·네이버·구글 콘솔 설정은 [ceo-console-steps.md](../launch-connect/ceo-console-steps.md) 순서대로. 지금 앱은 브라우저로 로그인하므로 패키지명·키 해시·SHA-1 등록은 필요 없다

## 1. 앱 만들기

- [ ] Play Console → 앱 만들기: 이름 `킥데이`, 기본 언어 한국어, 앱(게임 아님), 무료
- [ ] 개발자 프로그램 정책·미국 수출 법규 동의
- [ ] 첫 AAB는 Console에 **직접 업로드** (API·`eas submit`은 첫 업로드 뒤부터 가능)
- [ ] Play 앱 서명 사용 (기본값)

## 2. 스토어 등록정보

- [ ] 짧은 설명(80자), 자세한 설명(4000자)
- [ ] 앱 아이콘 512×512 PNG
- [ ] 그래픽 이미지 1024×500
- [ ] 휴대전화 스크린샷 2장 이상 (참고: `docs/closed-test/captures/`는 웹 미리보기라 실기기로 다시 찍을 것)
- [ ] 카테고리: 스포츠, 연락처 이메일

## 3. 앱 콘텐츠 (정책)

- [ ] **개인정보처리방침 URL**: `https://kickday.app/privacy` (2026-12-23 응답 200 확인)
- [ ] **계정 삭제**: 앱 안 삭제 있음(설정 → 계정 삭제) + 웹 삭제 요청 URL은 `https://kickday.app/delete-account/` (열리는 것 확인)
- [ ] **데이터 보안** 양식: 수집 항목(이름·이메일·사용자 ID·위치(검색 때만, 저장 안 함)·푸시 토큰·앱 활동), 전송 중 암호화 예, 삭제 요청 가능 예
- [ ] **콘텐츠 등급** 설문 (IARC) — 폭력·도박 없음, 사용자 간 소통(공지·투표) 있음
- [ ] 타겟층·콘텐츠: 만 14세 이상(약관 기준) 확인
- [ ] 광고 포함 여부: 없음
- [ ] 앱 액세스 권한: 로그인 필요 → **심사용 테스트 계정**(이메일·비밀번호) 제공
- [ ] 정부 앱/금융 기능 신고: 정산은 송금 대행 아님(계좌 안내만)으로 답변
- [ ] 위치 권한 사용 이유(포그라운드만)

## 4. 비공개 테스트 트랙

- [ ] 테스트 및 출시 → 비공개 테스트 → 트랙(기본 "Closed testing - Alpha") → 새 버전에 AAB 업로드
- [ ] 국가: 대한민국
- [ ] **테스터 이메일 목록** 만들기 (Gmail 주소, [tester-invite.md](tester-invite.md)로 모집)
- [ ] 버전 검토 제출 → 승인 뒤 **참여 링크** 복사해 테스터에게 전달
- [ ] 테스터가 링크에서 "테스터 되기" 동의했는지 Console에서 확인

## 5. 개인 개발자 계정이면 (2023-11-13 이후 만든 계정)

- [ ] 프로덕션 신청 전 **테스터 12명 이상이 14일 연속** 참여(동의+설치 유지) 해야 함
- [ ] 여유분으로 15명 이상 모집 (중간에 빠지면 14일이 다시 시작될 수 있음)
- [ ] 14일 동안 업데이트를 1~2번 올리고 피드백 반영 기록 남기기 (프로덕션 신청서에 질문 나옴)
- [ ] 14일 뒤 대시보드 → "프로덕션 액세스 신청"

## 6. 버전 관리

- `eas.json`: `appVersionSource: remote` + `autoIncrement` → **versionCode는 EAS 서버가 빌드마다 올림**. `app.json`에 `versionCode` 없음(정상)
- 첫 빌드 전 `eas build:version:get -p android`로 현재 값 확인. 같은 versionCode는 Play에 두 번 못 올림
- 사용자에게 보이는 버전: `app.json` `version` = `1.0.0`
