/*
  인증 메일·리다이렉트를 내는 호출이 **돌아올 주소를 명시하는가.**

  ── 왜 이 검사가 있나 ──────────────────────────────────────────────
  Supabase의 auth 호출은 `redirect_to`를 안 주면 **조용히 Site URL로 떨어진다.**
  오류가 아니라 **다른 곳으로 가는** 실패다 — HTTP 200이 그대로 오고, 로그만 봐서는
  안 보인다. 이 저장소가 여러 번 본 「실패와 성공의 출력이 같다」의 또 한 자리다.

  2026-09-18에 실제로 깨졌다. kdtest3의 확인 메일을 `/auth/v1/resend`로 직접 쏘면서
  `redirect_to`를 빠뜨렸고, Site URL이 `kickday://auth-callback`이라
  **데스크톱에서 흰 화면**이 떴다. `email_confirmed_at`은 찍혔다 — 계정은 확인됐는데
  화면은 아무 말도 안 했다. 심사자가 데스크톱에서 누르면 같은 것을 본다.

  ⚠ **앱은 제대로 넘기고 있었다.** 깨진 것은 앱을 우회한 쪽이다
    (`scripts/lib/anchor.ts` 「우회한 명령」). 그래서 이 검사는 **앱 코드와
    시험용 스크립트를 같이** 본다 — 앱만 지키면 오늘 난 사고를 못 막는다.

  ── 이 검사가 보는 것 ─────────────────────────────────────────────
  ⑴ 메일을 보내거나 브라우저를 돌려보내는 supabase.auth 호출이 **redirect를 넘긴다**
  ⑵ 웹 착지 주소가 **import 없는 파일 하나**에 있다 — 스크립트가 읽을 수 있게
  ⑶ 앱과 스크립트가 **그 상수를 쓴다** — 주소를 손으로 다시 적지 않는다

  ⚠ ⑵가 없으면 ⑶이 불가능하다. authService.ts는 expo-linking·supabase를 import해서
    node에서 안 열린다 — 값을 거기 두면 스크립트는 베껴 적는 수밖에 없고,
    베껴 적은 값은 갈린다. 그게 오늘 난 사고의 모양이다.

  ⚠ **못 보는 것이 하나 더 있다 — 저장소 밖의 임시 스크립트.**
    2026-09-30에 심사용 계정을 만들면서 스크래치패드 스크립트로 `/auth/v1/signup`을
    **직접 불렀다.** `redirect_to`를 안 실어서 Site URL(`https://kickday.app`)로 떨어졌다 —
    **2026-09-18과 같은 사고를 같은 방식으로 두 번째** 낸 것이다.
    검사는 아무 말도 안 했다. **틀린 게 아니라 내가 범위 밖으로 나갔다.**
    그래서 ⑷를 더한다: **저장소 스크립트가 auth 엔드포인트를 직접 부르지 않는다.**
    스크래치패드까지는 못 닿지만, 「직접 부르지 마라」가 검사로 적혀 있으면
    다음에 같은 우회를 할 때 근거가 남는다.

  ⚠ 못 보는 것: **그 주소가 Supabase 허용목록에 있는지**는 대시보드 값이라 못 본다.
    없으면 역시 조용히 Site URL로 떨어진다. authRedirects.ts 머리말에 적어 뒀고,
    그걸 지키는 것은 사람이다.
*/
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').split('\r').join('');
/*
  ⚠ **URL의 `//`를 줄 주석으로 읽으면 안 된다.** 이 검사가 보는 값이 바로 URL이라
    `'https://kickday.app/auth/confirm'`이 `'https:`로 잘려서 **있는데 없다고** 읽었다.
    2026-09-18에 이 검사를 처음 돌리자마자 걸렸다 — 주석을 걷다가 코드를 깨뜨린 자리다.
    `:` 뒤의 `//`는 주석이 아니다.
*/
const strip = (s: string) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(String.fromCharCode(10))
    .map((l) => l.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join(String.fromCharCode(10));

const CONST_FILE = 'src/features/auth/authRedirects.ts';
const SERVICE = 'src/features/auth/services/authService.ts';
const SCRIPT = 'scripts/authmail.ts';

/*
  돌아올 주소가 필요한 메서드와, 그 메서드가 쓰는 키.

  ⚠ **새 메서드를 쓰기 시작하면 여기 추가해라.** 목록이 손으로 관리되는 것을 알고
    둔다 — 소스에서 「메일을 보내는 호출이 몇 개인지」를 알 방법이 없다.
    그래서 아래 ⑴-b가 **목록 밖의 auth 호출이 새로 생겼는지**를 따로 센다.
*/
const NEEDS_REDIRECT: Record<string, string> = {
  signUp: 'emailRedirectTo',
  signInWithOtp: 'emailRedirectTo',
  resend: 'emailRedirectTo',
  resetPasswordForEmail: 'redirectTo',
  signInWithOAuth: 'redirectTo',
};
/* 돌아올 주소가 필요 없는 것 — 세션으로 끝나거나 메일을 안 보낸다 */
const NO_REDIRECT = new Set([
  'verifyOtp',
  'updateUser',
  'signInWithPassword',
  'signOut',
  'getSession',
  'getUser',
  'setSession',
  'refreshSession',
  'onAuthStateChange',
  'exchangeCodeForSession',
]);

/* ── ⑴ 앱의 호출이 redirect를 넘기는가 ──────────────────────────── */
{
  const files = readdirSync(new URL('../src/features/auth/services', import.meta.url)).filter((f) =>
    f.endsWith('.ts')
  );
  assert.ok(files.length > 0, 'auth 서비스 파일을 못 찾았다 — 경로가 바뀌었으면 이 검사도 고쳐라');

  let checked = 0;
  for (const f of files) {
    const src = strip(read(`src/features/auth/services/${f}`));
    const re = /supabase\.auth\.(\w+)\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
      const method = m[1];
      const key = NEEDS_REDIRECT[method];
      if (!key) {
        /* ⑴-b 목록에 없는 새 메서드 — 사람이 판단해서 둘 중 하나에 넣어야 한다 */
        assert.ok(
          NO_REDIRECT.has(method),
          `supabase.auth.${method}를 새로 쓴다(${f}) — 돌아올 주소가 필요한지 판단해서 ` +
            `authredirect.check의 NEEDS_REDIRECT나 NO_REDIRECT에 넣어라. ` +
            `필요한데 안 넘기면 조용히 Site URL로 떨어진다`
        );
        continue;
      }
      /*
        호출 본문만 본다. 괄호 균형을 세서 끝을 찾는다 —
        고정 길이로 자르면 긴 호출에서 뒤가 잘려 **있는데 없다고** 읽는다.
      */
      let depth = 0;
      let end = m.index + m[0].length - 1;
      for (let i = end; i < src.length; i++) {
        if (src[i] === '(') depth++;
        else if (src[i] === ')') {
          depth--;
          if (depth === 0) {
            end = i;
            break;
          }
        }
      }
      const call = src.slice(m.index, end + 1);
      /*
        ⚠ **축약 문법을 같이 본다.** `{ redirectTo }`는 `redirectTo:`가 아니다 —
          `:`만 보면 실제로 넘기는 코드를 「안 넘긴다」로 잡는다.
          2026-09-18에 이 검사를 처음 돌리자마자 signInWithOAuth가 그렇게 걸렸다.
      */
      assert.ok(
        new RegExp(`\\b${key}\\s*[,:}\n]`).test(call),
        `${f}의 supabase.auth.${method}가 ${key}를 안 넘긴다 — ` +
          `Supabase가 조용히 Site URL로 떨어뜨린다. 오류가 안 나서 로그로는 안 보인다`
      );
      checked++;
    }
  }
  assert.ok(checked >= 3, `redirect를 검사한 호출이 ${checked}개뿐이다 — 정규식이 안 맞나`);
}

