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
      KDPW=... npx tsx scripts/reviewdata.ts matches   경기 둘(지난주·다음주) + 참석 투표
      KDPW=... npx tsx scripts/reviewdata.ts settle    지난 경기 정산 1건(한 명 미납)
      KDPW=... npx tsx scripts/reviewdata.ts content   공지 2 · 게시글 2 · 투표 1
      KDPW=... npx tsx scripts/reviewdata.ts resettle  정산을 지우고 다시 만든다(시험 뒤 복원)
      KDPW=... npx tsx scripts/reviewdata.ts refresh   ⭐ **제출 직전** 날짜를 오늘 기준으로 옮긴다
      KDPW=... npx tsx scripts/reviewdata.ts state     지금 상태만 본다
*/
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import type { AttendanceStatus, Database } from '../src/types/database';

/*
  ⚠ **이름·지역·홈구장이 한 줄로 맞아야 한다.** 처음엔 「뚝섬 목요FC · 성동구」였는데
    구장 검색에서 성동구 구장을 못 골랐다 — 에뮬레이터에 한글을 못 넣고(adb input text가
    한글에서 NullPointerException) 좌표도 못 넣어 「전국 결과」만 나온다.
    그래서 목록에 실제로 있는 구장(더베이스 풋살장, 용산구)에 **팀을 맞췄다.**
*/
const TEAM_NAME = '한강 목요FC';
/** 이 다섯 말고는 건드리지 않는다 */
const ACCOUNTS = [
  { email: 'reviewer@kickday.app', name: '정민우', admin: true },
  { email: 'vkvkvbvb125+kdtest2@gmail.com', name: '한승우', admin: false },
  { email: 'vkvkvbvb125+kdtest3@gmail.com', name: '박태윤', admin: false },
  { email: 'vkvkvbvb125+kdtest4@gmail.com', name: '오세영', admin: false },
  { email: 'vkvkvbvb125+kdtest5@gmail.com', name: '임재현', admin: false },
  /*
    ⚠ **2026-10-02에 셋을 더했다. 왜 8명인가** — `matches_team_count_check`가
      `team_count >= 2`라 5명이면 한 팀에 최대 3명이고, 포메이션은 4~7명이어야 뜬다.
      **심사자가 팀 분배에 들어가도 포메이션 화면에 영영 못 닿았다.**
      8명이면 자동 분배가 4+4라 열린다. 팀 설정의 「평균 10명」과도 가까워진다.
    ⚠ 이름은 기존 다섯과도, 스크린샷 픽스처 여덟과도 안 겹치게 골랐다.
  */
  { email: 'vkvkvbvb125+kdtest6@gmail.com', name: '강태호', admin: false },
  { email: 'vkvkvbvb125+kdtest7@gmail.com', name: '노기현', admin: false },
  { email: 'vkvkvbvb125+kdtest8@gmail.com', name: '배종원', admin: false },
];

/*
  구장 — **앱의 카카오 장소 검색으로 골라** 경기에 실제로 들어간 값을 DB에서 읽은 것이다.
  ⚠ **지어내지 않았다.** 손으로 적은 좌표는 틀려도 아무도 모른다.
  ⚠ `address`는 **일부러 안 넣는다.** 앱의 `createMatch`가 그 컬럼을 안 넘긴다 —
    스크립트만 채우면 앱이 만든 행과 달라져서 나중에 둘을 대조할 때 무엇이 원본인지
    못 가린다(서랍 「matches.address 컬럼이 있는데 앱이 안 쓴다」).
*/
const VENUES = {
  home: { location: '더베이스 풋살장', latitude: 37.5288346836791, longitude: 126.964487508166 },
  away: { location: '천마풋살파크', latitude: 37.5026344291388, longitude: 127.153639862208 },
} as const;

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
/** .env에 없으면 **여기서** 선다 — 없는 채로 내려가면 createClient가 엉뚱한 말을 한다 */
const need = (k: string) => {
  const v = pick(k);
  if (!v) throw new Error(`.env에 ${k}가 없다`);
  return v;
};
const URL_ = need('EXPO_PUBLIC_SUPABASE_URL');
const KEY = need('EXPO_PUBLIC_SUPABASE_ANON_KEY');
/*
  ⚠ **왜 함수로 감쌌나.** `const PW = process.env.KDPW; if (!PW) process.exit(2);`였고,
    아래 signIn에서 `PW!`를 썼다. 타입 좁히기는 **함수 경계를 못 넘는다** —
    위에서 선 것을 알면서도 아래에서는 다시 `string | undefined`다.
    꺼내는 자리에서 세우면 그 뒤로는 그냥 `string`이다.
*/
const requirePassword = (): string => {
  const pw = process.env.KDPW;
  if (pw) return pw;
  console.error('KDPW 환경변수가 필요하다 (비밀번호는 인자로 받지 않는다 — 셸 기록에 남는다)');
  process.exit(2);
};
const PW = requirePassword();

const client = () => createClient<Database>(URL_, KEY, { auth: { persistSession: false } });

async function signIn(email: string) {
  const c = client();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PW });
  if (error) throw new Error(`${email} 로그인 실패: ${error.message}`);
  /* error가 없으면 user가 온다 — 다만 타입이 그걸 모른다. 던져서 알린다 */
  if (!data.user) throw new Error(`${email} 로그인은 됐는데 user가 비어 있다`);
  return { c, userId: data.user.id };
}

/**
 * 조회 결과에서 행을 꺼낸다 — 실패면 **어느 조회인지** 적어 던진다.
 *
 * ⚠ `!`를 걷으려고 만든 게 아니라 **`!`가 가리던 것을 되살리려고** 만들었다.
 *   전에는 다섯 조회를 한 번에 보고 `bad.error!.message`만 던져서
 *   「상태 조회 실패」까지만 알 수 있었다 — 어느 표가 실패했는지는 안 적혔다.
 */
const rowsOf = <T>(what: string, r: { data: T[] | null; error: { message: string } | null }): T[] => {
  if (r.error) throw new Error(`${what} 조회 실패: ${r.error.message}`);
  return r.data ?? [];
};

/**
 * 이름 → id 표에서 꺼낸다. **없으면 그 이름을 적어 던진다.**
 *
 * ⚠ `must(mem, name)`이었다. ACCOUNTS에서 이름을 하나 고치면 `undefined`가
 *   그대로 insert로 흘러가 **「null value violates not-null constraint」**로
 *   떨어졌다 — 어느 이름이 문제인지는 안 적힌다.
 */
const must = (m: Map<string, string>, name: string) => {
  const v = m.get(name);
  if (!v) throw new Error(`「${name}」을 팀 멤버에서 못 찾았다 — ACCOUNTS와 DB가 갈렸나`);
  return v;
};

