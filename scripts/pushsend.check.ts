/*
  만든 알림 채널과 실제로 보낼 때 쓰는 채널이 같은가.

  이 검사가 생긴 이유. pushService의 ensureAndroidChannel()이 'default' 채널을
  이름 「킥데이 알림」·importance HIGH·진동 [0,250,250,250]·초록 LED로 만든다.
  그런데 notify-team Edge Function이 메시지에 channelId를 안 실어 보냈다.
  에뮬레이터에서 같은 기기로 두 번 보내 나란히 재봤다:

    channelId 있음  → channel=default
    channelId 없음  → channel=expo_notifications_fallback_notification_channel
                      mName=Miscellaneous  mVibrationPattern=null  mLightColor=0

  즉 그 채널은 만들어만 놓고 실제 발송에서는 한 번도 안 쓰이고 있었다.
  사용자의 안드로이드 알림 설정에도 「킥데이 알림」이 아니라 「Miscellaneous」로
  떴다 — 무엇을 끄는지 모르는 이름이다.

  「만드는 자리」와 「쓰는 자리」가 다른 파일에 있고, 사이를 잇는 것이 문자열
  하나다. 둘 중 하나만 바꿔도 조용히 끊긴다. 그 문자열을 여기서 마주 보게 한다.
  이 저장소에서 SQL과 TS를 한 단언으로 묶었던 것(voteguard)과 같은 모양이다.
*/
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { nextIs } from './lib/anchor.ts';
import { atEnd, bump } from './lib/gate';

/* 이스케이프를 쓰지 않는다 — 이 저장소에서 문자열이 셸을 두 번 지나가며 열 번 넘게 샜다 */
const BS = String.fromCharCode(92);
const NL = String.fromCharCode(10);

const SVC = 'src/features/notifications/services/pushService.ts';
const FN = 'supabase/functions/notify-team/index.ts';

const strip = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const svc = strip(readFileSync(SVC, 'utf8'));
const fn = strip(readFileSync(FN, 'utf8'));

const fails: string[] = [];
const ok = (cond: boolean, msg: string) => { bump(); if (!cond) fails.push(msg); };

// ── ① 만드는 채널 이름을 뽑는다 ──
const created = svc.match(/setNotificationChannelAsync\(\s*'([^']+)'/);
ok(!!created, 'ensureAndroidChannel이 채널을 안 만든다');

// ── ② 보낼 때 그 이름을 싣는다 ──
const sent = fn.match(/channelId:\s*'([^']+)'/);
ok(!!sent, "notify-team이 channelId를 안 싣는다 — 안 실으면 Expo 폴백 채널(Miscellaneous)로 간다");

// ── ③ 둘이 같은 이름이다 ── 이 검사의 핵심이다.
if (created && sent) {
  ok(created[1] === sent[1],
     `만드는 채널('${created[1]}')과 보내는 채널('${sent[1]}')이 다르다 — 한쪽만 바꾸면 조용히 끊긴다`);
}

// ── ④ 채널이 실제로 쓸모 있게 설정돼 있다 ──
ok(/AndroidImportance\.HIGH/.test(svc), '채널 중요도가 HIGH가 아니다 — 소리 없이 뜬다');
ok(/vibrationPattern/.test(svc), '진동 패턴이 없다');

// ── ⑤ 늦으면 쓸모없어지는 알림이라 우선순위를 높인다 ──
ok(/priority:\s*'high'/.test(fn),
   "notify-team이 priority: 'high'를 안 싣는다 — 기본값은 Doze에 묶였다 나중에 몰려 도착한다");

// ── ⑥ 발송 실패를 어떻게 다루는가 ──
//    notifyTeam은 던진다(if (error) throw error).
//
//    ⚠ **원래 「전부 .catch로 삼켜라」였다. 의도보다 넓었다.**
//      그 규칙이 든 근거는 둘인데 둘 다 **곁다리 발송**에만 해당한다:
//        · 발송이 실패했다고 「경기 생성」 자체가 깨지면 안 된다
//        · 아무도 안 기다리므로 안 잡으면 unhandled rejection이 된다
//      독촉은 다르다 — **발송이 곧 본 작업이고, 부르는 쪽이 기다린다.**
//      거기서 삼키면 안 갔는데 「전송됨」이 뜬다. 이 저장소에서 실제로 난 일이다.
//
//    그래서 결과를 넘기는가로 가른다:
//      곁다리 (statement 자리)        → .catch로 삼켜라
//      await·return으로 넘기는 자리   → **삼키지 마라.** 부르는 쪽이 결과를 쓴다
//
//    ⚠ 줄 번호로 짚지 않는다 — 코드가 움직이면 엉뚱한 줄을 본다. 전체를 훑는다.
const all: string[] = [];
(function walk(d: string) {
  for (const n of readdirSync(d)) {
    const q = join(d, n);
    if (statSync(q).isDirectory()) walk(q);
    else if (n.endsWith('.ts') || n.endsWith('.tsx')) all.push(q.split(BS).join('/'));
  }
})('src');