/* ── ⑵ 웹 착지 주소가 import 없는 파일에 있는가 ──────────────────── */
{
  const raw = read(CONST_FILE);
  const body = strip(raw);
  /*
    ⚠ **import가 하나라도 있으면 node가 못 읽을 수 있다.** expo-linking이든 supabase든
      RN 전용 모듈이 딸려 오는 순간 스크립트에서 이 파일을 import할 수 없게 되고,
      그러면 값을 베껴 적게 된다. 베낀 값은 갈린다 — 그게 오늘 난 사고다.
  */
  assert.ok(
    !/^\s*import\s/m.test(body),
    `${CONST_FILE}에 import가 생겼다 — 이 파일은 node에서 그대로 읽혀야 한다. ` +
      `RN 전용 모듈이 딸려 오면 scripts/authmail.ts가 이 값을 못 쓰고 베껴 적게 된다`
  );
  /*
    ⚠ **상수가 늘면 여기도 늘려야 한다.** 2026-09-19에 재설정 착지 페이지가 생기면서
      PASSWORD_RESET_REDIRECT가 추가됐다. 확인 주소만 보고 있으면 새 상수가 커스텀
      스킴이어도 통과한다 — 「검사가 있으니 됐다」가 그렇게 깨진다.
    ⚠ 그래서 **파일에 있는 `*_REDIRECT` 상수를 전부 세서** 하나하나 본다.
      손으로 목록을 들고 다니지 않는다(checks.mjs 머리말과 같은 이유).
  */
  const consts = [...body.matchAll(/export const (\w*_REDIRECT) = '([^']*)'/g)];
  assert.ok(
    consts.length >= 2,
    `${CONST_FILE}의 *_REDIRECT 상수가 ${consts.length}개뿐이다 — 정규식이 안 맞나`
  );
  for (const [, name, url] of consts) {
    assert.ok(
      url.startsWith('https://'),
      `${CONST_FILE}의 ${name}이 https 주소가 아니다(${url}) — ` +
        `커스텀 스킴이면 브라우저가 못 열어 **데스크톱에서 흰 화면**이 된다. ` +
        `폰에서는 앱이 열리므로 폰만 보면 멀쩡해 보인다`
    );
  }
}

