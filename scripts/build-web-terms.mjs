// scripts/build-web-terms.mjs
// src/features/auth/terms.ts 하나에서 웹 공개용 약관 페이지를 만들어낸다.
//
//   node scripts/build-web-terms.mjs
//
// 왜 손으로 안 쓰고 만들어내나:
// 앱 안에서 동의받는 문서와 웹에 공개하는 문서는 같은 내용이어야 한다. 두 벌로 두면
// 한쪽만 고쳐지는 날이 오고, 그때 "동의받은 내용과 공개된 내용이 다른" 상태가 된다.
// 그건 약관에서는 단순한 불일치가 아니라 분쟁거리다.
//
// 스토어 심사는 웹에 공개된 개인정보처리방침 URL을 요구한다 — 앱 안 모달로는 안 된다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
// 윈도우 경로("C:\...")를 그대로 import()에 넘기면 'c:'를 프로토콜로 읽어 실패한다
const { TERMS } = await import(pathToFileURL(join(root, 'src/features/auth/terms.ts')).href);

/** HTML에 그대로 넣으면 안 되는 문자 — 약관 본문에 <, & 가 들어갈 수 있다 */
const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 본문은 평문이다. 줄바꿈을 살리고, 조문 제목("제3조 (…)")만 굵게 만든다 */
function bodyToHtml(body) {
  return body
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (!t) return '<p class="gap"></p>';
      if (/^제\d+조/.test(t) || /^\d+\.\s/.test(t) || t === '부칙') {
        return `<p class="head">${esc(t)}</p>`;
      }
      if (/^\[.+\]$/.test(t)) return `<p class="sub">${esc(t)}</p>`;
      return `<p>${esc(line)}</p>`;
    })
    .join('\n');
}

const page = (title, bodyHtml) => `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)} — KickDay</title>
    <meta name="robots" content="index" />
    <style>
      :root { --bg:#07100d; --card:#101a16; --border:#1d2a24; --text:#e8f0ec; --dim:#8fa69c; --green:#4ade80; }
      * { box-sizing: border-box; }
      body { margin:0; background:var(--bg); color:var(--text); padding:32px 20px 64px;
        font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;
        line-height:1.75; font-size:14.5px; }
      main { max-width: 680px; margin: 0 auto; }
      a.back { color:var(--dim); text-decoration:none; font-size:13px; }
      h1 { font-size:22px; margin:20px 0 28px; letter-spacing:-0.5px; }
      p { margin:0; }
      p.head { font-weight:700; margin-top:22px; margin-bottom:4px; color:var(--green); }
      p.sub { font-weight:700; margin-top:14px; color:var(--text); }
      p.gap { height:10px; }
      nav { margin-top:48px; padding-top:20px; border-top:1px solid var(--border); font-size:13px; }
      nav a { color:var(--dim); text-decoration:none; margin-right:14px; }
      @media (prefers-color-scheme: light) {
        :root { --bg:#ffffff; --card:#f6f8f7; --border:#e3e8e5; --text:#12201a; --dim:#5c6b64; --green:#177a45; }
      }
    </style>
  </head>
  <body>
    <main>
      <a class="back" href="/">← KickDay</a>
      <h1>${esc(title)}</h1>
      ${bodyHtml}
      <nav>
        ${TERMS.map((t) => `<a href="/${t.key}">${esc(t.title)}</a>`).join('\n        ')}
      </nav>
    </main>
  </body>
</html>
`;