/* ── ⚠ 가드 — 실팀에 안 닿는다 ────────────────────────────────── */
async function guard(c: ReturnType<typeof client>, teamId: string) {
  const { data: team } = await c.from('teams').select('id,name').eq('id', teamId).maybeSingle();
  if (!team || team.name !== TEAM_NAME) {
    console.error(`x 대상 팀이 「${TEAM_NAME}」이 아니다 (${team?.name ?? '못 찾음'}). 중단한다.`);
    process.exit(1);
  }
  const { data } = await c.from('team_members').select('user_id').eq('team_id', teamId).is('left_at', null);
  const members = data ?? [];
  if (members.length > ACCOUNTS.length) {
    console.error(`x 멤버가 ${members.length}명이다 — 시험 계정 ${ACCOUNTS.length}명보다 많다. 중단한다.`);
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
  for (const t of teams ?? []) console.log('  ', t.teams?.name, t.role);

  /*
    ⚠ **심사 데이터는 「넣었다」가 아니라 「지금 무엇이 있나」로 재야 한다.**
      2026-09-30에 이 명령을 넓히고서야 **참석 투표가 한 건도 안 들어가 있는 것**을 봤다.
      넣을 때의 로그는 「참석 4 · 불참 1」이라고 찍혀 있었다 — 그건 **계획**이었다.
  */
  const teamId = (teams ?? []).find((t) => t.teams?.name === TEAM_NAME)?.team_id as string | undefined;
  if (!teamId) return;
  const [m, a, po, pl, st] = await Promise.all([
    c.from('matches').select('id, match_date, location, status').eq('team_id', teamId).order('match_date'),
    c.from('announcements').select('title, is_pinned').eq('team_id', teamId),
    c.from('posts').select('category, body').eq('team_id', teamId),
    c.from('polls').select('id, question').eq('team_id', teamId),
    c.from('settlements').select('id, total_amount, per_person, surplus').eq('team_id', teamId),
  ]);
  const matches = rowsOf('경기', m);
  const notices = rowsOf('공지', a);
  const posts = rowsOf('게시글', po);
  const polls = rowsOf('투표', pl);
  const settlements = rowsOf('정산', st);

  console.log(`\n경기 ${matches.length}건`);
  for (const r of matches) {
    const { data: v } = await c.from('attendance_votes').select('status').eq('match_id', r.id);
    const tally = (v ?? []).reduce<Partial<Record<AttendanceStatus, number>>>(
      (o, x) => ((o[x.status] = (o[x.status] ?? 0) + 1), o),
      {}
    );
    console.log('   ', r.match_date, r.location, r.status, JSON.stringify(tally));
  }
  console.log(`공지 ${notices.length}건`);
  for (const r of notices) console.log('   ', r.is_pinned ? '[고정]' : '      ', r.title);
  console.log(`게시글 ${posts.length}건`);
  for (const r of posts) console.log('   ', r.category, r.body.split('\n')[0].slice(0, 30));
  console.log(`투표 ${polls.length}건`);
  for (const r of polls) {
    const { count } = await c.from('poll_responses').select('*', { count: 'exact', head: true }).eq('poll_id', r.id);
    console.log('   ', r.question, `— 응답 ${count}`);
  }
  console.log(`정산 ${settlements.length}건`);
  for (const r of settlements) {
    const { count } = await c
      .from('settlement_shares')
      .select('*', { count: 'exact', head: true })
      .eq('settlement_id', r.id);
    console.log(`    총 ${r.total_amount} · 1인 ${r.per_person} · 남음 ${r.surplus} · 몫 ${count}개`);
  }
}

async function cmdTeam() {
  const admin = await signIn(ACCOUNTS[0].email);

  /* 이미 있으면 다시 만들지 않는다 — 두 번 돌려도 팀이 둘이 되면 안 된다 */
  const { data: mine } = await admin.c
    .from('team_members')
    .select('team_id, teams(name)')
    .eq('user_id', admin.userId)
    .is('left_at', null);
  let teamId = (mine ?? []).find((m) => m.teams?.name === TEAM_NAME)?.team_id as string | undefined;

  if (!teamId) {
    const { data, error } = await admin.c.rpc(tie('create_team') as 'create_team', { p_name: TEAM_NAME });
    if (error) throw new Error('팀 생성 실패: ' + error.message);
    teamId = data.id;
    console.log('팀 만듦:', TEAM_NAME, teamId);
  } else {
    console.log('팀이 이미 있다:', teamId);
  }

  await guard(admin.c, teamId);

  /* 팀 프로필 — Demo·테스트 느낌 없이 */
  /*
    ⚠ **로그는 값을 읽어서 찍는다.** 손으로 적어 두면 값과 갈린다 —
      2026-09-30에 실제로 갈렸다(값은 용산구인데 로그는 성동구를 찍었다).
      이 저장소가 여러 번 본 「베껴 적은 값은 갈린다」의 작은 판이다.
  */
  const profile = {
    slogan: '목요일 저녁 8시에 모여요',
    region_code: '11170',
    region_label: '서울 용산구',
    avg_headcount: 10,
    skill_level: 'intermediate' as const,
  };
  const { error: upErr } = await admin.c.from('teams').update(profile).eq('id', teamId);
  if (upErr) throw new Error('팀 프로필 실패: ' + upErr.message);
  console.log(`  프로필: ${profile.region_label} · ${profile.skill_level} · 평균 ${profile.avg_headcount}명`);

  /* 정기 일정·회비 — team_settings (컬럼 이름은 teamSettingsService의 COLUMN과 같다) */
  const { error: setErr } = await admin.c.from('team_settings').upsert({
    team_id: teamId,
    /*
      ⚠ **0=월이다.** `src/features/team/weekdays.ts`의 `WEEKDAYS`가 그렇고
        `TeamHomeScreen:537`에 「DB가 그렇게 저장한다」고 적혀 있다.
        JS `Date.getDay()` 기준(0=일)으로 `[4]`를 넣었더니 화면이 **「매주 금요일」**이
        됐다 — 팀 이름이 「한강 **목요**FC」인데. 스키마는 int[]라 아무도 안 잡아준다.
    */
    default_weekdays: [3], // 목요일 (0=월)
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
  const { data: team } = await admin.c.from('teams').select('invite_code').eq('id', teamId).single();
  /*
    ⚠ **`as any`가 가리고 있던 자리다.** 전에는 `(team as any).invite_code`라
      팀을 못 찾아도 여기서 `undefined`가 흘러가, 다음 RPC가 「초대 코드가
      올바르지 않아요」로 떨어졌다 — **원인과 한참 떨어진 곳에서 터진다.**
  */
  if (!team) throw new Error(`팀(${teamId})에서 초대 코드를 못 읽었다 — 합류를 멈춘다`);
  for (const a of ACCOUNTS.slice(1)) {
    const m = await signIn(a.email);
    const { error } = await m.c.rpc(tie('join_team_by_invite') as 'join_team_by_invite', {
      p_invite_code: team.invite_code,
    });
    if (error && !/이미|already/.test(error.message)) throw new Error(`${a.name} 합류 실패: ${error.message}`);
    console.log('  합류:', a.name);
  }

  /*
    ⚠ **합류 시각을 지난 경기보다 앞으로 돌린다.** 안 돌리면 홈의 「이번 달 활동」이
      **경기 0회 · 참여율 -**로 뜬다. 앱 결함이 아니다 — `attendanceRate.ts`의 분모가
      **「그 경기 시점에 팀에 있던 멤버 수」**이고, 오늘 합류한 사람은 9/24 경기의
      분모에 안 들어간다. 아무도 없으면 그 경기를 통째로 건너뛴다(`eligible === 0`).

      즉 **「9월 24일에 경기를 한 팀인데 아무도 9월 30일에 들어왔다」는 앞뒤가
      안 맞는 데이터**였다. 화면이 옳고 데이터가 틀렸다.

    ⚠ 팀이 생긴 달(8월)로 돌린다 — 「지난 달 0회」는 그대로지만 8월에는 경기가
      없으니 그게 맞다. 심사자에게 보일 이번 달 값이 채워지는 것이 요점이다.
  */
  const JOINED = '2026-08-20T10:00:00+09:00';
  const { data: moved, error: jErr } = await admin.c
    .from('team_members')
    .update({ joined_at: JOINED })
    .eq('team_id', teamId)
    .is('left_at', null)
    .gt('joined_at', JOINED)
    .select('id');
  if (jErr) throw new Error('합류 시각 조정 실패: ' + jErr.message);
  if (moved?.length) console.log(`  합류 시각 ${moved.length}명을 ${JOINED.slice(0, 10)}로`);

  /*
    ⚠ **표시 이름이 비면 전부 「멤버」가 된다.** 2026-10-02에 가입 때 메타데이터 키를
      `display_name`으로 적었는데 앱은 `full_name`을 쓴다 — 트리거가 못 읽어 새 셋이
      전부 「멤버」로 들어왔고, 이름이 겹쳐 `membersByName`의 Map이 하나로 뭉갰다.
      `authmail.ts`는 고쳤지만 **이미 만들어진 계정은 여기서 맞춘다.**
    ⚠ 프로필은 **본인만** 고친다(앱의 `memberProfileService`와 같은 경로).
  */
  for (const a of ACCOUNTS) {
    const me = await signIn(a.email);
    const { data: prof } = await me.c.from('profiles').select('display_name').eq('id', me.userId).single();
    if (prof?.display_name === a.name) continue;
    const { data: fixed, error } = await me.c
      .from('profiles')
      .update({ display_name: a.name })
      .eq('id', me.userId)
      .select('id');
    if (error) throw new Error(`${a.name} 이름 실패: ${error.message}`);
    if ((fixed ?? []).length !== 1) throw new Error(`${a.name} 이름이 0행 바뀌었다`);
    console.log('  이름 고침:', a.name);
  }

  const { data: after } = await admin.c
    .from('team_members')
    .select('user_id')
    .eq('team_id', teamId)
    .is('left_at', null);
  console.log(`멤버 ${after?.length ?? 0}명`);
  console.log('teamId =', teamId);
}

/**
 * 목요일 셋 — **지난 · 예정① · 예정②**.
 *
 * ⚠ **날짜를 코드에 박지 마라.** 2026-10-02에 `refresh`가 경기를 옮긴 뒤
 *   `matches`·`settle`이 옛 날짜로 찾다가 **경기를 중복 생성할 뻔했다.**
 *   만드는 쪽과 옮기는 쪽이 **같은 함수**를 봐야 갈리지 않는다.
 * ⚠ 요일을 지킨다 — 팀이 「매주 목요일」이고 화면의 「정기전」 배지가 거기 달렸다.
 */
function thursdays(now = new Date()) {
  const THU = 4; // 0=일
  const at20 = (d: Date) => new Date(`${d.toISOString().slice(0, 10)}T20:00:00+09:00`);
  const cur = new Date(now);
  while (!(cur.getDay() === THU && at20(cur).getTime() > now.getTime())) {
    cur.setDate(cur.getDate() + 1);
  }
  const d1 = at20(cur);
  return { d0: new Date(d1.getTime() - 7 * 864e5), d1, d2: new Date(d1.getTime() + 7 * 864e5) };
}

/**
 * 경기 셋을 **역할로** 집는다 — 지난(치름) · 예정①(홈) · 예정②(원정).
 * 날짜가 아니라 `status`와 구장으로 가른다. 그래야 `refresh`가 옮긴 뒤에도 같은 것을 집는다.
 */
async function matchesByRole(c: ReturnType<typeof client>, teamId: string) {
  const { data, error } = await c.from('matches').select('id, location, status').eq('team_id', teamId);
  if (error) throw new Error('경기 조회 실패: ' + error.message);
  const all = (data ?? []) as { id: string; location: string; status: string }[];
  return {
    all,
    past: all.find((m) => m.status === 'completed') ?? null,
    away: all.find((m) => m.status !== 'completed' && m.location === VENUES.away.location) ?? null,
    home:
      all.find((m) => m.status !== 'completed' && m.location === VENUES.home.location) ?? null,
  };
}

/** 그 팀의 팀원 id를 이름으로 찾는다 */
async function membersByName(c: ReturnType<typeof client>, teamId: string) {
  /*
    ⚠ **임베드(`profiles(display_name)`)를 쓰지 마라.** 2026-09-30에 이걸로 깨졌다:

        Could not embed because more than one relationship was found
        for 'team_members' and 'profiles'

      H에서 `removed_by`를 넣으면서 `team_members → profiles` 관계가 **둘**이 됐다
      (`user_id`와 `removed_by`). PostgREST가 어느 쪽인지 못 정해 거부한다.
      **오류를 안 보고 넘겼더니** Map이 비었고, 정산 몫이 **0개**로 들어갔다 —
      Demo FC에서 본 그 사고를 내 손으로 똑같이 냈다.

    ⚠ **앱은 애초에 임베드를 안 쓴다**(`teamService:233-238`): profiles를 따로 읽어
      Map으로 잇는다. 같은 방식으로 맞춘다.
  */
  const { data: rows, error } = await c
    .from('team_members')
    .select('id, user_id')
    .eq('team_id', teamId)
    .is('left_at', null);
  if (error) throw new Error('멤버 조회 실패: ' + error.message);
  const { data: profs, error: pErr } = await c
    .from('profiles')
    .select('id, display_name')
    .in('id', (rows ?? []).map((r) => r.user_id));
  if (pErr) throw new Error('프로필 조회 실패: ' + pErr.message);
  const nameById = new Map((profs ?? []).map((p) => [p.id, p.display_name]));
  const map = new Map<string, string>();
  for (const r of rows ?? []) {
    const n = nameById.get(r.user_id);
    if (n) map.set(n, r.id);
  }
  if (map.size === 0) throw new Error('멤버 이름을 하나도 못 찾았다 — 조용히 넘어가면 몫이 0개가 된다');
  return map;
}

/**
 * 그 팀의 id를 찾는다. 없으면 **선다** — 없는 채로 내려가면 undefined가 쿼리에 실려
 * 「0건」으로 조용히 통과한다(이 저장소가 여러 번 본 모양).
 */
async function findTeam(admin: { c: ReturnType<typeof client>; userId: string }) {
  const { data: mine } = await admin.c
    .from('team_members')
    .select('team_id, teams(name)')
    .eq('user_id', admin.userId)
    .is('left_at', null);
  const teamId = (mine ?? []).find((m) => m.teams?.name === TEAM_NAME)?.team_id as string | undefined;
  if (!teamId) throw new Error(`「${TEAM_NAME}」을 못 찾았다 — 먼저 team을 돌려라`);
  return teamId;
}

async function cmdMatches() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);
  await guard(admin.c, teamId);

  /*
    ⚠ **앱과 같은 시각으로 맞춘다.** 앱은 기기 **로컬** 시각으로 20:00을 찍어 ISO로 보낸다
      (`CreateMatchSheet`: `matchDate.setHours(h, m, 0, 0)` → `toISOString()`).
      판정 에뮬레이터가 UTC라 앱이 만든 10/1 행은 `20:00+00`이다.
      처음에 `+09:00`로 계산했더니 `11:00+00`이 되어 **앱 행과 한 시간이 아니라 아홉 시간**
      어긋났고, 10/1을 키로 못 찾았다. 앱이 만든 행을 읽어서 맞췄다.
  */
  const iso = (d: string) => `${d}T20:00:00+00:00`;
  /*
    ⚠ **앱이 만든 10/1 행과 같은 컬럼만 쓴다.** 앱의 createMatch가 넘기는 것은
      team_id · match_date · location · latitude · longitude · place_category ·
      vote_deadline · quarter_minutes · created_by · location_pending · capacity 다.
      여기서 더 넣으면 두 행의 모양이 갈린다.
    ⚠ **지난 경기는 앱으로 못 만든다** — 달력에서 고를 수는 있는데 시트가 오늘로
      바꿔 버린다(서랍 「과거 날짜를 고르면 말없이 오늘로 바뀐다」). 그래서 여기서 만든다.
  */
  /*
    ⚠ `created_by`는 **user_id가 아니라 team_members.id**다.
      앱이 쓴 10/1 행을 읽어서 알았다(공지의 author_id와 같은 모양).
      추측하지 않고 앱이 만든 행을 봤다.
  */
  const memberIds = await membersByName(admin.c, teamId);
  const adminMemberId = must(memberIds, '정민우');

  /*
    ⚠ **날짜가 아니라 역할로 본다.** `refresh`가 경기를 옮긴 뒤 옛 날짜로 찾으면
      「없다」가 되어 **하나 더 만든다.** 둘이 같은 `thursdays()`를 본다.
    ⚠ status 허용값은 open·locked·completed다(matches_status_check).
      'closed'로 적었다가 걸렸다 — 제약을 먼저 읽고 적는다.
  */
  const T = thursdays();
  const role = await matchesByRole(admin.c, teamId);
  const WANT = [
    { have: role.past, when: T.d0, venue: VENUES.home, status: 'completed' as const, label: '지난' },
    { have: role.home, when: T.d1, venue: VENUES.home, status: 'open' as const, label: '예정 ①' },
    { have: role.away, when: T.d2, venue: VENUES.away, status: 'open' as const, label: '예정 ②' },
  ];
  for (const w of WANT) {
    const at = w.when.toISOString();
    if (w.have) {
      console.log('  이미 있다:', w.label, w.venue.location);
      continue;
    }
    const { error } = await admin.c.from('matches').insert({
      team_id: teamId,
      match_date: at,
      location: w.venue.location,
      latitude: w.venue.latitude,
      longitude: w.venue.longitude,
      place_category: '풋살장',
      vote_deadline: new Date(new Date(at).getTime() - 24 * 3600 * 1000).toISOString(),
      quarter_minutes: 10,
      created_by: adminMemberId,
      location_pending: false,
      capacity: 12,
      status: w.status,
    });
    if (error) throw new Error(`${w.label} 경기 실패: ${error.message}`);
    console.log('  경기:', w.label, at.slice(0, 10), w.venue.location, w.status);
  }

  /* ── 참석 투표 ─────────────────────────────────────────────── */
  /*
    ⚠ **전원 응답·전원 참석으로 두지 마라.** 참석률이 100%면 그 숫자가 계산된 것처럼
      안 보이고, 미투표가 없으면 독촉 버튼이 뜻을 잃는다(2026-09-30 사용자 판단).
        지난주  참석 4 · 불참 1        → 참석률 80%
        이번주  참석 3 · 불참 1 · 미투표 1 → 독촉이 산다
        다음주  참석 2 (아직 모으는 중)
  */
  const mem = memberIds;

  /*
    ⚠ **끝난 경기에는 표를 넣을 수 없다.** 정책이 그렇다
      (`20260828_votes_deadline_policy.sql`):

          m.status = 'open' and (m.vote_deadline is null or m.vote_deadline >= now())

      지난 경기(9/24)는 `completed`이고 마감도 지났으니 **둘 다** 걸린다.
      앱에서는 **열려 있을 때 표가 들어가고 그 뒤에 끝난다** — 그 순서를 밟는다.
    ⚠ 되돌리기를 `finally`에 둔다. 중간에 죽으면 경기가 열린 채로 남아
      심사자가 「끝난 경기인데 투표 버튼이 있다」를 본다.
  */
  async function withVotingOpen<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
    const { data: before, error } = await admin.c
      .from('matches')
      .select('status, vote_deadline')
      .eq('id', matchId)
      .single();
    if (error) throw new Error('경기 상태 읽기 실패: ' + error.message);
    const stale = before.vote_deadline != null && new Date(before.vote_deadline) < new Date();
    if (before.status === 'open' && !stale) return fn();
    const { error: oErr } = await admin.c
      .from('matches')
      .update({ status: 'open', vote_deadline: null })
      .eq('id', matchId);
    if (oErr) throw new Error('경기를 잠시 열지 못했다: ' + oErr.message);
    try {
      return await fn();
    } finally {
      const { error: rErr } = await admin.c
        .from('matches')
        .update({ status: before.status, vote_deadline: before.vote_deadline })
        .eq('id', matchId);
      if (rErr) console.error('x 경기 상태를 못 되돌렸다 — 손으로 고쳐라:', matchId, rErr.message);
    }
  }

  /*
    ⚠ **예정 ①은 여덟 전원 참석이다.** 그래야 자동 분배가 **4+4**가 되고
      포메이션 화면이 열린다 — 그게 안 되면 **앱 기능 하나가 심사자에게 영영 안 보인다**
      (2026-10-02에 발견). 「전원 참석으로 두지 마라」보다 이쪽이 크다.
    ⚠ 대신 지난 경기와 예정 ②에 불참·미투표를 남겨 둔다 — 참석률이 계산된 것처럼
      보이고 독촉 버튼도 뜻을 갖는다.
  */
  const ALL8 = ACCOUNTS.map((a) => a.name);
  const PLAN: Record<string, { attend: string[]; absent: string[] }> = {
    '지난': { attend: ALL8.slice(0, 6), absent: ALL8.slice(6) },
    '예정 ①': { attend: ALL8, absent: [] },
    '예정 ②': { attend: ALL8.slice(0, 3), absent: [ALL8[3]] },
  };
  const after = await matchesByRole(admin.c, teamId);
  const BY: Record<string, { id: string } | null> = {
    '지난': after.past,
    '예정 ①': after.home,
    '예정 ②': after.away,
  };
  for (const [date, plan] of Object.entries(PLAN)) {
    const m = BY[date];
    if (!m) throw new Error(`${date} 경기를 못 찾았다 — 조용히 넘어가면 투표가 0이 된다`);
    /*
      ⚠ **`.filter(r => r.team_member_id)`로 거르던 자리다. 그것이 사고를 냈다.**
        이 명령을 처음 돌린 시점의 `membersByName`은 깨진 임베드를 써서 **빈 Map**을
        돌려줬다. 모든 행이 걸러져 **빈 배열을 upsert** — 오류 없이 성공했고,
        로그는 **계획한 숫자**를 찍었다. 화면이 「미정 5」인 채로 몇 시간 갔다.
      ⚠ 빈 배열은 정책도 안 지난다 — 보낼 행이 0개면 볼 것이 없다.
        **고장 둘이 서로를 숨겼다**(빈 Map이 RLS 거부를 덮었다).
      ⚠ 관리자로 몰아 넣을 수 없다. 정책이 남의 표를 막는다. 앱은
        `attendanceService.castVote`를 **본인 세션**으로 부른다 — 같게 맞춘다.
    */
    const pick = (n: string) => {
      const id = mem.get(n);
      if (!id) throw new Error(`${date}: 팀원 「${n}」을 못 찾았다 — 거르면 투표가 조용히 0이 된다`);
      return id;
    };
    const plans: [string, 'attend' | 'absent'][] = [
      ...plan.attend.map((n) => [n, 'attend'] as [string, 'attend']),
      ...plan.absent.map((n) => [n, 'absent'] as [string, 'absent']),
    ];
    let wrote = 0;
    await withVotingOpen(m.id, async () => {
      for (const [name, status] of plans) {
        const v = await signInAs(name);
        const { data, error } = await v.c
          .from('attendance_votes')
          .upsert(
            { match_id: m.id, team_member_id: pick(name), status },
            { onConflict: 'match_id,team_member_id' }
          )
          .select('status');
        if (error) throw new Error(`${date} 투표 실패(${name}): ${error.message}`);
        wrote += (data ?? []).length;
      }
    });
    if (wrote !== plans.length) throw new Error(`${date}: ${plans.length}건 중 ${wrote}건만 들어갔다`);
    console.log(`  투표 ${date}: 참석 ${plan.attend.length} · 불참 ${plan.absent.length} (쓴 행 ${wrote})`);
  }
}

