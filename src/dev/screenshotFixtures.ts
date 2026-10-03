// src/dev/screenshotFixtures.ts — 스토어 스크린샷용 가짜 데이터
//
// ⚠ **켜는 스위치는 환경변수 하나다. 그리고 그 변수가 켜진 빌드는 스토어에 못 간다.**
//
//     ① EXPO_PUBLIC_SCREENSHOT === '1'   — 이 파일과 App.tsx에서 각각 본다
//     ② 부르는 자리가 App.tsx 한 곳뿐이다
//     ③ 그 변수를 주는 프로필은 `screenshot` 하나뿐이고, 그 프로필은 **APK**를 뽑는다.
//        Play는 신규 앱에 **AAB만** 받는다 — 스크린샷 빌드는 올릴 수가 없다.
//
//   screenshot.check.ts가 셋을 붙든다.
//
// ── ⚠ 전에는 `__DEV__`가 첫 가드였다. 왜 뺐나 ──────────────────────
// 스토어 스크린샷은 **릴리스 빌드로 찍어야 한다.** dev client는 좌상단에 반투명
// 톱니 버블을 얹고 그게 앱 헤더와 겹친다(기기에서 확대해 확인했다) — 잘라내면
// 헤더까지 잘린다. 그런데 `__DEV__`는 릴리스에서 false라, 그 가드가 있는 한
// **찍어야 할 빌드에서 픽스처가 안 켜진다.**
//
// ⚠ 대가가 있다. `__DEV__`가 있을 때는 Metro가 이 블록을 통째로 접어 없애서
//   모듈 자체가 릴리스 번들에 안 들어갔다. 이제는 **들어간다 — 잠든 채로.**
//   그래서 안전장치를 「번들에 없다」에서 **「켜진 빌드는 올릴 수가 없다」**로 옮겼다.
//   그쪽이 사람이 실수할 자리가 없다 — 접미사나 꼬리표는 사람이 확인해야 하지만
//   AAB/APK는 Play가 막는다.
//
// ⚠ `production-apk`에는 이 변수를 주지 마라. 그건 **내가 설치해서 확인하는 빌드**다.
//   거기에 픽스처가 켜지면 실기기 확인이 가짜 데이터로 이뤄진다.
//
// ── 왜 스토어에 직접 넣는가 ────────────────────────────────────────
// 화면을 한 줄도 안 고치려고 그런다. 픽스처를 위해 컴포넌트에 분기를 넣으면
// 그 분기가 릴리스에도 남고, 스크린샷이 끝나도 아무도 안 걷어낸다.
//
// ⚠ **로더도 같이 갈아 끼운다.** 값만 넣으면 화면이 마운트될 때 loadMatches()가
//   돌아 빈 데이터로 덮어쓴다. Zustand는 함수도 상태라 같이 넣을 수 있다.
//
// ── 게시판은 왜 없는가 ─────────────────────────────────────────────
// 게시글·댓글은 스토어가 아니라 BoardPanel의 지역 상태다(useState + fetchPosts).
// 넣으려면 서비스에 분기를 만들어야 하는데, 그건 **릴리스 코드에 픽스처가 닿는**
// 자리를 새로 만드는 일이다 — 이 파일이 피하려는 바로 그것이다.
// 스크린샷 여덟 장에 게시판이 없으므로 지금은 넣지 않는다. 넣기로 하면
// 서비스에 「대체 함수 슬롯」을 하나 두고 이 파일이 등록하는 방식이 맞다.

import { useAnnouncementsStore } from '../features/announcements/stores/announcementsStore';
import { useAssignmentStore } from '../features/assignment/stores/assignmentStore';
import { useAttendanceStore } from '../features/attendance/stores/attendanceStore';
import { usePollsStore } from '../features/polls/stores/pollsStore';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useTeamStore } from '../features/team/stores/teamStore';
import type { Position } from '../features/team/positions';
import type { SkillTag } from '../types/database';
import type { MatchWithVotes } from '../features/attendance/services/attendanceService';
import type { TeamMemberWithProfile } from '../features/team/services/teamService';
import { useScoreStore } from '../features/timer/stores/scoreStore';