/* ── ⑶ 앱과 스크립트가 그 상수를 쓰는가 ──────────────────────────── */
{
  const svc = strip(read(SERVICE));
  assert.ok(
    /import \{[^}]*EMAIL_CONFIRM_REDIRECT[^}]*\} from '\.\.\/authRedirects'/.test(svc),
    `${SERVICE}가 EMAIL_CONFIRM_REDIRECT를 import하지 않는다`
  );
  assert.ok(
    !/emailConfirmRedirectTo = '/.test(svc),
    `${SERVICE}가 확인 주소를 문자열로 다시 적는다 — 상수와 갈릴 수 있다`
  );
  /*
    ⚠ **재설정도 https 상수를 써야 한다.** 예전에는 `passwordResetRedirectTo = redirectTo`
      (= kickday://auth-callback)였고, 그게 데스크톱 흰 화면의 원인이었다(2026-09-19 전환).
  */
  assert.ok(
    /passwordResetRedirectTo = PASSWORD_RESET_REDIRECT;/.test(svc),
    `${SERVICE}의 재설정 주소가 PASSWORD_RESET_REDIRECT가 아니다 — ` +
      `앱 스킴으로 돌아가면 데스크톱에서 흰 화면이다`
  );

  const sc = strip(read(SCRIPT));
  assert.ok(
    /import \{[^}]*EMAIL_CONFIRM_REDIRECT[^}]*\} from '\.\.\/src\/features\/auth\/authRedirects/.test(sc),
    `${SCRIPT}가 EMAIL_CONFIRM_REDIRECT를 import하지 않는다 — ` +
      `주소를 손으로 적으면 앱과 갈리고, 갈린 채로도 HTTP 200이 온다`
  );
  /*
    ⚠ **스크립트가 두 상수를 다 쓰는가.** 재설정만 안 싣고 보내면 Site URL로 떨어져
      데스크톱에서 흰 화면이 된다 — 2026-09-18에 확인 메일에서 실제로 그랬다.
  */
  const scNoImports = sc
    .split(String.fromCharCode(10))
    .filter((l) => !/^\s*import\s/.test(l))
    .join(String.fromCharCode(10));
  for (const name of ['EMAIL_CONFIRM_REDIRECT', 'PASSWORD_RESET_REDIRECT']) {
    assert.ok(
      /*
        ⚠ **정규식을 문자열로 만들 때 이스케이프가 한 겹 더 필요하다.** `'\b'`는
          단어 경계가 아니라 **백스페이스 문자(U+0008)**라 절대 안 맞는다.
          2026-09-19에 이걸로 통과해야 할 단언이 실패했다 — memberview.check에서
          같은 실수를 하루 전에 했고(그때는 반대로 **실패해야 할 것이 통과**했다),
          기록해 뒀는데도 다시 밟았다. 이 줄은 `\\b`다.
        ⚠ **import 줄을 빼고 센다.** 「이름이 파일에 있는가」로 보면 **쓰지 않고**
          **import만 남아도 통과한다** — 2026-09-19에 변이로 걸렸다. 재설정 상수를
          안 쓰게 바꿨는데 import가 남아 검사가 지나갔다(anchor.ts 「쓰이지 않는가」).
      */
      new RegExp('\\b' + name + '\\b').test(scNoImports),
      `${SCRIPT}가 ${name}을 안 쓴다 — 그 메일이 Site URL로 떨어진다`
    );
  }
  assert.ok(
    /redirect_to=\$\{encodeURIComponent\(/.test(sc),
    `${SCRIPT}가 redirect_to를 쿼리에 안 싣는다`
  );
  /*
    ⚠ **본문이 아니라 쿼리에 실어야 한다.** GoTrue는 본문의 redirect_to를 무시하고
      Site URL로 떨어진다 — 역시 오류가 안 난다.
  */
  assert.ok(
    !/body:[\s\S]{0,200}redirect_to/.test(sc),
    `${SCRIPT}가 redirect_to를 본문에 넣는다 — GoTrue가 무시하고 Site URL로 떨어진다`
  );
}

/* ── ⑷ 저장소 스크립트가 auth 엔드포인트를 직접 부르지 않는가 ──── */
/*
  ⚠ 인증 메일을 내는 경로는 **둘뿐이다**: 앱, 그리고 `scripts/authmail.ts`.
    그 밖에서 `/auth/v1/signup`·`/auth/v1/resend`·`/auth/v1/recover`를 직접 부르면
    `redirect_to`를 손으로 실어야 하고, **손으로 싣는 값은 갈린다.**
    이 저장소가 그 사고를 두 번 냈다(2026-09-18 resend, 2026-09-30 signup).
  ⚠ `authmail.ts`는 예외다 — 거기가 그 일을 하라고 만든 자리이고,
    앱 상수를 **import** 하므로 값이 갈릴 수 없다.
  ⚠ 스크래치패드의 임시 스크립트는 여기서 **못 본다.** 그래서 이 단언의 값은
    「막는 것」이 아니라 **「규칙이 적혀 있다」**는 데 있다.
*/
{
  const AUTH_EP = ['/auth/v1/signup', '/auth/v1/resend', '/auth/v1/recover'];
  const dir = new URL('../scripts/', import.meta.url);
  const offenders: string[] = [];
  for (const f of readdirSync(dir)) {
    /* ⚠ 자기 자신은 뺀다 — 금지 목록을 **적어 둔 문자열**에 스스로 걸린다.
       이 저장소가 여러 번 겪은 덫이다(formation.check가 해명 주석에 걸린 자리). */
    if (!f.endsWith('.ts') || f === 'authmail.ts' || f === 'authredirect.check.ts') continue;
    const src = strip(read(`scripts/${f}`));
    for (const ep of AUTH_EP) {
      if (src.includes(ep)) offenders.push(`scripts/${f}: ${ep}`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    `저장소 스크립트가 auth 엔드포인트를 직접 부른다 — redirect_to를 손으로 싣게 되고 ` +
      `그 값은 갈린다. scripts/authmail.ts를 쓰거나 거기에 더해라:\n  ` + offenders.join('\n  ')
  );
}


/*
  ── ⑸ 가입 메타데이터 키를 **양쪽이 적지 않는가** (2026-10-02) ──────

  2026-10-02에 시험 계정 셋이 전부 **「멤버」**로 들어왔다. 스크립트가
  `display_name`으로 넘겼는데 앱은 `full_name`을 쓴다 — 프로필 트리거가 못 읽었다.

  ⚠ **원인은 「상수는 import했는데 키는 손으로 적었다」다.** `authRedirects.ts`가
    생긴 이유가 바로 그걸 막는 것이었는데 **한 칸이 빠져나갔다.**

  그래서 키를 내보내지 않고 **객체를 만드는 함수**(`signUpMetadata`)를 둔다 —
  쓰는 쪽이 키를 적을 일이 아예 없다. 이 단언은 **그 모양이 유지되는지**만 본다.
  ⚠ 문자열 둘을 비교하지 않는다. 비교는 두 벌이 있다는 뜻이고, 여기는 한 벌이다.
*/
{
  const shared = read('src/features/auth/authRedirects.ts');
  assert.ok(/export function signUpMetadata\(/.test(shared),
    'authRedirects에 signUpMetadata가 없다 — 가입 메타데이터 키가 다시 흩어진다');

  for (const f of ['src/features/auth/services/authService.ts', 'scripts/authmail.ts']) {
    const src = read(f);
    assert.ok(src.includes('signUpMetadata('),
      `${f}: signUpMetadata를 안 쓴다 — 키를 손으로 적으면 또 갈린다`);
    assert.ok(!/full_name/.test(src),
      `${f}: 메타데이터 키를 직접 적었다 — authRedirects의 signUpMetadata를 써라`);
  }
}

console.log('authredirect ✓ auth 호출이 돌아올 주소를 명시하고 · 앱과 스크립트가 같은 상수를 쓴다');
