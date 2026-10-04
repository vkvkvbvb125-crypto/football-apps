/*
  **src/ 안의 색 리터럴을 센다.** 늘어나면 FAIL이다.

  ── 왜 이 검사가 있나 ─────────────────────────────────────────────
  2026-10-04에 라이트 모드로 전 화면을 돌다가 **은행 선택 시트의 은행 이름이
  하나도 안 보이는 것**을 봤다. 흰 시트 위 흰 글자였다. 원인은 `#FFFFFF`였고,
  그 값은 **다크 팔레트의 `text`와 글자 하나까지 같다** — 그래서 다크에서는
  몇 달 동안 멀쩡했다.

  ⚠ **이것이 색 하드코딩의 모양이다.** 틀린 값이 아니라 **한 테마에서만 맞는
    값**이다. 지금 화면에서 맞으니 아무도 안 본다. 테마가 늘어나는 순간 깨진다.

  ⚠ **`app.json`의 `userInterfaceStyle: "dark"`가 이걸 가려 주고 있다**(서랍
    「기기 설정 따르기가 안 따라간다」). 그 한 줄을 푸는 날, 남아 있는 리터럴이
    **전부 한꺼번에** 드러난다. 그래서 수를 지금 묶어 둔다.

  ── 세는 법 ───────────────────────────────────────────────────────
  파일마다 **정확한 개수**를 적는다. `>=`를 쓰지 않는다 —
  이 저장소가 바닥값으로 두 번 썩었다(motion.check · rangeLabel).

  ⚠ **줄 번호가 아니라 파일 단위다.** greenstack.check이 줄 번호 기준선으로
    만들어졌다가 **상관없는 편집마다 깨져서** 걷어냈다. 같은 실수를 안 한다.

  ⚠ 못 보는 것: 같은 파일 안에서 **하나를 고치고 하나를 더하는 것**. 수가 같으면
    통과한다. 그건 사람이 리뷰에서 본다 — 이 검사가 붙드는 것은 **총량**이다.
*/
import { code } from './lib/anchor';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

/*
  파일 → [개수, 왜 남겨 두는가]

  ㉱ 영구 허용 — 토큰으로 옮기면 **틀려지는** 자리다
  ㉯㉰ 아직 안 고침 — 서랍 「알파 사다리」 참고. 출시 후에 접는다.
     ⚠ 이 수는 **줄어들기만 해야 한다.** 늘면 FAIL이고, 줄이면 여기를 같이 고친다.
*/
const ALLOW: Record<string, readonly [number, string]> = {
  'src/components/BentoCard.tsx': [5, '㉱ 토큰의 rgb를 받아 알파만 바꾼다 — 값이 아니라 식이다'],
  'src/components/Coachmark.tsx': [2, '㉱ SVG 마스크의 휘도다. #fff=가림 #000=구멍 — 색이 아니다'],
  'src/components/ScreenGradient.tsx': [6, '㉱ 이 파일이 dark/light 배열을 **따로** 갖고 있다'],
  'src/features/announcements/components/AnnouncementDetailModal.tsx': [1, '㉱ 모달 그림자 — 두 테마 다 검정이 맞다'],
  'src/features/announcements/components/AnnouncementListModal.tsx': [1, '㉯ 초록 틴트 0.4'],
  'src/features/assignment/screens/AssignmentScreen.tsx': [3, '㉰ 조 라벨 색 — 라이트 값이 없다'],
  'src/features/attendance/components/CalendarGrid.tsx': [1, '㉯ 초록 틴트 0.16'],
  'src/features/attendance/components/CreateMatchSheet.tsx': [10, '㉯ 초록·금·파랑 알파 사다리'],
  'src/features/attendance/components/MatchDetailCard.tsx': [6, '㉯ 초록·금·파랑 알파 사다리'],
  'src/features/attendance/components/MatchWeatherBlock.tsx': [5, '㉯ 파랑 알파 사다리(날씨)'],
  'src/features/attendance/components/PlaceDetailModal.tsx': [1, '㉰ 지도 위 카드면 — 라이트 값이 없다'],
  'src/features/attendance/components/RosterSheet.tsx': [8, '㉯ 초록·금 알파 사다리'],
  'src/features/attendance/components/ScheduleRow.tsx': [2, '㉯ 배지 틴트'],
  'src/features/attendance/screens/AttendanceScreen.tsx': [1, '㉱ shadowColor — 두 테마 다 검정이 맞다'],
  'src/features/auth/components/TermsDocModal.tsx': [1, '㉱ 모달 scrim'],
  'src/features/auth/screens/ForgotPasswordScreen.tsx': [1, '㉯ 금 틴트 0.35'],
  'src/features/auth/screens/LoginScreen.tsx': [7, '㉱ 소셜 브랜드색. ⚠ 네이버 초록 위 흰 N을 토큰으로 바꾸면 **라이트에서 검게** 된다'],
  'src/features/board/components/PostCard.tsx': [1, '㉱ 메뉴 backdrop scrim'],
  'src/features/home/components/HomeBanner.tsx': [6, '㉱ 배너 그라데이션 — 다크/라이트 값을 **둘 다** 들고 있다'],
  'src/features/home/screens/HomeScreen.tsx': [2, '㉰ 미납 빨강 틴트 — 라이트 값이 없다'],
  'src/features/polls/components/PollCard.tsx': [1, '㉯ 초록 틴트 0.2'],
  'src/features/settlement/components/BankPicker.tsx': [22, '㉱ 은행 브랜드색 표 — 테마와 무관하다'],
  'src/features/settlement/components/SendMoneySheet.tsx': [2, '㉯ 초록 틴트'],
  'src/features/settlement/components/SettlementEmpty.tsx': [1, '㉯ 초록 틴트 0.28'],
  'src/features/settlement/components/SettlementProgressPanel.tsx': [1, '㉯ 초록 틴트 0.07'],
  'src/features/settlement/screens/SettlementScreen.tsx': [2, '㉱ scrim 하나 + ㉰ 중립 회색 하나'],
  'src/features/settlement/sendApps.ts': [8, '㉱ 송금앱 브랜드색 표'],
  'src/features/team/avatarTint.ts': [24, '㉱ 아바타 색 표 — **이미 Record<ThemeName,…>다**. 토큰이 아니라 표가 맞는 모양'],
  'src/features/team/components/MemberListModal.tsx': [1, '㉯ 초록 틴트 0.14'],
  'src/features/team/components/TeamHomeTab.tsx': [2, '㉱ 팀 로고 **위**의 scrim — 사진 위라 테마와 무관하다'],
  'src/features/team/positions.ts': [8, '㉱ 포지션 색 표 — **이미 Record<ThemeName,…>다**'],
  'src/features/team/screens/TeamSettingsScreen.tsx': [1, '㉯ 초록 틴트 0.10'],
  'src/features/team/screens/TeamStartScreen.tsx': [2, '㉯ 초록 틴트'],
  'src/features/timer/components/TimerPanel.tsx': [1, '㉯ 금 틴트 0.16'],
  'src/lib/webViewport.ts': [1, '㉱ 웹 <meta theme-color> — 리액트 밖이라 훅을 못 쓴다'],
  'src/navigation/MainTabNavigator.tsx': [1, '㉯ 초록 틴트 0.22'],
};