const TEAM_ID = 'fx-team';
const NOOP = async () => {};

/** 오늘 기준으로 며칠 뒤/전 20시 */
const at = (days: number, hhmm = '20:00') => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

/* ── 멤버 여덟 ────────────────────────────────────────────────────
   포지션을 골고루 둔다 — 팀 분배 화면이 네 자리를 다 채워야 그럴듯하다.
   실력도 상·중·하가 섞여야 「균형을 맞춘다」가 보인다. */
/*
  ⚠ **포지션은 대문자다. 타입으로 못 박은 이유가 있다.**
    앱은 `nextPosition()`으로만 쓰고 그건 `POSITIONS`(전부 대문자)를 돈다 —
    즉 **DB에 들어가는 값은 대문자뿐**이다. 그런데 여기엔 소문자로 적혀 있었다.
    `toPosition()`이 대문자만 인정하므로 전부 null이 되어
      · 포메이션이 선호 포지션을 무시하고 아무나 앉혔고
      · 명단·프로필의 칩이 전부 「포지션 선택」으로 나왔다.
    `p: Position`으로 적어 두면 소문자를 다시 쓰는 순간 tsc가 막는다.
*/
/*
  ⚠ **실력은 '상'·'중'·'하'다.** 전에는 숫자 1·2·3이었는데 `SkillTag`는 문자열이고
    (`src/types/database.ts`) 숫자는 **실제 앱에 없는 값**이다. `as never`가 가려서
    2026-10-03까지 몰랐다 — 9/15 스토어 스크린샷의 「실력 3」은 **앱이 안 보여주는 표기**였다.
    `AttendanceScreen`이 `실력 ${skillTag}`를 그대로 그리므로 실제로는 「실력 상」이 나온다.
*/
const M: { n: string; p: Position; s: SkillTag; j: number; r?: 'admin' }[] = [
  { n: '김도현', p: 'PIVO', s: '상', j: 10, r: 'admin' },
  { n: '박준서', p: 'ALA', s: '중', j: 7 },
  { n: '이지훈', p: 'FIXO', s: '상', j: 4 },
  { n: '최민재', p: 'GOLEIRO', s: '중', j: 1 },
  { n: '정우성', p: 'ALA', s: '하', j: 23 },
  { n: '한서준', p: 'PIVO', s: '중', j: 9 },
  { n: '오현우', p: 'FIXO', s: '하', j: 15 },
  { n: '윤태경', p: 'ALA', s: '상', j: 11 },
];

/*
  ⚠ **타입을 적는다.** 적지 않으면 `skillTag: 1`이 `number`로 넓어져
    `SkillTag`와 안 맞고, 그걸 `as never`로 덮고 있었다 —
    덮는 순간 **이 파일 전체가 타입 검사 밖**이 된다.
*/
const members: TeamMemberWithProfile[] = M.map((m, i) => ({
  id: `fx-m${i}`,
  userId: `fx-u${i}`,
  role: m.r ?? ('member' as const),
  skillTag: m.s,
  position: m.p,
  jerseyNumber: m.j,
  joinedAt: at(-180),
  notifyMatch: true,
  notifyAnnouncement: true,
  notifyBoard: true,
  notifySettlement: true,
  displayName: m.n,
  avatarUrl: null,
  phone: null,
  dominantFoot: i % 3 === 0 ? 'right' : i % 3 === 1 ? 'left' : 'both',
}));

/** 나 = 총무. 스크린샷은 총무 시점이 정보가 제일 많다 */
const ME = members[0];

const team = {
  id: TEAM_ID,
  name: '강남 FC',
  invite_code: 'GNFC24',
  home_place_name: '강남 풋살파크',
  home_address: '서울 강남구 논현로 152',
  home_latitude: 37.5109,
  home_longitude: 127.0223,
  slogan: '수요일 저녁, 강남에서 뜁니다',
  logo_url: null,
  region_code: '11680',
  region_label: '서울 강남구',
  avg_headcount: 12,
  skill_level: 'intermediate' as const,
  open_to_match: true,
  created_by: ME.userId,
  created_at: at(-180),
};

