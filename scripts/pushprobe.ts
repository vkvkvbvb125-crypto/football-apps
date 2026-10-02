/*
  scripts/pushprobe.ts — **딥링크 판정용 푸시를 보낸다.**

  ── 왜 저장소에 있나 ──────────────────────────────────────────────
  2026-09-29·30에 같은 일을 **스크래치패드 스크립트**로 했다. 그래서
  2026-10-02에 다시 밟으려 했을 때 **「그런 스크립트가 없다」**가 됐고,
  나는 「기기 둘이 필요하다」는 **틀린 결론**을 냈다. 사용자가 「9/30에 밟았다」고
  바로잡아 줘서 알았다.

  ⚠ 필요한 것은 **계정 둘**이지 기기 둘이 아니다. `notify-team`이 보내는 사람을
    `excludeUserId`로 빼므로, **보내는 계정**과 **기기에 로그인한 계정**만 다르면 된다.
  ⚠ 서랍의 규칙 그대로다: **검사 범위 밖에서 일하면 검사는 아무 말도 안 하고,
    다음에 그 일이 있었다는 사실도 안 남는다.**

  ── 무엇을 하나 ───────────────────────────────────────────────────
  앱의 `pushService.notifyTeam`과 **같은 본문**으로 `notify-team`을 부른다:

      { teamId, title, body, excludeUserId, userIds, kind, target }

  ⚠ 앱 코드를 import하지 못한다(`src/lib/supabase.ts`가 react-native를 문다).
    그래서 **모양을 베껴 적는다** — 그게 이 파일의 약점이고, `pushprobe.check`가
    앱 쪽 호출과 키가 같은지 마주 보게 한다.

  ── 쓰는 법 ───────────────────────────────────────────────────────
      KDPW=... npx tsx scripts/pushprobe.ts <보내는사람> <kind> [받는사람]

      kind:  new_match | settlement | announcement | mention
      예:    KDPW=... npx tsx scripts/pushprobe.ts 한승우 mention 정민우

  ⚠ **야홍 등 실팀에 절대 안 보낸다.** 대상 팀이 한강 목요FC가 아니면 선다.
  ⚠ 실제 푸시가 나간다. 받는 사람의 기기가 울린다.
*/
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const TEAM_NAME = '한강 목요FC';

const ACCOUNTS: Record<string, string> = {
  정민우: 'reviewer@kickday.app',
  한승우: 'vkvkvbvb125+kdtest2@gmail.com',
  박태윤: 'vkvkvbvb125+kdtest3@gmail.com',
  오세영: 'vkvkvbvb125+kdtest4@gmail.com',
  임재현: 'vkvkvbvb125+kdtest5@gmail.com',
  강태호: 'vkvkvbvb125+kdtest6@gmail.com',
  노기현: 'vkvkvbvb125+kdtest7@gmail.com',
  배종원: 'vkvkvbvb125+kdtest8@gmail.com',
};

const KINDS = ['new_match', 'settlement', 'announcement', 'mention'] as const;
type Kind = (typeof KINDS)[number];

const [, , sender, kind, receiver] = process.argv;
if (!sender || !ACCOUNTS[sender] || !KINDS.includes(kind as Kind)) {
  console.error('쓰는 법: KDPW=... npx tsx scripts/pushprobe.ts <보내는사람> <kind> [받는사람]');
  console.error(`  보내는사람: ${Object.keys(ACCOUNTS).join(' · ')}`);
  console.error(`  kind: ${KINDS.join(' | ')}`);
  process.exit(2);
}

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trimStart().startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const password = process.env.KDPW;
if (!password) {
  console.error('KDPW 환경변수에 비밀번호를 넣어라 — 인자로 받으면 셸 기록에 남는다');
  process.exit(2);
}