/*
  계정·데이터 삭제 안내 — /delete-account

  ⚠ **약관(TERMS)에 넣지 않는다.** TERMS는 가입 화면의 동의 체크박스를 만드는 목록이라,
    여기 항목을 넣으면 「계정 삭제에 동의합니다」 체크박스가 생긴다.
    동의받을 문서가 아니라 안내 페이지이므로 이 스크립트가 따로 낸다.

  ⚠ Play는 계정을 만들 수 있는 앱에 **앱 밖에서도 닿는 삭제 요청 경로**를 요구한다.
    앱을 지운 사람도 요청할 수 있어야 해서 앱 안 메뉴만으로는 안 된다.
    무엇이 지워지고 무엇이 남는지, 어떻게 요청하는지가 적혀 있어야 한다.
    남는 것을 안 적으면 「다 지운다」로 읽히고, 실제와 다르면 그게 문제가 된다.
*/
const DELETE_ACCOUNT_BODY = `앱에서 바로 지우기

설정 > 회원 탈퇴 에서 직접 지울 수 있습니다. 즉시 처리되며 따로 요청하지 않아도 됩니다.

⚠ 팀에 총무가 나 혼자인 경우에는 먼저 다른 분에게 총무를 넘겨야 합니다.
  넘기지 않고 탈퇴하면 남은 팀원이 경기와 정산을 관리할 수 없게 되기 때문입니다.
  앱이 이 경우를 알려주고 인계 화면으로 안내합니다.

앱 없이 요청하기

앱을 이미 지우셨거나 로그인할 수 없는 경우, 가입하신 이메일 주소로
contact@kickday.app 에 「계정 삭제 요청」이라고 보내주세요.
본인 확인 후 처리하고 완료되면 회신드립니다.

무엇이 지워지나

· 계정 정보 — 이메일, 이름, 프로필 사진
· 팀 소속과 역할, 포지션·등번호·실력
· 참석 투표 응답
· 내 정산 몫 — 금액과 입금 여부
· 내가 쓴 게시글과 댓글
· 푸시 알림 토큰
· 총무로 등록한 입금 계좌

무엇이 남나

· 팀의 경기 기록과 정산 기록 — 작성자 표시만 지워지고 기록 자체는 남습니다.
  같은 팀의 다른 분들에게 필요한 기록이라 함께 지우지 않습니다.
  그 안에서 회원의 몫은 위와 같이 삭제됩니다.
· 내가 만든 팀, 내가 올린 공지와 투표 — 작성자 표시가 지워진 채 남습니다.
  팀과 공지는 남은 분들이 계속 쓰는 것이라 함께 지우지 않습니다.
· 접속 기록 — 통신비밀보호법에 따라 3개월간 보관 후 파기합니다.

자세한 보유 기간은 개인정보 처리방침의 「보유 및 이용 기간」을 참고하세요.

문의

contact@kickday.app`;

/*
  ── 킥데이 디자인 페이지 — /privacy, /account-deletion ─────────────────
  나머지 약관은 위 page()를 그대로 쓴다. 색은 앱 토큰(feature/kickday-kit-full
  docs/kickday-kit/native/tokens.ts) 값이다.
*/
const kitPage = (title, bodyHtml, navHtml = '') => `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)} — KickDay</title>
    <meta name="robots" content="index" />
    <meta name="theme-color" content="#0E1113" />
    <style>
      :root { color-scheme:dark; --bg:#0e1113; --card:#1b2024; --border:#303739; --text:#f7faf9; --body:#d5e5df; --dim:#aeb9b5; --mint:#45f5a5; }
      * { box-sizing:border-box; }
      body { margin:0; background:var(--bg); color:var(--body); font-size:16px; line-height:28px;
        font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif;
        word-break:keep-all; overflow-wrap:break-word; text-wrap:pretty; }
      main { max-width:1120px; margin:0 auto; padding:16px 24px 64px; }
      a { color:var(--mint); text-underline-offset:4px; }
      a:focus-visible { outline:2px solid var(--mint); outline-offset:4px; }
      .back { display:inline-flex; align-items:center; height:48px; color:var(--dim); font-size:14px; text-decoration:none; }
      h1 { margin:16px 0 32px; color:var(--text); font-size:32px; line-height:40px; font-weight:800; letter-spacing:-1px; }
      h2 { margin:40px 0 8px; color:var(--text); font-size:20px; line-height:32px; font-weight:700; letter-spacing:-.5px; }
      h3 { margin:24px 0 8px; color:var(--text); font-size:16px; line-height:24px; font-weight:700; }
      article > :first-child { margin-top:0; }
      p, ul, ol { margin:0; }
      p + p, p + ul { margin-top:8px; }
      ul + p, ol + p { margin-top:16px; }
      p.item { padding-left:12px; text-indent:-12px; }
      p.cont { margin-top:0; padding-left:12px; color:var(--dim); }
      ul, ol { padding-left:24px; }
      li + li { margin-top:8px; }
      li::marker { color:var(--dim); }
      b { color:var(--text); white-space:nowrap; }
      .mail { display:inline-flex; align-items:center; min-height:48px; font-weight:700; }
      nav { margin-top:48px; padding-top:16px; border-top:1px solid var(--border); }
      nav a { display:flex; align-items:center; min-height:48px; color:var(--dim); font-size:14px; line-height:24px; text-decoration:none; }
      nav a[aria-current] { color:var(--text); font-weight:700; }
      a:hover { text-decoration:underline; }
      /* 넓은 화면: 제목과 문서 목록은 왼쪽, 본문은 오른쪽 */
      @media (min-width:960px) {
        main { display:grid; grid-template:auto 1fr / 304px minmax(0,688px); column-gap:96px; padding:48px 32px 96px; }
        article { grid-column:2; grid-row:1 / 3; padding-top:64px; }
        nav { margin-top:0; align-self:start; }
      }
    </style>
  </head>
  <body>
    <main>
      <header>
        <a class="back" href="/">← KickDay</a>
        <h1>${esc(title)}</h1>
      </header>
      <article>
${bodyHtml}
      </article>${navHtml}
    </main>
  </body>
</html>
`;