/* ── 경기 ─────────────────────────────────────────────────────────
   다가오는 둘 + 지난 넷. 지난 경기가 있어야 참석률이 「-」가 아니라 숫자로 나온다. */
const mkMatch = (
  id: string,
  date: string,
  where: string,
  /*
    ⚠ **실제 스키마 값을 쓴다.** 전에는 'scheduled'·'finished'였는데 그런 값은
      `MatchStatus`('open' | 'locked' | 'completed')에 **없다.** `as never`가
      가리고 있어서 몇 달 동안 몰랐다 — 픽스처가 실제와 다른 상태로 돌고 있었다.
  */
  status: 'open' | 'completed',
  capacity = 12
) => ({
  id,
  team_id: TEAM_ID,
  match_date: date,
  location: where,
  address: '서울 강남구 논현로 152',
  latitude: 37.5109,
  longitude: 127.0223,
  place_category: '풋살장',
  vote_deadline: status === 'open' ? at(-0.5) : null,
  status,
  quarter_minutes: 10,
  team_count: 2,
  capacity,
  venue_id: null,
  location_pending: false,
  match_type: null,
  created_by: ME.userId,
  created_at: at(-30),
});

/** 참석 여덟 중 정원 6 → 둘이 대기자가 된다 */
const votesFor = (matchId: string, statuses: (0 | 1 | 2 | 3)[]) =>
  statuses
    .map((st, i) =>
      st === 0
        ? null
        : {
            id: `${matchId}-v${i}`,
            match_id: matchId,
            team_member_id: members[i].id,
            status: (['pending', 'attend', 'absent', 'undecided'] as const)[st],
            updated_at: at(-1),
          }
    )
    .filter((v): v is NonNullable<typeof v> => !!v);

/*
  ⚠ **지난 경기 둘은 이번 달 안이어야 한다.**
  「이번 달 참석률」은 이번 달의 **이미 치른** 경기만 센다(attendanceRate.ts).
  「며칠 전」으로만 잡으면 달 초에 전부 지난달로 넘어가 참석률이 「-」가 된다 —
  처음 만들었을 때 실제로 그렇게 나왔다.
*/
const pastThisMonth = (back: number, hhmm: string) => {
  const now = new Date();
  const d = new Date(now);
  d.setDate(now.getDate() - Math.min(back, Math.max(0, now.getDate() - 1)));
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  /* 달 1일이라 오늘로 접혔으면 아침으로 — 「이미 치른」이 되어야 센다 */
  if (d.getTime() > now.getTime()) d.setHours(7, 0, 0, 0);
  return d.toISOString();
};