async function main() {
  const c = createClient(env.EXPO_PUBLIC_SUPABASE_URL, env.EXPO_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  const { data: auth, error: authErr } = await c.auth.signInWithPassword({
    email: ACCOUNTS[sender],
    password: password!,
  });
  if (authErr) throw new Error(`${sender} 로그인 실패: ${authErr.message}`);
  const senderId = auth.user!.id;

  const { data: mine } = await c
    .from('team_members')
    .select('team_id, teams(name)')
    .eq('user_id', senderId)
    .is('left_at', null);
  const row = (mine ?? []).find((m: { teams?: { name?: string } }) => m.teams?.name === TEAM_NAME);
  if (!row) {
    console.error(`x ${sender}는 「${TEAM_NAME}」 소속이 아니다. 중단한다.`);
    process.exit(1);
  }
  const teamId = (row as { team_id: string }).team_id;

  /* ⚠ 실팀 가드 — 이름을 다시 읽어 확인한다 */
  const { data: team } = await c.from('teams').select('name').eq('id', teamId).single();
  if (!team || (team as { name: string }).name !== TEAM_NAME) {
    console.error(`x 대상 팀이 「${TEAM_NAME}」이 아니다. 중단한다.`);
    process.exit(1);
  }

  /* 받는 사람을 지정하면 그 사람에게만 — 안 하면 보내는 사람 빼고 팀 전체 */
  let userIds: string[] | undefined;
  if (receiver) {
    const email = ACCOUNTS[receiver];
    if (!email) throw new Error(`받는사람을 모른다: ${receiver}`);
    const { data: rc } = await createClient(
      env.EXPO_PUBLIC_SUPABASE_URL,
      env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      { auth: { persistSession: false } }
    ).auth.signInWithPassword({ email, password: password! });
    if (!rc?.user) throw new Error(`${receiver} 로그인 실패`);
    userIds = [rc.user.id];
  }

  /*
    ⚠ **target은 목적지가 요구하는 값이다 — id가 아니다.**
      일정 화면은 matchDate(ISO)를, 공지는 announcementId를, 글은 postId를 받는다
      (`notificationRoute.ts` 머리말). 그래서 kind마다 실을 것이 다르다.
    ⚠ 여기서는 **이미 있는 행의 값**을 읽어 싣는다. 새로 만들지 않는다 —
      심사 데이터를 늘리지 않으려는 것이다.
  */
  const target: Record<string, string> = {};
  if (kind === 'new_match') {
    const { data } = await c
      .from('matches')
      .select('match_date')
      .eq('team_id', teamId)
      .neq('status', 'completed')
      .order('match_date')
      .limit(1);
    const d = (data ?? [])[0] as { match_date: string } | undefined;
    if (!d) throw new Error('예정 경기를 못 찾았다');
    target.matchDate = d.match_date;
  } else if (kind === 'settlement') {
    const { data } = await c.from('settlements').select('id').eq('team_id', teamId).limit(1);
    const d = (data ?? [])[0] as { id: string } | undefined;
    if (!d) throw new Error('정산을 못 찾았다');
    target.settlementId = d.id;
  } else if (kind === 'announcement') {
    const { data } = await c.from('announcements').select('id').eq('team_id', teamId).limit(1);
    const d = (data ?? [])[0] as { id: string } | undefined;
    if (!d) throw new Error('공지를 못 찾았다');
    target.announcementId = d.id;
  } else {
    const { data } = await c.from('posts').select('id').eq('team_id', teamId).limit(1);
    const d = (data ?? [])[0] as { id: string } | undefined;
    if (!d) throw new Error('게시글을 못 찾았다');
    target.postId = d.id;
  }

  const TITLE: Record<Kind, string> = {
    new_match: '새 경기가 열렸어요',
    settlement: '정산이 등록됐어요',
    announcement: '새 공지가 올라왔어요',
    mention: `${sender}님이 회원님을 언급했어요`,
  };

  console.log(`보낸다: ${sender} → ${receiver ?? '팀 전체'}  kind=${kind}`);
  console.log(`  target  ${JSON.stringify(target)}`);

  /* ⚠ 앱의 notifyTeam과 **같은 키**다(pushService.ts). pushprobe.check가 마주 본다 */
  const { data, error } = await c.functions.invoke('notify-team', {
    body: {
      teamId,
      title: TITLE[kind as Kind],
      body: '딥링크 판정용입니다',
      excludeUserId: senderId,
      userIds,
      kind,
      target,
    },
  });
  if (error) throw new Error('notify-team 실패: ' + error.message);
  console.log(`  결과  ${JSON.stringify(data)}`);
  /*
    ⚠ **`sent`가 0이면 아무에게도 안 갔다.** 토큰이 없거나 알림을 꺼 둔 것이다 —
      「오류가 없었다」를 도착 근거로 쓰지 마라.
  */
  const sent = (data as { sent?: number } | null)?.sent ?? 0;
  if (sent === 0) {
    console.error('x sent가 0이다 — 받는 사람의 푸시 토큰이 없거나 알림이 꺼져 있다');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('x', e instanceof Error ? e.message : e);
  process.exit(1);
});