/*
  ⚠ 웹의 개인정보처리방침은 terms.ts가 아니라 **지금 게시된 본문**(privacy-published.txt)을 쓴다.
    2026-12-25에 라이브와 대조하니 terms.ts에만 광고(AdMob) 문구가 있었다. 디자인만 바꾸는
    배포에 방침 내용 변경이 섞이면 안 된다. 새 방침을 게시하기로 정하면 이 파일을 지우고
    PRIVACY_BODY를 terms.ts의 본문으로 되돌린다.
*/
const PRIVACY_BODY = readFileSync(join(root, 'scripts/privacy-published.txt'), 'utf8').replace(/\r\n/g, '\n').trimEnd();
export const privacyDiffersFromApp = TERMS.find((t) => t.key === 'privacy')?.body !== PRIVACY_BODY;

/** 글자는 그대로 두고 태그만 단다 */
const privacyHtml = PRIVACY_BODY.split('\n')
  .filter((line) => line.trim())
  .map((line) => {
    if (/^\d+\.\s/.test(line)) return `<h2>${esc(line)}</h2>`;
    if (/^\[.+\]$/.test(line)) return `<h3>${esc(line)}</h3>`;
    const kind = line.startsWith('· ') ? ' class="item"' : line.startsWith('  ') ? ' class="cont"' : '';
    return `<p${kind}>${esc(line)}</p>`;
  })
  .join('\n');

const privacyNav = `
      <nav>
        ${TERMS.map((t) => `<a href="/${t.key}"${t.key === 'privacy' ? ' aria-current="page"' : ''}>${esc(t.title)}</a>`).join('\n        ')}
      </nav>`;

/*
  계정 삭제 안내 — /account-deletion (Play 제출용)

  메뉴 이름과 순서는 새 앱(feature/kickday-kit-full) 화면에서, 지워지는 것과 남는 것은
  게시된 방침 3항과 그 브랜치의 탈퇴 SQL에서 가져왔다. 셋이 어긋나는 곳(총무가 혼자일 때,
  등록한 계좌)은 「있습니다」로 단정하지 않았다 — 코드나 방침이 바뀌면 여기도 다시 본다.
*/
const MAILTO =
  'mailto:contact@kickday.app?subject=' + encodeURIComponent('KickDay 계정 삭제 요청') +
  '&body=' + encodeURIComponent('가입한 방법(이메일·카카오·네이버·구글):\r\n가입한 이메일 주소:\r\n앱에서 쓰는 이름:\r\n소속 팀 이름:\r\n');

