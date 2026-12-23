// 정렬 규칙 1 — 간격은 8dp 격자로만. 홈·매치데이·일정(풋살장 찾기 포함)·팀 화면과 공용 컴포넌트·새 화면에서
// padding*/margin*/gap 숫자가 8의 배수가 아니면 실패한다. 1~5 는 칩·배지 안쪽 미세 여백이라 예외(docs/screens-20/alignment.md).
// 실행: node scripts/check-grid-8.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] ?? path.resolve(import.meta.dirname, '..');
const dirs = [
  'src/components',
  'src/features/home/screens',
  'src/features/matchday/screens',
  'src/features/matchday/components',
  'src/features/attendance/screens',
  'src/features/attendance/components',
  'src/features/team/components',
  'src/features/polls/components',
  'src/features/announcements/components',
  'src/features/account',
  'src/features/permissions',
];
const files = [
  ...dirs.flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`)),
  'src/features/team/screens/TeamHomeScreen.tsx',
  'src/features/booking/BookingSheet.tsx',
  'src/features/timer/components/TimerPanel.tsx',
  'src/features/assignment/components/TeamSplitCard.tsx',
];
const rx = /\b((?:padding|margin)(?:Top|Bottom|Left|Right|Horizontal|Vertical|Start|End)?|gap|rowGap|columnGap)\s*:\s*(-?\d+(?:\.\d+)?)\b/g;
const bad = [];
for (const f of files) {
  fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(rx)) {
      const v = Math.abs(Number(m[2]));
      if (v >= 6 && v % 8 !== 0) bad.push(`${f}:${i + 1} ${m[1]}: ${m[2]}`);
    }
  });
}
if (bad.length) {
  console.log(bad.join('\n'));
  console.log(`check-grid-8 FAIL — 8의 배수가 아닌 간격 ${bad.length}곳`);
  process.exit(1);
}
console.log(`check-grid-8 OK — ${files.length}개 파일`);