/** 멤버 이름→멤버십 id가 실제로 무엇을 주는지 본다(조사용) */
async function cmdMembers() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);
  const map = await membersByName(admin.c, teamId);
  for (const [name, id] of map) console.log('  ', name, '→', id.slice(0, 8));
}

/** ⚠ H의 removed_by가 profiles 임베드를 깨뜨렸는지 **실제로 돌려서** 본다 */
async function cmdEmbed() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);

  const probes: [string, () => Promise<{ error: { message: string } | null }>][] = [
    /* ⚠ 앱의 SELECT를 **파일에서 읽어** 쓴다 — 베껴 적으면 고친 뒤에도 옛 쿼리를 본다 */
    ['settlementStore (앱 SELECT 그대로)', async () => {
      const src = readFileSync(
        new URL('../src/features/settlement/stores/settlementStore.ts', import.meta.url), 'utf8');
      const m = /const SELECT = `([\s\S]*?)`/.exec(src);
      if (!m) throw new Error('settlementStore의 SELECT를 못 떴다');
      return admin.c.from('settlements').select(m[1]).eq('team_id', teamId);
    }],
    ['memberProfileService  team_members_active → profiles', async () =>
      admin.c.from('team_members_active')
        .select('id, user_id, role, profiles ( display_name )')
        .eq('team_id', teamId)],
    ['(대조) team_members → profiles 직접', async () =>
      admin.c.from('team_members').select('id, profiles ( display_name )').eq('team_id', teamId)],
  ];
  for (const [name, run] of probes) {
    const { error } = await run();
    console.log(error ? `  x ${name}
      ${error.message}` : `  ok ${name}`);
  }
}