const matches: MatchWithVotes[] = [
  /* ⚠ fx-1의 날짜를 만지기 전에 — 이 한 줄이 스토어 스크린샷 **세 장**을 먹인다.

     1번(홈 「이번 주 경기」) · 4번(팀 분배) · 5번(경기 운영 타이머·스코어).
     4번과 5번은 같은 화면의 다른 탭이라 애초에 하나고, 홈과 경기운영은
     **같은 함수의 같은 [0]**을 본다:

         HomeScreen:335        liveMatchesFrom(matches)[0]
         AssignmentScreen:121  liveMatches[0]

     픽스처를 나눠 쓰는 게 아니라 **동일 선택**이다. 한 장을 맞추려고 날짜를 옮기면
     셋이 같이 움직인다 — 어느 하나만 고칠 수가 없다.

     ⚠ 어제로 옮기면 셋이 동시에 빈다. isLiveMatch가 `match_date >= now - 3시간`이라
       어제 20시는 탈락하고 [0]이 fx-2(D+9)로 넘어간다. assignments·scores가 전부
       'fx-1' 키라 팀 분배가 비고 점수는 0-0으로 돌아간다.
     ⚠ 오늘로 옮기면 「시작했고 아직 살아 있다」는 창이 유예 폭만큼인 3시간뿐이다.
       at()이 앱 실행 시점의 new Date()를 쓰니 빌드가 아니라 **찍는 시각**에 걸린다.

     2026-09-15에 재고 그대로 두기로 했다. D+2 경기에 5-3이 붙는 것이 어색하지만
     그 모순은 5번 장 **단독으로는 안 보인다** — 헤더가 D-day가 아니라 절대 날짜라
     (AssignmentScreen:219) 보는 사람은 그 장이 며칠에 찍혔는지 모른다.
     1번 장의 D-2와 날짜를 맞춰 봐야 드러난다. 안정성을 그것과 바꾸지 않는다. */
  /* 이번 주 — 정원 6에 참석 7이라 하나가 대기다. 미투표 하나가 남아 독촉이 산다 */
  { ...mkMatch('fx-1', at(2), '강남 풋살파크 A구장', 'open', 6),
    votes: votesFor('fx-1', [1, 1, 1, 1, 1, 1, 1, 0]) },
  /* 다음 주 — 아직 갈리는 중 */
  /* ⚠ **여덟 다 참석이다(2026-09-29).** 전에는 참석4·미정3·불참1·미투표1로 상태를 갈라 뒀는데,
     그 다양성을 쓰는 장이 없다 — **2번 장(명단 시트)은 fx-1을 쓴다**(찍어 둔 2-roster.png에
     「참석 7 / 정원 6명 · 불참 0 · 미투표 1」이 그대로 있다. fx-1의 [1,1,1,1,1,1,1,0]이다).
     여덟이 필요한 이유는 아래 SQUAD2가 4+4여야 하기 때문이다 — 한 팀이 4명은 돼야
     포메이션 칩 줄이 그려지고(formationsFor는 4~7만), 그래야 ⓒ를 릴리스에서 밟는다. */
  { ...mkMatch('fx-2', at(9), '역삼 풋살스타디움', 'open'),
    votes: votesFor('fx-2', [1, 1, 1, 1, 1, 1, 1, 1]) },
  /* 이번 달에 치른 둘 — 참석률의 분자·분모가 여기서 나온다 */
  { ...mkMatch('fx-p0', pastThisMonth(1, '20:00'), '강남 풋살파크 A구장', 'completed'),
    votes: votesFor('fx-p0', [1, 1, 1, 2, 1, 1, 1, 1]) },
  /* ⚠ 시간을 다르게 둔다. 달 초에는 위 클램프 때문에 둘이 같은 날로 접히는데,
     그때 시간까지 같으면 카드 둘이 똑같아 보인다(9월 2일에 실제로 그랬다) */
  { ...mkMatch('fx-p1', pastThisMonth(2, '17:00'), '역삼 풋살스타디움', 'completed'),
    votes: votesFor('fx-p1', [1, 1, 1, 1, 2, 1, 2, 1]) },
  /* 지난달 둘 — 「지난 정산」 목록이 비어 보이지 않게 */
  ...[35, 42].map((d, i) => ({
    ...mkMatch(`fx-p${i + 2}`, at(-d), i % 2 ? '역삼 풋살스타디움' : '강남 풋살파크 A구장', 'completed'),
    votes: votesFor(`fx-p${i + 2}`, [1, 1, 1, 2, 1, 1, 2, 1]),
  })),
];

/* ── 정산 ─────────────────────────────────────────────────────────
   진행 중 하나. 참석 7명 × 9,000원. 셋이 아직 안 냈고 그중 하나는 「확인 대기」다. */
const PER = 9000;
const shares = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
  id: `fx-s${i}`,
  teamMemberId: members[i].id,
  guestName: null,
  name: members[i].displayName,
  amount: PER,
  exempt: false,
  markedPaid: i === 4,
  markedPaidAt: i === 4 ? at(-0.2) : null,
  /*
    ⚠ **내 몫(i === 0)은 미납이어야 한다.** `i < 4`였는데, 그러면 내가 이미 낸 것이 되어
      정산 상세의 `{!myShare.paid && … 송금하기}`가 **안 그려진다** —
      스크린샷 4번(송금 시트)을 열 방법이 없어진다.
      찍기 전에 픽스처를 화면별로 훑다가 찾았다(2026-09-15).
    ⚠ 부수 효과는 받아들인다: 진행률이 4/7에서 3/7로 내려가고, 내가 미납이라
      정산 탭에 빨간 점이 뜬다. 둘 다 실제 사용 모습에 가깝다.
  */
  paid: i >= 1 && i <= 3,
  isMe: i === 0,
}));