const ACCOUNT_DELETION_HTML = `<p>KickDay(킥데이) 계정과 개인정보를 삭제하는 방법입니다. 앱에서 직접 탈퇴하거나, 앱을 쓸 수 없으면 이메일로 요청할 수 있습니다.</p>

<h2>앱에서 탈퇴하기</h2>
<ol>
<li>아래쪽 메뉴에서 <b>내 정보</b>를 누릅니다.</li>
<li>오른쪽 위 톱니바퀴 모양의 <b>설정</b>을 누릅니다.</li>
<li>설정 화면 맨 아래의 <b>회원 탈퇴</b>를 누릅니다.</li>
<li>소속 팀이 어떻게 되는지 확인하고 <b>회원 탈퇴</b>를 한 번 더 누릅니다.</li>
<li>확인 창에서 <b>계정 삭제</b>를 누릅니다. 팀도 함께 삭제되는 경우에는 버튼이 <b>계정과 팀 삭제</b>로 표시됩니다.</li>
</ol>
<p>아직 소속 팀이 없다면 로그인 후 나오는 ‘내 팀 시작하기’ 화면 아래쪽에서 <b>회원 탈퇴</b>를 누르면 됩니다.</p>
<p>삭제한 계정은 되돌릴 수 없습니다.</p>

<h2>앱을 지웠거나 로그인할 수 없을 때</h2>
<p>아래 주소로 계정 삭제를 요청해 주세요. 요청하시면 지체 없이 처리합니다.</p>
<p><a class="mail" href="${esc(MAILTO)}">contact@kickday.app</a></p>
<p>본인 계정인지 확인할 수 있도록 다음 내용을 적어 주세요. 이메일로 가입했다면 가입한 주소에서 보내 주세요.</p>
<ul>
<li>가입한 방법 — 이메일, 카카오, 네이버, 구글 중 하나</li>
<li>가입한 이메일 주소</li>
<li>앱에서 쓰는 이름과 소속 팀 이름</li>
</ul>
<p>비밀번호는 적지 마세요.</p>

<h2>삭제되는 정보</h2>
<p>탈퇴하면 다음 정보를 지체 없이 파기합니다.</p>
<ul>
<li>회원 정보 — 이메일 주소, 이름, 소셜 로그인으로 받은 닉네임·프로필 이미지·고유 식별자</li>
<li>팀 소속과 역할, 포지션, 실력 등급</li>
<li>참석 여부와 팀 분배 결과</li>
<li>내 정산 몫 — 금액과 입금 여부</li>
<li>푸시 알림 토큰</li>
</ul>

<h2>남는 정보와 보관 기간</h2>
<ul>
<li>팀의 정산 기록 — 정산 완료 후 3년. 남는 것은 팀의 기록이며, 탈퇴한 회원의 몫은 그 안에서 삭제됩니다.</li>
<li>접속 기록(로그인 일시, IP 주소) — 3개월 (통신비밀보호법)</li>
<li>관계 법령에 따라 보존이 필요한 정보 — 해당 법령에서 정한 기간</li>
<li>팀의 경기 기록, 내가 올린 공지와 투표 — 다른 팀원의 기록이기도 하므로 작성자나 득점자를 표시하지 않은 채 남을 수 있습니다.</li>
<li>팀에 등록한 입금 계좌 — 팀 설정과 정산 기록에 남을 수 있습니다. 삭제하려면 contact@kickday.app 로 함께 요청해 주세요.</li>
</ul>
<p>자세한 내용은 <a href="/privacy">개인정보처리방침</a>의 ‘보유 및 이용 기간’에서 볼 수 있습니다.</p>

<h2>팀장(총무)이 탈퇴할 때</h2>
<p>다른 팀장이 있으면 팀과 팀의 기록은 그대로 남습니다.</p>
<p>다른 팀장이 없으면 다른 팀원이 있더라도 팀과 팀의 기록이 함께 삭제될 수 있고, 삭제되면 되돌릴 수 없습니다. 팀을 남기려면 탈퇴하기 전에 다른 팀원을 팀장으로 지정해 주세요.</p>`;

/*
  ── 내는 것과 쓰는 것을 가른다 ──────────────────────────────────────
  render()는 파일을 안 건드리고 { 경로: HTML }만 돌려준다.
  webterms.check.ts가 이걸 불러 web/ 과 대조한다 — **검사가 자기 사본을 시험하지
  않게** 하려는 것이다. 검사에 같은 조립 코드를 한 벌 더 두면 둘이 갈리는 날
  검사는 통과하는데 배포본은 옛 문장인 상태가 된다.
*/
export function render() {
  const out = {};

  // 각 약관을 /{key}/ 로 낸다. 스토어에 적을 주소는 /privacy 다.
  for (const doc of TERMS) {
    out[`web/${doc.key}/index.html`] = page(doc.title, bodyToHtml(doc.body));
  }

  out['web/delete-account/index.html'] = page('계정 및 데이터 삭제', bodyToHtml(DELETE_ACCOUNT_BODY));

  // 킥데이 디자인 두 장. privacy는 위 반복문이 낸 것을 덮는다
  out['web/privacy/index.html'] = kitPage(TERMS.find((t) => t.key === 'privacy').title, privacyHtml, privacyNav);
  out['web/account-deletion/index.html'] = kitPage('KickDay 계정 삭제', ACCOUNT_DELETION_HTML);

  // 랜딩 페이지 하단 링크가 /terms 를 가리키므로 이용약관은 그 주소로도 낸다
  const tos = TERMS.find((t) => t.key === 'tos');
  if (tos) out['web/terms/index.html'] = page(tos.title, bodyToHtml(tos.body));

  return out;
}

/* 직접 돌렸을 때만 파일을 쓴다. import는 render()만 가져간다 */
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (const [rel, html] of Object.entries(render())) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, html, 'utf8');
    console.log('생성  /' + rel.split('/')[1]);
  }
  if (privacyDiffersFromApp) console.warn('⚠ 웹 방침(게시본)이 앱 terms.ts의 방침과 다르다 — privacy-published.txt 참고');
}