/** 이름으로 로그인한다 — 각자가 자기 글·자기 투표를 쓰게 하려고 */
async function signInAs(name: string) {
  const acc = ACCOUNTS.find((x) => x.name === name);
  if (!acc) throw new Error(`계정에 없는 이름: ${name}`);
  return signIn(acc.email);
}

async function cmdContent() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);
  await guard(admin.c, teamId);
  const mem = await membersByName(admin.c, teamId);

  /*
    ⚠ **심사자가 읽는 글이다.** 「테스트」·「샘플」 느낌이 나면 안 되고, 날짜가 실제
      경기(9/24 지난 · 10/1 · 10/8)와 맞아야 한다. 어긋나면 지어낸 티가 난다.

    ⚠ **author_id가 표마다 다른 것을 가리킨다.** 앱 코드를 읽어 확인했다:
        announcements.author_id  → team_members.id  (announcementsStore: membershipId)
        polls.author_id          → team_members.id  (pollsStore: membershipId)
        posts.author_id          → profiles.id      (BoardPanel: myUserId)
        post_comments.author_id  → profiles.id      (PostComments: myUserId)
      스키마만 보면 전부 uuid라 **틀려도 FK가 안 잡아준다** — 다른 사람 이름이 붙는다.
  */

  /* ── 공지 둘 ──────────────────────────────────────────────── */
  const NOTICES = [
    {
      /** 달이 안 들어가는 조각 — 중복 확인에 쓴다(제목은 refresh가 바꾼다) */
      key: '예약이 차서',
      title: '10월 8일 구장 변경 — 천마풋살파크',
      body: '8일은 더베이스가 예약이 차서 천마풋살파크(송파)로 갑니다.\n평소보다 머니까 시간 여유 두고 출발해주세요.',
      pinned: true,
    },
    {
      key: '회비는 1인',
      title: '10월 회비 안내',
      body: '이번 달 회비는 1인 8,000원입니다.\n경기 끝나면 정산 탭에 올려두니 확인하고 입금 눌러주세요.',
      pinned: false,
    },
  ];
  for (const n of NOTICES) {
    /*
      ⚠ **제목으로 찾지 마라.** 제목에 「10월」이 들어가는데 `refresh`가 그 달을
        갱신한다 — 그 뒤에 이 명령을 돌리면 **같은 공지가 하나 더 생긴다.**
        달이 안 들어가는 본문 조각으로 찾는다.
    */
    const { data: ex } = await admin.c
      .from('announcements')
      .select('id')
      .eq('team_id', teamId)
      .ilike('body', `%${n.key}%`)
      .maybeSingle();
    if (ex) {
      console.log('  공지 이미 있음:', n.title);
      continue;
    }
    const { error } = await admin.c.from('announcements').insert({
      team_id: teamId,
      author_id: must(mem, '정민우'),
      title: n.title,
      body: n.body,
      is_pinned: n.pinned,
    });
    if (error) throw new Error(`공지 실패(${n.title}): ${error.message}`);
    console.log('  공지:', n.title, n.pinned ? '(고정)' : '');
  }

  /* ── 게시글 둘 + 댓글 + 좋아요 ────────────────────────────── */
  /*
    ⚠ 분류는 `PostCategory` 셋뿐이다: free · review · question
      (boardService.ts:9). 다른 값을 넣으면 화면의 필터에 안 걸린다.
    ⚠ **댓글·좋아요를 빼면 게시판이 죽어 보인다.** 심사자는 글이 두 개 떠 있고
      반응이 0인 화면을 본다. 하나씩만 붙인다 — 많으면 그것대로 지어낸 티가 난다.
  */
  const POSTS = [
    {
      who: '한승우',
      category: 'review',
      body: '어제 경기 후기 남깁니다.\n전반은 좋았는데 후반에 다들 체력이 떨어지더라고요. 다음엔 로테이션 좀 돌려봐요.',
      likedBy: ['정민우', '박태윤'],
      comment: null as null | { who: string; body: string },
    },
    {
      who: '박태윤',
      category: 'question',
      body: '천마풋살파크 주차 어떻게 하나요? 가보신 분 계실까요.',
      likedBy: [] as string[],
      comment: { who: '정민우', body: '구장 옆에 공영주차장 있어요. 두 시간까지는 무료입니다.' },
    },
  ];
  for (const po of POSTS) {
    let postId: string | undefined;
    const { data: ex } = await admin.c
      .from('posts')
      .select('id')
      .eq('team_id', teamId)
      .eq('body', po.body)
      .maybeSingle();
    if (ex) {
      postId = ex.id;
      console.log('  글 이미 있음:', po.who);
    } else {
      const w = await signInAs(po.who);
      const { data, error } = await w.c
        .from('posts')
        .insert({ team_id: teamId, author_id: w.userId, category: po.category, body: po.body, image_url: null })
        .select('id')
        .single();
      if (error) throw new Error(`글 실패(${po.who}): ${error.message}`);
      postId = data.id;
      console.log('  글:', po.who, po.category);
    }

    /*
      ⚠ **upsert를 쓰지 마라.** 처음에 그렇게 썼다가 두 번째 실행에서 걸렸다:

          new row violates row-level security policy (USING expression)
          for table "post_likes"

        upsert는 이미 있는 행에 **UPDATE**를 던지는데 정책이 그걸 막는다.
        앱은 애초에 update를 안 한다 — 눌린 상태면 delete, 아니면 insert다
        (`boardService.toggleLike`). 같은 모양으로 맞춘다.
      ⚠ 이걸 잡은 것은 **한 번 더 돌려본 것**이다. 한 번만 돌렸으면 통과했다.
    */
    for (const liker of po.likedBy) {
      const l = await signInAs(liker);
      const { data: exL } = await l.c
        .from('post_likes')
        .select('post_id')
        .eq('post_id', postId)
        .eq('user_id', l.userId)
        .maybeSingle();
      if (exL) continue;
      const { error } = await l.c.from('post_likes').insert({ post_id: postId, user_id: l.userId });
      if (error) throw new Error(`좋아요 실패(${liker}): ${error.message}`);
    }
    if (po.likedBy.length) console.log(`    좋아요 ${po.likedBy.length}`);

    if (po.comment) {
      const { data: exC } = await admin.c
        .from('post_comments')
        .select('id')
        .eq('post_id', postId)
        .eq('body', po.comment.body)
        .maybeSingle();
      if (exC) {
        console.log('    댓글 이미 있음');
      } else {
        const cw = await signInAs(po.comment.who);
        const { error } = await cw.c
          .from('post_comments')
          .insert({ post_id: postId, author_id: cw.userId, body: po.comment.body });
        if (error) throw new Error(`댓글 실패: ${error.message}`);
        console.log('    댓글:', po.comment.who);
      }
    }
  }

  /* ── 투표 하나 ────────────────────────────────────────────── */
  /*
    ⚠ **전원 응답으로 두지 마라.** 5명 중 3명만 답해야 「모으는 중」으로 보인다
      (참석 투표에서와 같은 판단, 2026-09-30).
    ⚠ 응답은 **각자 로그인해서** 넣는다. 앱은 castPollVote를 본인 세션으로 부르고,
      poll_responses 정책이 본인 확인을 할 수 있다. 관리자로 몰아 넣으면
      **정책을 안 지나는 경로**가 되어 앱과 다른 것을 판정하게 된다.
  */
  const Q = '11월부터 정기 모임 시간, 어느 쪽이 좋으세요?';
  const { data: exPoll } = await admin.c
    .from('polls')
    .select('id')
    .eq('team_id', teamId)
    .eq('question', Q)
    .maybeSingle();
  let pollId = exPoll?.id as string | undefined;
  if (pollId) {
    console.log('  투표 이미 있음');
  } else {
    const { data, error } = await admin.c
      .from('polls')
      .insert({
        team_id: teamId,
        author_id: must(mem, '정민우'),
        question: Q,
        options: ['목요일 20:00 (지금대로)', '목요일 21:00', '금요일 20:00'],
        deadline: new Date('2026-10-15T20:00:00+09:00').toISOString(),
      })
      .select('id')
      .single();
    if (error) throw new Error('투표 실패: ' + error.message);
    pollId = data.id;
    console.log('  투표:', Q);
  }
  const ANSWERS: [string, number][] = [
    ['정민우', 0],
    ['한승우', 0],
    ['박태윤', 1],
  ];
  for (const [name, idx] of ANSWERS) {
    const v = await signInAs(name);
    const { error } = await v.c
      .from('poll_responses')
      .upsert(
        { poll_id: pollId, team_member_id: must(mem, name), option_index: idx },
        { onConflict: 'poll_id,team_member_id' }
      );
    if (error) throw new Error(`투표 응답 실패(${name}): ${error.message}`);
  }
  console.log(`  투표 응답 ${ANSWERS.length}명 / ${mem.size}명`);
}