const current = {
  id: 'fx-st1',
  matchId: 'fx-p0',
  totalAmount: PER * 7,
  /*
    ⚠ **이 줄이 없어서 스크린샷 빌드가 죽었다** (2026-10-03).
      `sharesTotal`은 2026-10-01에 Settlement에 생긴 필드인데(「큰 금액이 옆 숫자와
      출처가 달라 서로 안 맞았다」) **픽스처를 안 따라 고쳤다.**
      `SettlementProgressPanel`이 `sharesTotal.toLocaleString()`을 불러
      정산 탭을 열자마자 TypeError로 앱이 내려갔다.
    ⚠ **tsc가 못 잡은 이유는 `as never`였다.** 아래 setState에서 픽스처를
      `as never`로 밀어 넣고 있어서 **타입이 전혀 안 맞춰졌다** — 일곱 자리가 그랬다.
      전부 걷어냈으니 다음에 필드가 늘면 여기서 바로 FAIL한다.
    면제가 없으므로 걷는 금액 = 적은 금액이다.
  */
  sharesTotal: PER * 7,
  perPerson: PER,
  surplus: 0,
  memo: '구장비 + 음료',
  bankName: '토스뱅크',
  accountNo: '100012345678',
  accountHolder: '김도현',
  status: 'open' as const,
  createdAt: at(-6),
  dueDate: at(1),
  shares,
};

const past = [1, 2].map((i) => ({
  ...current,
  id: `fx-st${i + 1}`,
  matchId: `fx-p${i}`,
  status: 'done' as const,
  createdAt: at(-7 * (i + 2)),
  dueDate: null,
  memo: '구장비',
  shares: shares.map((s) => ({ ...s, paid: true, markedPaid: true })),
}));

/* ── 공지 ─────────────────────────────────────────────────────────
   실제 팀이 쓸 법한 문구로. 하나는 고정. */
const announcements = [
  {
    id: 'fx-a1',
    team_id: TEAM_ID,
    author_id: ME.userId,
    title: '9월 회비 안내',
    body: '이번 달 구장비는 1인 9,000원이에요. 정산 탭에서 확인하고 보내주세요.',
    is_pinned: true,
    created_at: at(-3),
    updated_at: at(-3),
  },
  {
    id: 'fx-a2',
    team_id: TEAM_ID,
    author_id: ME.userId,
    title: '수요일 구장이 A구장으로 바뀝니다',
    body: 'B구장 보수 공사로 이번 주부터 A구장에서 합니다. 주차는 지하 2층에 하세요.',
    is_pinned: false,
    created_at: at(-6),
    updated_at: at(-6),
  },
  {
    id: 'fx-a3',
    team_id: TEAM_ID,
    author_id: ME.userId,
    title: '신입 두 분 오셨어요',
    body: '정우성님, 오현우님 반갑습니다. 처음 오시는 분은 20분 전에 도착해주세요.',
    is_pinned: false,
    created_at: at(-12),
    updated_at: at(-12),
  },
];

const polls = [
  {
    id: 'fx-poll1',
    team_id: TEAM_ID,
    author_id: ME.userId,
    question: '다음 달 정기전, 어느 요일이 좋으세요?',
    options: ['수요일 20시', '금요일 20시', '토요일 오전'],
    deadline: at(4),
    created_at: at(-2),
    responses: [
      { id: 'fx-r1', poll_id: 'fx-poll1', team_member_id: members[1].id, option_index: 0, updated_at: at(-2) },
      { id: 'fx-r2', poll_id: 'fx-poll1', team_member_id: members[2].id, option_index: 0, updated_at: at(-2) },
      { id: 'fx-r3', poll_id: 'fx-poll1', team_member_id: members[3].id, option_index: 1, updated_at: at(-1) },
      { id: 'fx-r4', poll_id: 'fx-poll1', team_member_id: members[4].id, option_index: 2, updated_at: at(-1) },
    ],
  },
];

