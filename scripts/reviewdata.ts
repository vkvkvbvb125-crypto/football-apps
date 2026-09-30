/*
  scripts/reviewdata.ts — **Play 심사용 데이터**를 만든다.

  ── 왜 스크립트인가 ───────────────────────────────────────────────
  심사 데이터는 「한 번 만들고 끝」이 아니다. 반려되거나 계정을 갈아야 하면 다시
  만들어야 하고, 그때 손으로 하면 **매번 다른 데이터**가 된다.
  그리고 스크래치패드가 아니라 **저장소에 둔다** — 그래야 검사 범위 안이다
  (2026-09-30에 스크래치패드로 `/auth/v1/signup`을 직접 불러 redirect가 갈렸다.
   서랍 「검사 범위 밖에서 일하면 검사는 아무 말도 안 한다」).

  ── ⚠ 앱 서비스 함수를 import 하지 못하는 이유 ───────────────────
  `src/lib/supabase.ts`가 `react-native`·AsyncStorage를 물어 **node에서 안 열린다.**
  그래서 클라이언트는 여기서 따로 만든다. **그러면 RPC 이름이 갈릴 수 있다** —
  복붙한 값은 갈린다는 것이 이 저장소가 여러 번 본 것이다.
  그래서 **시작할 때 `teamService.ts`를 읽어 이름이 같은지 스스로 확인한다**(아래 tie()).
  갈리면 아무것도 만들지 않고 선다.

  ── 무엇을 여기서 하고 무엇을 앱에서 하나 ────────────────────────
      여기(스크립트)   팀 만들기 · 팀 프로필/설정 · 멤버 넷 합류 ·
                       참석 투표 · 공지 · 게시글 · 투표 · 정산
      앱(화면)         **경기 만들기 — 구장 검색이 화면에만 있다.**
                       카카오 장소 검색은 앱의 PlaceSearchModal을 지나야
                       이름·주소·좌표가 실제 값으로 들어간다.

  ── ⚠ 실팀에 절대 안 닿는다 ──────────────────────────────────────
  대상 팀 이름과 멤버를 **먼저 확인하고 아니면 중단한다**(푸시 스크립트와 같은 방식).
  이 저장소에는 야홍 등 **실제 사람이 쓰는 팀이 17개** 있다.

  ── 쓰는 법 ──────────────────────────────────────────────────────
      KDPW=... npx tsx scripts/reviewdata.ts team      팀 + 설정 + 멤버 넷
      KDPW=... npx tsx scripts/reviewdata.ts state     지금 상태만 본다
*/
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const TEAM_NAME = '뚝섬 목요FC';
/** 이 다섯 말고는 건드리지 않는다 */
const ACCOUNTS = [
  { email: 'reviewer@kickday.app', name: '정민우', admin: true },
  { email: 'vkvkvbvb125+kdtest2@gmail.com', name: '한승우', admin: false },
  { email: 'vkvkvbvb125+kdtest3@gmail.com', name: '박태윤', admin: false },
  { email: 'vkvkvbvb125+kdtest4@gmail.com', name: '오세영', admin: false },
  { email: 'vkvkvbvb125+kdtest5@gmail.com', name: '임재현', admin: false },
];

/* ── 앱과 값이 갈리지 않게 못 박는다 ──────────────────────────── */
/*
  서비스 함수를 import 못 하므로 **이름만이라도** 같은지 본다.
  `teamService.ts`에 없는 RPC를 여기서 부르면 그때는 둘이 갈린 것이다.
*/
const SERVICE = readFileSync(new URL('../src/features/team/services/teamService.ts', import.meta.url), 'utf8');
const tie = (rpc: string) => {
  if (!SERVICE.includes(`'${rpc}'`)) {
    console.error(`x teamService.ts에 '${rpc}'가 없다 — 앱과 갈렸다. 만들지 않고 선다.`);
    process.exit(1);
  }
  return rpc;
};

const env = readFileSync(new URL('../.env', import.meta.url), 'utf8');
const pick = (k: string) => env.split('\n').find((l) => l.startsWith(k + '='))?.split('=').slice(1).join('=').trim();
const URL_ = pick('EXPO_PUBLIC_SUPABASE_URL')!;
const KEY = pick('EXPO_PUBLIC_SUPABASE_ANON_KEY')!;
const PW = process.env.KDPW;
if (!PW) {
  console.error('KDPW 환경변수가 필요하다 (비밀번호는 인자로 받지 않는다 — 셸 기록에 남는다)');
  process.exit(2);
}

const client = () => createClient(URL_, KEY, { auth: { persistSession: false } });