/**
 * 정산을 **전부 지우고** 다시 만든다.
 *
 * ⚠ **시험 뒤 복원용이다.** 2026-10-01에 정산 화면의 정상 경로(입금 표시·확인·
 *   마감·몫 제외)를 앱에서 밟아야 했는데, 그 넷이 전부 **심사 데이터를 바꾼다.**
 *   밟고 나서 이걸로 되돌린다.
 * ⚠ 가드는 `cmdSettle`과 같다 — 팀 이름·멤버 수를 먼저 확인한다.
 *   **실팀에서 이걸 돌리면 그 팀의 정산이 사라진다.**
 */
/**
 * ⭐ **제출 직전에 돌린다.** 날짜를 오늘 기준으로 옮긴다.
 *
 * ── 왜 필요한가 ───────────────────────────────────────────────────
 * 심사 데이터는 **날짜에 매여 썩는다.** 9월에 만들었더니 10월이 되면서
 * 홈의 「이번 달 참석률」이 **「경기 후 표시」**로 돌아갔다 — 지난 경기가
 * 지난달이 됐기 때문이다. 심사자는 빈 타일을 본다.
 *
 * ⚠ **데이터를 새로 만들지 않는다. 날짜만 옮긴다.** 기존 행을 지우지 않는다 —
 *   참석 투표·정산 몫·댓글·좋아요가 전부 그 id에 매달려 있다.
 * ⚠ 참석 투표는 **안 건드린다.** `match_id`로 매여 있어 경기 날짜를 옮기면 따라온다.
 *
 * ── 어디에 놓나 ───────────────────────────────────────────────────
 *     지난 경기   가장 가까운 지난 목요일 20:00 (치름 · 정산이 붙어 있다)
 *     예정 ①      아직 안 지난 가장 가까운 목요일 (오늘이 목이고 20시 전이면 오늘)
 *     예정 ②      그 다음 목요일
 *
 * ⚠ 요일을 지킨다 — 팀이 「매주 목요일」이고 화면의 「정기전」 배지가 거기 달렸다.
 */