/* ── 팀 분배 ──────────────────────────────────────────────────────
   ⚠ 없으면 경기운영 탭의 팀 칸이 **빈 채로** 찍힌다. 「랜덤 분배」 칩만 남고
     그 아래가 비는데, 눌러도 안 된다 — randomize는 supabase에 쓰고 팀 id가
     'fx-team'이라 실패한다. 그래서 결과를 미리 넣어 둔다.

   가장 가까운 경기(fx-1)에 붙인다. 그 경기는 team_count가 2라 칸이 A·B다.
   정원 6이므로 참석 확정 여섯을 나눈다(일곱째는 대기, 여덟째는 미투표).

   ⚠ 나누는 기준을 눈에 보이게 했다 — 화면이 「실력 균형 자동 고려」라고 적으므로
     실력 합이 비슷해야 하고(A 7 · B 6), 포지션도 한 칸에 몰리면 안 된다.
     한쪽에 3점짜리 둘을 몰아 두면 그 문장이 거짓말이 된다. */
const SQUAD_A = [0, 1, 3]; // 김도현(피보3) · 박준서(알라2) · 최민재(골레이로2)
const SQUAD_B = [2, 4, 5]; // 이지훈(픽소3) · 정우성(알라1) · 한서준(피보2)

/* ⚠ **다음 경기도 나눠 둔다. 한 경기만 채우면 다음 카드가 빈 채로 남는다.**

   경기운영 화면은 `operableMatches = liveMatches`라 **살아 있는 경기를 전부** 카드로
   그린다(AssignmentScreen:111). fx-1만 채웠더니 fx-2 카드가
   「A팀 0명 · 비어 있음 / B팀 0명 · 비어 있음」으로 화면 아래 1/3을 차지했다 —
   2026-09-15에 4번 장을 찍다가 걸렸다. 화면에서는 못 고친다: randomize가 원격 저장이
   먼저라(saveAssignments → loadAssignments) 가짜 match id로는 실패하고,
   낙관적 갱신이 없어 카드가 안 채워진다. 빌드를 한 번 더 돌렸다.

   ⚠ **2026-09-29에 2+2에서 4+4로 올렸다.** 한 팀이 4명은 돼야 포메이션 칩 줄이
   그려진다(`formationsFor`가 4~7만 돌려준다) — 2+2면 칩 줄이 아예 안 그려져
   **릴리스에서 ⓒ(「칩 줄이 세로로 안 늘어난다」)를 밟을 대상이 없다.**
   실행 중에 인원을 늘리는 길도 없다: moveMember·addGroup·randomize가 전부 서버에
   먼저 쓰고 `fx-` id는 22P02로 튕긴다.

   실력 합 9 · 8로 맞췄고, A는 네 포지션을 다 채운다.
   ⚠ 골레이로가 하나(최민재)뿐이라 B에는 진짜 키퍼가 없다 — 그게 맞다.
   `assignToFormation`이 선호 포지션이 없으면 남은 사람을 앉히고, 실제 풋살도 그렇다. */
const SQUAD2_A = [0, 3, 4, 2]; // 김도현(피보3) · 최민재(골레이로2) · 정우성(알라1) · 이지훈(픽소3) — 합 9
const SQUAD2_B = [1, 5, 6, 7]; // 박준서(알라2) · 한서준(피보2) · 오현우(픽소1) · 윤태경(알라3) — 합 8

const assignments = [
  ...SQUAD_A.map((i) => ({ id: `fx-a${i}`, match_id: 'fx-1', team_member_id: members[i].id, group_label: 'A', updated_at: at(-0.1) })),
  ...SQUAD_B.map((i) => ({ id: `fx-b${i}`, match_id: 'fx-1', team_member_id: members[i].id, group_label: 'B', updated_at: at(-0.1) })),
  ...SQUAD2_A.map((i) => ({ id: `fx-2a${i}`, match_id: 'fx-2', team_member_id: members[i].id, group_label: 'A', updated_at: at(-0.1) })),
  ...SQUAD2_B.map((i) => ({ id: `fx-2b${i}`, match_id: 'fx-2', team_member_id: members[i].id, group_label: 'B', updated_at: at(-0.1) })),
];