async function signIn(email: string) {
  const c = client();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PW! });
  if (error) throw new Error(`${email} 로그인 실패: ${error.message}`);
  return { c, userId: data.user!.id };
}

/* ── ⚠ 가드 — 실팀에 안 닿는다 ────────────────────────────────── */
async function guard(c: ReturnType<typeof client>, teamId: string) {
  const { data: team } = await c.from('teams').select('id,name').eq('id', teamId).maybeSingle();
  if (!team || team.name !== TEAM_NAME) {
    console.error(`x 대상 팀이 「${TEAM_NAME}」이 아니다 (${team?.name ?? '못 찾음'}). 중단한다.`);
    process.exit(1);
  }
  const { data: members } = await c.from('team_members').select('user_id').eq('team_id', teamId).is('left_at', null);
  if ((members?.length ?? 0) > ACCOUNTS.length) {
    console.error(`x 멤버가 ${members!.length}명이다 — 시험 계정 ${ACCOUNTS.length}명보다 많다. 중단한다.`);
    process.exit(1);
  }
  return team;
}

async function cmdState() {
  const { c, userId } = await signIn(ACCOUNTS[0].email);
  const { data: teams } = await c
    .from('team_members')
    .select('team_id, role, teams(name)')
    .eq('user_id', userId)
    .is('left_at', null);
  console.log(`정민우 소속 팀 ${teams?.length ?? 0}개`);
  for (const t of teams ?? []) console.log('  ', (t as any).teams?.name, (t as any).role);
}

async function cmdTeam() {
  const admin = await signIn(ACCOUNTS[0].email);

  /* 이미 있으면 다시 만들지 않는다 — 두 번 돌려도 팀이 둘이 되면 안 된다 */
  const { data: mine } = await admin.c
    .from('team_members')
    .select('team_id, teams(name)')
    .eq('user_id', admin.userId)
    .is('left_at', null);
  let teamId = (mine ?? []).find((m: any) => m.teams?.name === TEAM_NAME)?.team_id as string | undefined;

  if (!teamId) {
    const { data, error } = await admin.c.rpc(tie('create_team') as 'create_team', { p_name: TEAM_NAME });
    if (error) throw new Error('팀 생성 실패: ' + error.message);
    teamId = (data as any).id;
    console.log('팀 만듦:', TEAM_NAME, teamId);
  } else {
    console.log('팀이 이미 있다:', teamId);
  }

  await guard(admin.c, teamId!);

  /* 팀 프로필 — Demo·테스트 느낌 없이 */
  const { error: upErr } = await admin.c
    .from('teams')
    .update({
      slogan: '목요일 저녁 8시에 모여요',
      region_code: '11200',
      region_label: '서울 성동구',
      avg_headcount: 10,
      skill_level: 'intermediate',
    })
    .eq('id', teamId!);
  if (upErr) throw new Error('팀 프로필 실패: ' + upErr.message);
  console.log('  프로필: 서울 성동구 · 중급 · 평균 10명');

  /* 정기 일정·회비 — team_settings (컬럼 이름은 teamSettingsService의 COLUMN과 같다) */
  const { error: setErr } = await admin.c.from('team_settings').upsert({
    team_id: teamId!,
    default_weekdays: [4], // 목요일
    default_time: '20:00',
    default_capacity: 12,
    fee_mode: 'per_match',
    default_fee: 8000,
    guest_allowed: true,
    guest_fee: 12000,
  });
  if (setErr) throw new Error('팀 설정 실패: ' + setErr.message);
  console.log('  설정: 매주 목 20:00 · 정원 12 · 회비 8,000원');

  /* 초대 코드로 넷 합류 — 앱과 같은 RPC */
  const { data: team } = await admin.c.from('teams').select('invite_code').eq('id', teamId!).single();
  for (const a of ACCOUNTS.slice(1)) {
    const m = await signIn(a.email);
    const { error } = await m.c.rpc(tie('join_team_by_invite') as 'join_team_by_invite', {
      p_invite_code: (team as any).invite_code,
    });
    if (error && !/이미|already/.test(error.message)) throw new Error(`${a.name} 합류 실패: ${error.message}`);
    console.log('  합류:', a.name);
  }

  const { data: after } = await admin.c
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId!)
    .is('left_at', null);
  console.log(`멤버 ${after?.length ?? 0}명`);
  console.log('teamId =', teamId);
}

const cmd = process.argv[2] ?? 'state';
const run = cmd === 'team' ? cmdTeam : cmdState;
run().catch((e) => {
  console.error('x', e.message);
  process.exit(1);
});