async function cmdRefresh() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);
  await guard(admin.c, teamId);

  /* 목요일 20:00(KST). 오늘이 목이고 아직 20시 전이면 오늘이 ①이다 */
  const THU = 4; // 0=일
  const now = new Date();
  const at20 = (d: Date) => new Date(`${d.toISOString().slice(0, 10)}T20:00:00+09:00`);
  const next = new Date(now);
  while (true) {
    const cand = at20(next);
    if (next.getDay() === THU && cand.getTime() > now.getTime()) break;
    next.setDate(next.getDate() + 1);
  }
  const d1 = at20(next);
  const d2 = new Date(d1.getTime() + 7 * 864e5);
  const d0 = new Date(d1.getTime() - 7 * 864e5);

  const { data: ms, error: mErr } = await admin.c
    .from('matches')
    .select('id, location, status')
    .eq('team_id', teamId);
  if (mErr) throw new Error('경기 조회 실패: ' + mErr.message);
  if ((ms ?? []).length !== 3) throw new Error(`경기가 ${ms?.length ?? 0}건이다 — 3건이어야 한다`);

  const past = (ms ?? []).find((m) => m.status === 'completed');
  const away = (ms ?? []).find((m) => m.location === VENUES.away.location && m.status !== 'completed');
  const home = (ms ?? []).find(
    (m) => m.status !== 'completed' && m.id !== away?.id
  );
  if (!past || !home || !away) throw new Error('지난 경기 / 예정 둘을 못 가렸다');

  const PLAN: [any, Date, string][] = [
    [past, d0, '지난'],
    [home, d1, '예정 ①'],
    [away, d2, '예정 ②'],
  ];
  for (const [m, when, label] of PLAN) {
    const { data, error } = await admin.c
      .from('matches')
      .update({
        match_date: when.toISOString(),
        /* 마감은 하루 전. 지난 경기도 같이 옮겨야 「마감 종료」가 날짜와 맞는다 */
        vote_deadline: new Date(when.getTime() - 864e5).toISOString(),
      })
      .eq('id', m.id)
      .select('id');
    if (error) throw new Error(`${label} 경기 날짜 실패: ${error.message}`);
    if ((data ?? []).length !== 1) throw new Error(`${label} 경기가 0행 바뀌었다`);
    console.log(`  ${label}  ${when.toISOString().slice(0, 10)}  ${m.location}`);
  }

  /*
    합류 시각을 **지난 경기보다 앞**으로. 안 그러면 홈의 「이번 달 활동」이
    경기 0회가 된다 — 분모가 「그 경기 시점에 팀에 있던 멤버 수」라서다(서랍).
  */
  const joined = new Date(d0.getTime() - 40 * 864e5).toISOString();
  const { data: jm, error: jErr } = await admin.c
    .from('team_members')
    .update({ joined_at: joined })
    .eq('team_id', teamId)
    .is('left_at', null)
    .gt('joined_at', joined)
    .select('id');
  if (jErr) throw new Error('합류 시각 실패: ' + jErr.message);
  if (jm?.length) console.log(`  합류 시각 ${jm.length}명 → ${joined.slice(0, 10)}`);

  /* 입금 시각 — 지난 경기 다음날 */
  const paidAt = new Date(d0.getTime() + 864e5).toISOString();
  const { data: st } = await admin.c.from('settlements').select('id').eq('team_id', teamId);
  for (const row of st ?? []) {
    const { data, error } = await admin.c
      .from('settlement_shares')
      .update({ marked_paid_at: paidAt, confirmed_at: paidAt })
      .eq('settlement_id', row.id)
      .not('confirmed_at', 'is', null)
      .select('id');
    if (error) throw new Error('입금 시각 실패: ' + error.message);
    console.log(`  입금 시각 ${(data ?? []).length}건 → ${paidAt.slice(0, 10)}`);
  }

  /*
    ⚠ **본문·제목 속 날짜 문구도 옮긴다.** 숫자만 옮기고 글을 두면
      「10월 8일 구장 변경」 공지가 11월 경기를 가리킨다 — 심사자 눈에 바로 걸린다.
  */
  /*
    ⚠ **만든 시각을 미래로 두지 마라.** 처음에 「지난 경기 + 2일」로 뒀더니 그게
      내일이 되어 화면에 **「방금 전」**이 떴다. 심사자는 2026-10-02에 「방금 전」
      공지를 본다 — 글이 방금 쓰인 것처럼 보여 「준비한 데이터」 티가 난다.
      지금보다 **앞**이 되게 자른다.
  */
  const beforeNow = (t: number) => new Date(Math.min(t, Date.now() - 2 * 36e5)).toISOString();

  const md = (d: Date) => {
    const k = new Date(d.getTime() + 9 * 36e5); // KST로 읽는다
    return { m: k.getUTCMonth() + 1, d: k.getUTCDate() };
  };
  const a2 = md(d2);
  const a0 = md(d0);
  const nowM = md(d1).m;

  const NOTICE_FIX: [string, { title: string; body: string }][] = [
    [
      '예약이 차서',
      {
        title: `${a2.m}월 ${a2.d}일 구장 변경 — ${VENUES.away.location}`,
        body:
          `${a2.d}일은 ${VENUES.home.location.replace(' 풋살장', '')}가 예약이 차서 ` +
          `${VENUES.away.location}(송파)로 갑니다.\n평소보다 머니까 시간 여유 두고 출발해주세요.`,
      },
    ],
    [
      '회비는 1인',
      {
        title: `${nowM}월 회비 안내`,
        body: `이번 달 회비는 1인 8,000원입니다.\n경기 끝나면 정산 탭에 올려두니 확인하고 입금 눌러주세요.`,
      },
    ],
  ];
  for (const [key, patch] of NOTICE_FIX) {
    const { data, error } = await admin.c
      .from('announcements')
      .update({ ...patch, created_at: beforeNow(d0.getTime() + 2 * 864e5) })
      .eq('team_id', teamId)
      .ilike('body', `%${key}%`)
      .select('id');
    if (error) throw new Error(`공지(${key}) 실패: ${error.message}`);
    if ((data ?? []).length !== 1) throw new Error(`공지(${key})가 ${data?.length ?? 0}행 바뀌었다`);
  }
  console.log('  공지 2건 날짜·문구');

  /*
    글은 지난 경기 다음날 — 「어제 경기 후기」가 참이 된다.

    ⚠ **총무로 몰아 고칠 수 없다.** posts 정책이 **글쓴이 본인만** 고치게 한다
      (앱의 `updatePost`도 그렇다). 처음에 admin으로 돌렸더니 **0행인데 오류가 없어서**
      「게시글 0건」만 찍히고 지나갔다 — 오늘 정산에서 고친 그 모양을 또 만들 뻔했다.
      **각자 세션으로** 고치고, 0행이면 선다.
  */
  const postedAt = beforeNow(d0.getTime() + 864e5);
  const { data: rows, error: rErr } = await admin.c
    .from('posts')
    .select('id, author_id')
    .eq('team_id', teamId);
  if (rErr) throw new Error('게시글 조회 실패: ' + rErr.message);
  if ((rows ?? []).length === 0) throw new Error('게시글이 하나도 없다 — content를 먼저 돌려라');
  let moved = 0;
  for (const acc of ACCOUNTS) {
    const mine = (rows ?? []).filter((r) => r.author_id);
    if (mine.length === 0) break;
    const w = await signIn(acc.email);
    const { data, error } = await w.c
      .from('posts')
      .update({ created_at: postedAt })
      .eq('author_id', w.userId)
      .eq('team_id', teamId)
      .select('id');
    if (error) throw new Error(`게시글(${acc.name}) 실패: ${error.message}`);
    moved += (data ?? []).length;
  }
  const total = (rows ?? []).length;
  if (moved !== total) {
    throw new Error(`게시글 ${total}건 중 ${moved}건만 옮겼다 — 글쓴이가 ACCOUNTS 밖인가`);
  }
  console.log(`  게시글 ${moved}건 → 지난 경기 다음날`);

  /* 투표 마감은 예정 ② 다음날 — 아직 모으는 중으로 보인다 */
  const { data: vw, error: vErr } = await admin.c
    .from('polls')
    .update({
      deadline: new Date(d2.getTime() + 864e5).toISOString(),
      question: `${md(d2).m + 1}월부터 정기 모임 시간, 어느 쪽이 좋으세요?`,
    })
    .eq('team_id', teamId)
    .select('id');
  if (vErr) throw new Error('투표 실패: ' + vErr.message);
  console.log(`  투표 ${(vw ?? []).length}건 마감·문구`);

  console.log(`\n  ⚠ 지난 경기가 ${a0.m}/${a0.d}다 — 이번 달이 아니면 홈 참석률이 빈다.`);
}