/* ── 스코어 ───────────────────────────────────────────────────────
   ⚠ 0-0이면 「아직 시작 안 한 화면」으로 읽힌다. 접전이라야 경기 중으로 보인다.
   ⚠ 타이머는 여기서 못 넣는다 — TimerPanel의 지역 상태(useState)다.
     찍을 때 굴려서 전반이 끝나갈 즈음을 잡는다. */
/* ⚠ 키가 'fx-1'이다 — 날짜를 옮기면 이 점수도 화면에서 사라진다. matches 머리말을 봐라 */
const scores = { 'fx-1': { A: 5, B: 3 } };

/**
 * 스토어를 픽스처로 채우고 로더를 막는다.
 *
 * ⚠ 부르는 쪽(App.tsx)이 조건을 이미 봤더라도 **여기서 다시 본다.**
 *   가드가 한 곳에만 있으면 다른 데서 부르는 순간 새어 나간다.
 */
export function applyScreenshotFixtures(): boolean {
  if (process.env.EXPO_PUBLIC_SCREENSHOT !== '1') return false;

  const membership = { membershipId: ME.id, role: 'admin' as const, team };

  useTeamStore.setState({
    memberships: [membership],
    activeTeam: membership,
    members: members,
    /*
      ⚠ **`members`만으로는 이름이 안 나온다.** 2026-09-18(`c142635`)에
        `AssignmentScreen.nameFor`가 `members`가 아니라 **`memberNames` Map**을 보게
        바뀌었다(나간 사람 이름도 살리려고). 여기를 안 채워 두면 팀 분배 화면의
        선수 이름이 전부 **「멤버」**로 나온다 — 실력 태그는 멀쩡해서 눈치채기 어렵다.
        2026-09-22에 포메이션을 찍다가 발견했다.
    */
    memberNames: new Map(members.map((m) => [m.id, m.displayName])),
    loaded: true,
    loading: false,
    error: null,
    loadMemberships: NOOP,
    loadMembers: NOOP,
  });

  useAttendanceStore.setState({
    matches: matches,
    loaded: true,
    loading: false,
    error: null,
    loadMatches: NOOP,
  });

  useSettlementStore.setState({
    current: current,
    past: past,
    pendingMatches: [
      /* 정산 탭의 두 갈래(진행중·미등록)가 둘 다 보이게 하나 둔다.
         ⚠ 제목을 손으로 적지 않는다 — 달이 바뀌면 날짜와 어긋난다 */
      (() => {
        const d = new Date(at(-42));
        return {
          matchId: 'fx-p3',
          matchDate: d.toISOString(),
          title: `${d.getMonth() + 1}월 ${d.getDate()}일 경기`,
          where: '20:00 · 역삼 풋살스타디움',
          attendCount: 7,
          daysSince: 42,
        };
      })(),
    ],
    loaded: true,
    loading: false,
    error: null,
    load: NOOP,
  });

  useAssignmentStore.setState({
    assignments: assignments,
    loaded: true,
    loading: false,
    error: null,
    loadAssignments: NOOP,
  });

  useScoreStore.setState({
    byMatch: scores,
    loadingMatchId: null,
    failedMatchId: null,
    error: null,
    /* ⚠ 화면이 마운트되면서 nearestMatch로 부른다(AssignmentScreen:125) — 막아야 한다 */
    loadScores: NOOP,
  });

  useAnnouncementsStore.setState({
    announcements: announcements,
    loaded: true,
    loading: false,
    error: null,
    loadAnnouncements: NOOP,
  });

  usePollsStore.setState({
    polls: polls,
    loaded: true,
    loading: false,
    error: null,
    loadPolls: NOOP,
  });

  return true;
}
