# kickday.app 배포 전 최종 확인

2026-12-25에 라이브와 이 브랜치를 주소별로 비교했다. 로컬은 `wrangler dev`(라이브와 같은 주소 규칙)로 봤다.
**아직 배포하지 않았다.** 배포는 작업 트리의 `web/`를 그대로 올리므로, 아래 명령은 이 브랜치를 받은 깨끗한 폴더에서 실행한다.

- 대상: Cloudflare Worker `kickday` (`wrangler.toml`의 name), 주소 `kickday.app`
- 이 PC의 wrangler는 로그아웃 상태다. 배포할 사람이 먼저 로그인해야 한다.

## 무엇이 바뀌나

| 주소 | 지금 라이브 | 배포 후 | 구분 |
|---|---|---|---|
| `/` | 옛 디자인 | 새 디자인 + 하단 "계정 삭제" 링크. 다른 문구와 버튼 동작은 같음 | 변경 |
| `/s/…`, `/invite/…`, `/match/…` 등 파일 없는 주소 | 옛 첫 화면 | 새 첫 화면 | 변경 |
| `/privacy/` | 옛 디자인 | 새 디자인, 본문 글자는 완전히 같음 | 변경 |
| `/sitemap.xml` | `/delete-account` | `/account-deletion/` (한 줄) | 변경 |
| `/account-deletion/` | 첫 화면이 나옴 | 계정 삭제 안내 | 추가 |
| `/auth/kakao/` | 첫 화면이 나옴 | 카카오 로그인 후 앱으로 돌려보내는 페이지 | 추가 |
| `/ball.webp` | 첫 화면이 나옴 | 축구공 이미지 | 추가 |
| `/delete-account`, `/delete-account/` | 옛 삭제 안내 | 302로 `/account-deletion/` 이동 | 삭제(이동) |
| `/app-ads.txt` | 첫 화면이 나옴 | 첫 화면이 나옴. 파일은 배포에서 제외 | 공개 안 함 |
| `/terms/`, `/tos/`, `/age/`, `/location/`, `/marketing/` | | | 그대로 |
| `/auth/naver/`, `/auth/confirm/`, `/auth/reset/` | | | 그대로 |
| `/.well-known/assetlinks.json`, `/.well-known/apple-app-site-association`, `/robots.txt` | | | 그대로 |

끝 슬래시 없는 `/account-deletion`은 307로 `/account-deletion/`에 간다. **Play에는 `https://kickday.app/account-deletion/`을 적는다.**

## 배포

저장소 루트에서 한 줄씩. 앞 단계가 기대와 다르면 멈춘다.

```bash
git fetch origin && git switch feature/web-kickday-design && git pull --ff-only
git status --short                                   # 아무것도 나오지 않아야 한다
node scripts/check-web-pages.mjs                     # ok: 웹 페이지
npx -y wrangler@4.177.0 login                        # kickday.app이 있는 계정
npx -y wrangler@4.177.0 deployments list --name kickday   # 지금 버전 ID를 적어 둔다 (되돌릴 때 쓴다)
npx -y wrangler@4.177.0 deploy --dry-run             # 오류 없이 끝나야 한다
npx -y wrangler@4.177.0 deploy
```

⚠ 배포 전에 `node scripts/build-web-terms.mjs`를 돌리지 않는다. 앱의 새 약관이 `/terms`·`/tos`에 들어가 게시된 약관이 바뀐다.

## 배포 직후 확인

없는 주소도 첫 화면을 200으로 주므로 상태 코드만 보면 안 된다.

```bash
S=https://kickday.app
curl -s  $S/ | grep -c ball.webp                                   # 1
curl -s  $S/s/test | grep -c ball.webp                             # 1
curl -s  $S/privacy/ | grep -c "2026년 10월 1일부터 시행합니다"       # 1
curl -s  $S/account-deletion/ | grep -c "<h1>KickDay 계정 삭제"      # 1
curl -sI $S/delete-account/ | grep -iE "^HTTP|^location"           # 302, /account-deletion/
curl -sI $S/delete-account  | grep -iE "^HTTP|^location"           # 302, /account-deletion/
curl -s  $S/auth/kakao/ | grep -c "카카오 로그인 콜백 중계"           # 1
curl -s  $S/auth/naver/ | grep -c "네이버 로그인 콜백 중계"           # 1
curl -s  $S/app-ads.txt | grep -c "pub-"                           # 0
curl -sI $S/ball.webp | grep -i content-type                       # image/webp
curl -sI $S/.well-known/assetlinks.json | grep -i content-type     # application/json
curl -s  $S/terms/ | grep -c "총무가 탈퇴하는 경우"                   # 1 (옛 약관 그대로)
```

휴대폰에서는 첫 화면의 "앱에서 열기", `/s/` 링크, 메일 링크를 한 번씩 눌러 본다.

## 되돌리기

```bash
npx -y wrangler@4.177.0 rollback <배포 전에 적어 둔 버전 ID> --name kickday
```

안 되면 지금 라이브와 내용이 같은 커밋 `6fdf4eaf`을 다시 올린다.

```bash
git worktree add ../kickday-live 6fdf4eaf
cd ../kickday-live && npx -y wrangler@4.177.0 deploy
```

되돌린 뒤 `curl -s https://kickday.app/ | grep -c ball.webp`가 0이면 된다.