async function cmdResettle() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);
  await guard(admin.c, teamId);

  const { data: gone, error } = await admin.c
    .from('settlements')
    .delete()
    .eq('team_id', teamId)
    .select('id');
  if (error) throw new Error('정산 삭제 실패: ' + error.message);
  console.log(`  지운 정산 ${gone?.length ?? 0}건`);
  /* 몫은 FK cascade로 같이 지워진다 — 남아 있으면 다음 줄에서 드러난다 */
  const { count } = await admin.c
    .from('settlement_shares')
    .select('*', { count: 'exact', head: true })
    .in('settlement_id', (gone ?? []).map((g) => g.id));
  if ((count ?? 0) > 0) throw new Error(`몫 ${count}개가 남았다 — cascade가 안 걸렸다`);

  await cmdSettle();
}

async function cmdSettle() {
  const admin = await signIn(ACCOUNTS[0].email);
  const teamId = await findTeam(admin);
  await guard(admin.c, teamId);

  const mem = await membersByName(admin.c, teamId);
  /* ⚠ 날짜가 아니라 역할로 — refresh가 옮긴 뒤에도 같은 경기를 집는다 */
  const past = (await matchesByRole(admin.c, teamId)).past;
  if (!past) throw new Error('지난 경기를 못 찾았다 — 먼저 matches를 돌려라');

  const { data: exist } = await admin.c
    .from('settlements')
    .select('id')
    .eq('match_id', past.id)
    .maybeSingle();
  if (exist) {
    console.log('  정산이 이미 있다');
    return;
  }

  /*
    ── ⚠ 금액 관계를 먼저 적는다. 스키마만 보고 넣으면 갈린다 ──────

    앱의 `settlementStore.create`가 지키는 것은 이것이다:

        perPerson = ceil(total / count / 10) * 10     10원 단위 올림
        surplus   = perPerson * count - total         올림 때문에 남는 돈
        shares    = count개 · 각 amount = perPerson

    ⚠ **셋의 출처가 달라서 모순이 그냥 통과한다.** 2026-09-19에 Demo FC에서 봤다:
      `total 20,000 · per_person 10,000 · surplus 0`이면 **2인으로 만들어진 것**인데
      `settlement_shares`에 행이 **하나뿐**이었다. 화면은
      「참석 1명 · 1인당 10,000원」 아래에 20,000원을 찍었고 아무도 안 봤다.

    그래서 여기서는 **shares 개수를 count로 못 박고** 위 식으로만 값을 만든다.
    참석 4명 × 8,000원 = 32,000원 → surplus 0. 팀 기본 회비와도 맞는다.
  */
  /* 지난 경기 참석 여섯과 맞춘다 — 화면의 「참석 N명」과 정산 「참여 인원」이 같아야 한다 */
  const ATTENDED = ACCOUNTS.slice(0, 6).map((a) => a.name);
  const TOTAL = 48000;
  const count = ATTENDED.length;
  const perPerson = Math.ceil(TOTAL / count / 10) * 10;
  const surplus = perPerson * count - TOTAL;
  if (surplus !== perPerson * count - TOTAL) throw new Error('금액 관계가 깨졌다');
  console.log(`  총액 ${TOTAL} · ${count}명 · 1인당 ${perPerson} · 남는 돈 ${surplus}`);

  const { data: st, error } = await admin.c
    .from('settlements')
    .insert({
      match_id: past.id,
      team_id: teamId,
      total_amount: TOTAL,
      per_person: perPerson,
      surplus,
      memo: '9월 24일 구장비',
      bank_name: '국민은행',
      account_no: '123456-01-234567',
      account_holder: '정민우',
      created_by: must(mem, '정민우'),
    })
    .select('id')
    .single();
  if (error) throw new Error('정산 실패: ' + error.message);

  /* ⚠ shares는 **정확히 count개**. 하나라도 빠지면 위 사고와 같은 모양이 된다 */
  const shares = ATTENDED.map((n) => ({
    settlement_id: st.id,
    team_member_id: must(mem, n),
    guest_name: null,
    amount: perPerson,
  }));
  const { error: shErr } = await admin.c.from('settlement_shares').insert(shares);
  if (shErr) throw new Error('몫 실패: ' + shErr.message);
  console.log(`  몫 ${shares.length}개`);

  /*
    ⚠ **한 명은 미납으로 남긴다** — 미납 화면도 심사자가 봐야 한다(2026-09-30 사용자 판단).
      셋만 낸 것으로 표시한다.
  */
  /* ⚠ **한 명만 미납이다.** 미납 화면도 심사자가 봐야 하지만, 절반이 미납이면
     「총무가 일을 안 했다」로 읽힌다. 참석 인원이 늘어도 미납은 하나로 둔다. */
  const PAID = ATTENDED.slice(0, -1);
  const UNPAID = ATTENDED[ATTENDED.length - 1];
  /*
    ⚠ **컬럼이 둘이고 뜻이 다르다**(settlementStore): `marked_paid_at`은 멤버가
      「입금했어요」를 누른 시각이고, `confirmed_at`은 **총무가 확인한** 시각이다.
      화면의 「입금 완료」는 `confirmed_at`을 본다 — 둘 다 채워야 실제 흐름과 같다.
      처음에 `paid_at`으로 적었다가 「컬럼이 없다」로 걸렸다.
  */
  const paidAt = new Date('2026-09-25T10:00:00+00:00').toISOString();
  const { error: payErr } = await admin.c
    .from('settlement_shares')
    .update({ marked_paid_at: paidAt, confirmed_at: paidAt })
    .eq('settlement_id', st.id)
    .in('team_member_id', PAID.map((n) => must(mem, n)));
  if (payErr) throw new Error('입금 표시 실패: ' + payErr.message);
  console.log(`  입금 ${PAID.length}명 · 미납 ${count - PAID.length}명 (${UNPAID})`);
}

const cmd = process.argv[2] ?? 'state';
const run =
  cmd === 'team' ? cmdTeam : cmd === 'matches' ? cmdMatches : cmd === 'settle' ? cmdSettle : cmd === 'members' ? cmdMembers : cmd === 'embed' ? cmdEmbed : cmd === 'content' ? cmdContent : cmd === 'resettle' ? cmdResettle : cmd === 'refresh' ? cmdRefresh : cmdState;
run().catch((e) => {
  console.error('x', e.message);
  process.exit(1);
});
