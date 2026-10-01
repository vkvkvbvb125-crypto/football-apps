/*
  오류 문구가 화면에 어떻게 도달하는가 — **두 방향**을 다 본다.

  이 catch들에는 두 종류가 섞여 들어온다. 서비스가 사람 말로 던진 것과
  Postgres·Storage·Functions의 원문이다. 그래서 실패도 두 가지고, **성격이 반대다:**

    ① 사람 말이 덮인다   「마지막 총무는 팀을 나갈 수 없어요. 먼저 다른 총무를
                        임명해주세요」가 「잠시 후 다시 시도해주세요」가 된다 →
                        **영원히 안 되는 일을 다시 시도하라고 안내한다**
    ② 원문이 샌다        duplicate key value violates unique constraint
                        "matches_team_date_uniq" 가 그대로 뜬다 →
                        읽을 수 없고 테이블·제약 이름이 노출된다

  ⚠ **한쪽만 보는 단언은 다른 쪽을 통과시킨다.** 전부 덮으면 ②는 0이 되지만 ①이
    다섯 난다. 전부 그대로 두면 ①은 0이지만 ②가 샌다. 이 저장소에서 한쪽만 보는
    단언이 여러 번 새어나갔으므로 두 방향을 각각 단언한다.
*/
import { readFileSync } from 'node:fs';
import { atEnd, bump } from './lib/gate';

const NL = String.fromCharCode(10);
const fails: string[] = [];
const ok = (cond: boolean, msg: string) => { bump(); if (!cond) fails.push(msg); };
const strip = (s: string) =>
  s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const read = (p: string) => strip(readFileSync(p, 'utf8'));

// ── ⓪ 통로가 있는가 ──
const db = read('src/lib/dbError.ts');
ok(/export class UserFacingError extends Error/.test(db), 'UserFacingError 클래스가 없다');
/*
  통과 갈래가 **맨 앞**이어야 한다. 아래 switch는 code로 가르는데 사람 말은 code가
  없어서 default(GENERIC)로 떨어진다 — 순서가 밀리면 조용히 덮인다.
*/
const passAt = db.indexOf('if (err instanceof UserFacingError) return err.message;');
const switchAt = db.indexOf('switch (e.code)');
ok(passAt > 0, 'toUserMessage에 UserFacingError 통과 갈래가 없다');
ok(passAt < switchAt, '통과 갈래가 switch보다 뒤에 있다 — 사람 말이 GENERIC으로 덮인다');

// ── ① 사람 말이 화면까지 간다 ──
/*
  다섯 자리. 각각 「막힌 이유」와 「할 수 있는 일」을 담고 있어서 덮으면 손해가 크다.
  ⚠ 문장까지 확인한다. 클래스만 세면 문구를 「저장 실패」로 바꿔도 통과하는데,
    그건 GENERIC과 다를 바 없어서 이 클래스로 던질 이유가 없어진다.
*/
const ST: string = 'src/features/settlement/stores/settlementStore.ts';
const HUMAN: [string, string][] = [
  ['src/features/settings/services/avatarService.ts', '사진 접근을 허용해야 바꿀 수 있어요'],
  ['src/features/settlement/stores/settlementStore.ts', '이미 입금 확인된 사람은 제외할 수 없어요'],
  ['src/features/settlement/stores/settlementStore.ts', '마지막 한 명은 제외할 수 없어요'],
  /* 낙관적 잠금에 걸렸을 때. 「막힌 이유」와 「할 수 있는 일」이 둘 다 들어 있어야 하는
     자리라 특히 덮이면 안 된다 — 총무는 자기가 무엇을 잘못했는지 알 방법이 없다.
     ⚠ **사용자가 실제로 할 수 있는 것만 적는다.** 처음엔 「「현황 새로고침」을 누르고」였다.
       그 버튼이 실재하긴 하지만(당겨서 새로고침은 없다 — RefreshControl 0곳),
       막힌 쪽은 이미 한 번 헛수고한 사람이라 손으로 할 일을 더 주지 않는다.
       화면이 실패 직후 목록을 다시 읽고, 남은 할 일은 「다시 해주세요」 하나다. */
  ['src/features/settlement/stores/settlementStore.ts', '다른 총무가 방금 금액을 바꿨어요. 금액을 새로 불러왔어요 — 다시 해주세요'],
  /*
    ── 0행 무음 실패 (2026-09-30) ────────────────────────────────────
    돈 만지는 쓰기가 **조건이 안 맞아 0행**이어도 supabase는 오류를 안 준다.
    스토어는 곧바로 낙관적으로 화면을 덮으므로 **장부는 그대로인데 화면만 바뀐다.**
    일곱 자리 전부에 `.select('id')` + 개수 비교를 넣고, 막혔을 때 사람 말로 던진다.

    ⚠ 문구가 「저장 실패」 같은 일반 문장이면 GENERIC과 다를 바 없어 이 클래스로
      던질 이유가 없다(이 파일 머리말). **무엇이 안 저장됐는지**를 각각 적는다.
    ⚠ 「다」가 들어간 둘은 **부분 성공**도 잡는 자리다 — 절반만 바뀐 장부는
      안 바뀐 장부보다 나쁘다.
  */
  ['src/features/settlement/stores/settlementStore.ts', '정산은 만들어졌는데 몫이 다 들어가지 않았어요. 정산을 지우고 다시 만들어주세요'],
  ['src/features/settlement/stores/settlementStore.ts', '메모와 마감일이 저장되지 않았어요. 새로고침하고 다시 해주세요'],
  ['src/features/settlement/stores/settlementStore.ts', '제외가 저장되지 않았어요. 새로고침하고 다시 해주세요'],
  ['src/features/settlement/stores/settlementStore.ts', '남은 사람의 금액이 다 바뀌지 않았어요. 새로고침해서 금액을 확인해주세요'],
  ['src/features/settlement/stores/settlementStore.ts', '입금 표시가 저장되지 않았어요. 새로고침하고 다시 해주세요'],
  ['src/features/settlement/stores/settlementStore.ts', '입금 확인이 다 저장되지 않았어요. 새로고침해서 확인해주세요'],
  ['src/features/settlement/stores/settlementStore.ts', '정산 마감이 저장되지 않았어요. 새로고침하고 다시 해주세요'],
];
for (const [f, msg] of HUMAN) {
  const src = read(f);
  ok(src.includes(`UserFacingError('${msg}')`),
     `${f.split('/').pop()}: 「${msg.slice(0, 20)}…」이 UserFacingError로 안 던져진다 — 화면에서 덮인다`);
}
/* 던지는 자리를 전부 센다. 하나가 더 생기면 이 목록에 넣어야 한다 —
   그래야 「문구 없이 클래스만 바꾸기」가 통과하지 못한다 */