let calls = 0;
const sites: string[] = [];
for (const f of all) {
  if (f.endsWith('pushService.ts')) continue;   // 정의부는 뺀다
  const src = strip(readFileSync(f, 'utf8'));
  for (const m of src.matchAll(/notifyTeam\(/g)) {
    calls += 1;
    sites.push(f);
    // 호출 문장이 끝나는 ) 를 찾아 그 뒤에 .catch가 붙는지 본다.
    // 창(N줄)으로 보면 여러 줄에 걸친 호출에서 놓친다 — anchor.ts 여덟째.
    let depth = 0;
    let i = m.index! + 'notifyTeam'.length;
    for (; i < src.length; i += 1) {
      if (src[i] === '(') depth += 1;
      else if (src[i] === ')') { depth -= 1; if (depth === 0) break; }
    }
    const line = src.slice(0, m.index!).split(NL).length;
    /*
      ⚠ **전에는 `slice(i, i + 12)`였다.** 닫는 괄호 뒤에 줄바꿈과 들여쓰기가 들어오면
        `.catch(`가 12자 밖으로 밀려 **안 붙은 것으로 읽힌다** — 포맷만 바뀌어도
        판정이 뒤집힌다. 묻는 것은 「몇 자 안에 있나」가 아니라 **「바로 붙었나」**다.
    */
    const swallowed = nextIs(src, i + 1, '.catch(');
    /* 앞의 공백을 걷어낸 마지막 낱말 — await·return이면 결과를 넘기는 자리다 */
    const before = src.slice(0, m.index!).trimEnd();
    const handed = /\b(await|return)$/.test(before);

    if (handed && swallowed)
      fails.push(`${f}:${line} — await/return으로 넘기면서 .catch로 삼킨다. 부르는 쪽이 실패를 못 본다`);
    if (!handed && !swallowed)
      fails.push(`${f}:${line} — 곁다리 발송인데 .catch가 없다. 발송 실패가 본 작업을 깨뜨린다`);
  }
}

// 보내는 자리 개수가 줄면 알아야 한다 — 없어진 것은 아무도 안 센다.
// ⚠ **개수만 세면 상쇄를 못 본다.**
//   HomeScreen의 죽은 독촉 하나를 지우고 remindVote.ts 하나를 넣었는데 **여전히 8이었다.**
//   개수 단언만 있었으면 그 커밋이 아무 말 없이 지나간다 — 「같다」와 「안 바뀌었다」는 다르다.
//   그래서 개수 옆에 **어디에 있는가**를 같이 건다(anchor.ts 「숫자가 안 변한 것」).
ok(calls === 8, `notifyTeam 호출이 ${calls}곳이다 — 8곳이어야 한다. 늘거나 줄었으면 확인하고 이 숫자를 고쳐라`);

/* 8번의 호출이 7개 파일에 있다 — 일정 화면은 우천 안내와 독촉 둘이 아니라 우천 하나다 */
const WHERE = [
  'AttendanceScreen.tsx',   // 우천 안내
  'BoardPanel.tsx',         // 새 글
  'PostComments.tsx',       // 댓글 · 멘션
  'SettlementScreen.tsx',   // 회비 독촉
  'announcementsStore.ts',  // 공지
  'attendanceStore.ts',     // 새 경기 · 마감
  'remindVote.ts',          // 참석 투표 독촉
];
const where = [...new Set(sites.map((p) => p.split('/').pop()!))].sort();
ok(
  where.join(',') === WHERE.join(','),
  `notifyTeam을 부르는 파일이 달라졌다.
     지금: ${where.join(', ')}
     기대: ${WHERE.join(', ')}`
);

/*
  ── 판정용 발송 스크립트가 **앱과 같은 본문**을 보내는가 (2026-10-02) ──

  딥링크 판정은 `notify-team`을 **앱이 아닌 곳**에서 불러야 한다(보내는 사람이
  excludeUserId로 빠지므로 계정 둘이 필요하다). 그 일을 2026-09-29·30에
  **스크래치패드**에서 했고, 2026-10-02에 다시 밟으려 하자 **스크립트가 없어서**
  나는 「기기 둘이 필요하다」는 틀린 결론을 냈다.

  ⚠ 그래서 `scripts/pushprobe.ts`로 저장소에 넣었다. 다만 앱 코드를 import하지
    못해(`src/lib/supabase.ts`가 react-native를 문다) **본문 모양을 베껴 적었다.**
    베낀 값은 갈린다 — 이 저장소가 여러 번 본 것이다. 그래서 **키를 마주 본다.**
*/
{
  const probe = strip(readFileSync('scripts/pushprobe.ts', 'utf8'));

  /* ⚠ 정규식 이스케이프를 쓰지 않는다 — 셸 층을 지나며 무너진 적이 있다.
     양쪽에서 **키 집합을 뽑아** 비교한다. */
  const bodyKeys = (src: string) => {
    const at = src.indexOf('body: {');
    if (at < 0) return [];
    const close = src.indexOf('}', at);
    return src
      .slice(at + 'body: {'.length, close)
      .split(',')
      .map((k) => k.trim().split(':')[0].trim())
      .filter(Boolean)
      .sort();
  };
  const appKeys = bodyKeys(svc);
  const probeKeys = bodyKeys(probe);
  ok(appKeys.length >= 6, `앱 본문의 키가 ${appKeys.length}개다 — 일곱쯤이어야 한다`);
  const missing = appKeys.filter((k) => !probeKeys.includes(k));
  ok(missing.length === 0, `pushprobe에 없는 키: ${missing.join(' · ')} — 앱과 본문이 갈렸다`);
  const extra = probeKeys.filter((k) => !appKeys.includes(k));
  ok(extra.length === 0, `pushprobe에만 있는 키: ${extra.join(' · ')} — 함수가 모르는 값을 보낸다`);

  ok(probe.includes("const TEAM_NAME = '한강 목요FC'"),
     'pushprobe에 팀 이름 가드가 없다 — 실팀에 푸시가 나갈 수 있다');
  ok(probe.includes('sent === 0'),
     'pushprobe가 sent 0을 안 본다 — 「오류가 없었다」를 도착 근거로 쓰게 된다');
}

atEnd(() => {
  if (fails.length) {
    console.error(fails.map((f) => '  ✗ ' + f).join('\n'));
    process.exitCode = 1;
      return;
  }

});