const walk = (d: string, out: string[] = []): string[] => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) {
      if (!p.includes('__tests__')) walk(p, out);
    } else if (/[.]tsx?$/.test(n)) out.push(p);
  }
  return out;
};

/* 주석은 code()가 걷는다 — 설명문에 적은 색을 코드로 세면 안 된다 */
const LIT = new RegExp(String.raw`rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}\b`, 'g');

const found: Record<string, number> = {};
for (const file of walk('src')) {
  const rel = file.split(sep).join('/');
  if (rel === 'src/theme.ts') continue; /* 팔레트 자신 — 여기가 값이 사는 곳이다 */
  const n = (code(file).match(LIT) ?? []).length;
  if (n) found[rel] = n;
}

const files = walk('src');
assert.ok(files.length > 50, `src를 못 훑었다(${files.length}개) — 경로가 바뀌었나`);

const bad: string[] = [];
for (const [rel, n] of Object.entries(found)) {
  const row = ALLOW[rel];
  if (!row) bad.push(`+ ${rel}  색 리터럴 ${n}개 — 새로 생겼다. 토큰을 쓰거나 ALLOW에 이유와 함께 등재해라`);
  else if (row[0] !== n) bad.push(`! ${rel}  ${row[0]} → ${n}  (${n > row[0] ? '늘었다' : '줄었다 — ALLOW를 같이 고쳐라'})`);
}
for (const rel of Object.keys(ALLOW)) {
  if (!(rel in found)) bad.push(`- ${rel}  ALLOW에 있는데 리터럴이 0개다 — 다 고쳤으면 줄을 지워라`);
}

assert.deepEqual(
  bad,
  [],
  '색 리터럴 수가 기준과 다르다:' + String.fromCharCode(10) + '  ' + bad.join(String.fromCharCode(10) + '  ')
);

const total = Object.values(found).reduce((a, b) => a + b, 0);
assert.equal(total, 148, `색 리터럴 총수가 ${total}이다 — 기준은 148`);

console.log(`color ✓ 색 리터럴 ${total}곳 / ${Object.keys(found).length}파일, 전부 이유와 함께 등재돼 있다`);