const thrownCount = HUMAN.map(([f]) => f)
  .filter((f, i, a) => a.indexOf(f) === i)
  .reduce((n, f) => n + (read(f).match(/new UserFacingError\(/g) ?? []).length, 0);
ok(thrownCount === HUMAN.length,
   `UserFacingError를 던지는 자리가 ${thrownCount}곳인데 목록은 ${HUMAN.length}곳이다 — 새로 생긴 것을 목록에 넣어라`);

/*
  ── ①-b 서버가 쓴 사람 말도 화면까지 가는가 ──────────────────────

  위 HUMAN은 **클라이언트가 리터럴로 던지는** 문구다. 2026-09-18에 성격이 다른 자리가
  하나 생겼다 — 「마지막 총무는 팀을 나갈 수 없어요」를 **서버가** 던진다.
  `leave_team()` RPC가 P0001로 올려 보내고, 클라이언트는 그걸 받아 전달만 한다.
  문구가 소스에 리터럴로 없으므로 위 방식으로는 못 본다.

  ⚠ 그냥 두면 toUserMessage의 switch가 default로 떨어뜨려
    **「문제가 생겼어요. 잠시 후 다시 시도해주세요」**가 뜬다 — 기기에서 실제로 봤다.
    영원히 안 되는 일을 다시 시도하라고 말하는 셈이다.
  ⚠ P0001을 toUserMessage에서 통째로 열면 안 된다 — join_team_by_invite의
    'invalid invite code'(영어 개발자 문구)도 같은 코드다. **호출 단위로** 연다.
*/
{
  const svc = read('src/features/team/services/teamService.ts');
  const from = svc.indexOf('export async function leaveTeam');
  ok(from > 0, 'teamService의 leaveTeam을 못 찾았다 — 이름이 바뀌었으면 이 검사도 고쳐라');
  const body = svc.slice(from, svc.indexOf('export async function', from + 10));
  ok(/'P0001'/.test(body), 'leaveTeam이 P0001을 안 가른다 — 서버 문구가 「문제가 생겼어요」로 덮인다');
  ok(/new UserFacingError\(error\.message\)/.test(body),
     'leaveTeam이 서버 문구를 UserFacingError로 안 바꾼다 — toUserMessage가 통과시키지 않는다');
  /* 통째로 여는 것을 막는다 — 영어 개발자 문구가 화면에 샌다 */
  ok(!/case '?P0001'?:/.test(read('src/lib/dbError.ts')),
     "dbError가 P0001을 통째로 통과시킨다 — 'invalid invite code' 같은 개발자 문구가 화면에 샌다");
}

// ── ② 원문이 화면에 안 샌다 ──
/*
  일곱 자리. 「err.message를 화면 문구로 쓰는가」를 본다.
  ⚠ 부정 단언이라 변이로 확인했다. 한 곳이라도 되돌리면 잡힌다.
*/
const SCREENS = [
  'src/features/settings/screens/MySettingsScreen.tsx',
  'src/features/settings/screens/ProfileDetailScreen.tsx',
  'src/features/settlement/screens/SettlementScreen.tsx',
  'src/features/team/screens/TeamHomeScreen.tsx',
  'src/features/team/screens/TeamSettingsScreen.tsx',
];
const RAW = /(err|e)\s*(instanceof Error\s*\?\s*\1\.message|\?\.message\s*\?\?)/;
for (const f of SCREENS) {
  const src = read(f);
  const bad = src.split(NL).filter((ln) => RAW.test(ln) && !/console\./.test(ln));
  ok(bad.length === 0,
     `${f.split('/').pop()}: 오류 원문을 화면에 그대로 쓴다 — ${bad[0]?.trim().slice(0, 60)}`);
  ok(/toUserMessage\(/.test(src), `${f.split('/').pop()}: toUserMessage를 안 쓴다`);
}

// ── ③ 원문은 콘솔에 남는다 ──
/*
  덮되 버리지 않는다. [push]·[auth]와 같은 표지 방식이다 —
  남기지 않으면 「사용자도 모르고 우리도 모르는」 실패가 된다.
*/
ok(/console\.error\(`\[\$\{where\}\]`/.test(db),
   'toUserMessage가 원문을 콘솔에 안 남긴다 — 덮기만 하면 디버깅할 방법이 없다');
/* 그런데 사람 말은 남기지 않는다 — 오류가 아니라 의도한 안내라 소음이 된다 */
ok(passAt < db.indexOf('console.error'),
   '사람 말도 콘솔에 남는다 — 의도한 안내가 오류 로그를 채운다');

/*
  ── ①-c 던진 것을 **부르는 쪽이 받는가** (2026-10-01) ──────────────

  위 HUMAN은 「리터럴로 던지는가」만 본다. 그런데 2026-10-01에 그 단언을 전부
  통과시키고도 **문구가 화면에 못 오는** 자리가 셋 있었다:

      onConfirmSelected  `await confirmPaid(ids)` — try/catch 없음
      onMarkPaid         `markPaid(id, on)` — 반환 promise를 버림
      onComplete         `completeSettlement(id)` — 반환 promise를 버림

  스토어에 「0행이면 던진다」를 넣으면서 생긴 틈이다. **던지는 쪽만 고치면
  삼켜진 거절이 된다** — 릴리스에서는 redbox도 없이 조용히 사라진다.
  사용자는 눌렀는데 아무 일도 안 일어난 것을 본다.

  ⚠ `errorseen.check`는 이걸 못 본다. 그 검사는 **`set({ error })`** 쪽을 보는데
    `settlementStore`는 **던지기만** 한다.

  그래서 **던지는 동작마다 그 화면에 catch가 있는지**를 이름으로 확인한다.
  `toUserMessage(e, …, '<이름>')`의 세 번째 인자가 그 자리의 이름이다.
*/
{
  const screen = read('src/features/settlement/screens/SettlementScreen.tsx');
  /* settlementStore에서 UserFacingError를 던질 수 있는 동작 전부 */
  const CAUGHT = [
    'confirmPaid',
    'markPaid',
    'completeSettlement',
    'updateDetails',
    'exemptShare',
    'createSettlement',
  ];
  /*
    ⚠ **「있다」가 아니라 「개수」로 잰다.** 처음에 `includes`로 썼더니
      `markPaid`가 **두 곳**이라 한쪽 catch를 지워도 통과했다(변이 시험이 잡았다).
      부르는 자리마다 받는 자리가 있어야 한다.
    ⚠ read()가 주석을 지우므로 주석 속 예시는 안 세어진다.
  */
  const count = (re: RegExp) => (screen.match(re) ?? []).length;
  for (const name of CAUGHT) {
    const calls = count(new RegExp(`${name}\\(`, 'g'));
    const caught = count(new RegExp(`'${name}'\\)`, 'g'));
    ok(calls > 0, `SettlementScreen에 ${name} 호출이 없다 — 이름이 바뀌었으면 이 목록도 고쳐라`);
    ok(
      caught >= calls,
      `SettlementScreen: ${name} 호출 ${calls}곳 중 받는 곳이 ${caught}곳이다 — ` +
        `안 받는 자리의 문구는 화면에 못 온다`
    );
  }
  /* 받기만 하고 안 그리면 같은 일이다 */
  const shown = count(/showError\(toUserMessage\(/g);
  ok(
    shown >= CAUGHT.length,
    `showError(toUserMessage(…))가 ${shown}곳인데 던지는 동작은 ${CAUGHT.length}개다 — 받고 안 그리는 자리가 있다`
  );
}

atEnd(() => {
  if (fails.length) {
    console.error(fails.map((f) => '  x ' + f).join(NL));
    process.exitCode = 1;
      return;
  }
  console.log('usererror ok');
});
