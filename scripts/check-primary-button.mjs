// 주 버튼·강조 글자 점검: node scripts/check-primary-button.mjs
// 채운 민트 주 버튼은 PrimaryButton(참석 투표는 VoteButtons) 하나로만 그린다. 화면에서 민트 면을 새로 칠하면 여기서 멈춘다.
// 버튼이 아닌 민트 면(고른 상태·표시·막대)이면 아래 목록에 이유와 함께 더한다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mixAt } from '../src/lib/mixColor.ts';

const root = path.resolve(import.meta.dirname, '..');
const NOT_BUTTON = {
  'components/PrimaryButton.tsx': ['mint'], // 주 버튼 그 자체
  'features/attendance/components/VoteButtons.tsx': ['main'], // 참석 투표 — 같은 면(MintFace)을 쓴다
  // 고른 상태: 체크·스위치·탭·날짜·시각·요일·등번호
  'components/CheckBox.tsx': ['on'], 'components/SwitchRow.tsx': ['on'], 'components/Segmented.tsx': ['solid'], 'components/ListGroup.tsx': ['tileOn'],
  'features/attendance/components/CalendarGrid.tsx': ['chosen', 'dot'], 'features/attendance/components/TimeWheelPicker.tsx': ['pillActive'],
  'features/team/components/RegularMatchSheet.tsx': ['dayOn'], 'features/assignment/components/TeamBoard.tsx': ['surnameOn'],
  // 작은 표시: 알림 점·D-day·도장·쪽 번호
  'components/TabHeader.tsx': ['dot'], 'features/notifications/NotificationsScreen.tsx': ['dot'], 'features/onboarding/screens/OnboardingScreen.tsx': ['dotOn', 'fill'],
  'features/announcements/screens/AnnouncementsScreen.tsx': ['stamp'], 'features/attendance/screens/MatchDetailScreen.tsx': ['stamp'], 'features/matchday/components/Arena.tsx': ['stamp'],
  'features/discover/components/MatchTile.tsx': ['ticket'], 'features/settlement/screens/CostsScreen.tsx': ['ticket'], 'features/home/components/MatchHero.tsx': ['dday'], 'features/offline/SavedScheduleScreen.tsx': ['dday'],
  // 막대
  'features/attendance/screens/RosterScreen.tsx': ['fill'], 'features/profile/ProfileScreen.tsx': ['fill'], 'features/settlement/screens/SettlementScreen.tsx': ['fill'], 'features/profile/RecordsScreen.tsx': ['bar'], 'features/skill/BalanceCard.tsx': ['fill'],
  // 아이콘 버튼: 채팅 보내기(둥근 화살표)
  'features/discover/screens/OpenMatchScreen.tsx': ['send'],
};
const FACE = ['components/PrimaryButton.tsx', 'features/attendance/components/VoteButtons.tsx'];
// 강조 글자는 화면마다 많아야 한 곳 (DESIGN.md 표와 같은 목록)
const ACCENT = ['auth/screens/LoginScreen', 'onboarding/screens/OnboardingScreen', 'home/screens/HomeScreen', 'settlement/screens/SettlementScreen', 'settlement/screens/CostsScreen', 'settlement/screens/PastSettlementsScreen', 'settlement/screens/SettlementFormScreen'].map((f) => `features/${f}.tsx`);

const MINT = String.raw`backgroundColor:[^,}\n]*(?:colors\.green(?:Fill)?\b|(?:k|color)\.accent\b|#45F5A5)`;
/** 민트 면을 칠한 자리의 스타일 이름. 이름 없이 화면에 바로 적은 것은 '(바로 적음)' */
export function mintFaces(source) {
  const all = source.match(new RegExp(MINT, 'gi'))?.length ?? 0;
  const named = [...source.matchAll(new RegExp(String.raw`^\s*(\w+): \{[^{}]*?${MINT}`, 'gim'))].map((m) => m[1]);
  return [...named, ...Array(all - named.length).fill('(바로 적음)')];
}
assert.deepEqual(mintFaces("  cta: {\n    height: 48,\n    backgroundColor: colors.greenFill,\n  },\n  x: { backgroundColor: colors.greenSurface },"), ['cta']);
assert.deepEqual(mintFaces('<View style={{ backgroundColor: on ? colors.green : colors.card }} />'), ['(바로 적음)']);

const files = fs.readdirSync(path.join(root, 'src'), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.tsx'));
let buttons = 0;
for (const f of files) {
  const source = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  buttons += source.match(/<PrimaryButton\b/g)?.length ?? 0;
  const extra = mintFaces(source).filter((name) => !NOT_BUTTON[f]?.includes(name));
  assert.deepEqual(extra, [], `${f}: 민트 면을 따로 그렸다 — 버튼이면 PrimaryButton 을 쓴다`);
  if (/<MintFace\b/.test(source)) assert.ok(FACE.includes(f), `${f}: MintFace 를 직접 쓰지 말고 PrimaryButton 을 쓴다`);
  if (/<GradientText\b/.test(source)) assert.ok(ACCENT.includes(f), `${f}: 강조 글자는 정해 둔 화면에만 쓴다`);
}

// 모서리는 평평하던 때의 값 그대로 — 큰 버튼 15, 작은 버튼 10, 참석 투표 13. 민트 면만 다른 모서리를 갖지 않는다
const read = (f) => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const rule = (source, name) => source.match(new RegExp(String.raw`^  ${name}: \{[^}]*\}`, 'm'))?.[0] ?? assert.fail(`${name} 스타일이 없다`);
const [primary, vote, face, theme] = [...FACE, 'components/MintFace.tsx', 'theme.ts'].map(read);
assert.match(rule(primary, 'btn'), /borderRadius: radius\.button,/);
assert.match(theme, /button: layout\.controlRadius,/);
assert.match(read('kickday/tokens.ts'), /controlRadius:15\b/);
assert.match(rule(primary, 'compact'), /borderRadius: 10,/);
assert.match(rule(vote, 'btn'), /borderRadius: 13,/);
for (const [source, names] of [[primary, ['quiet', 'mint', 'glow', 'glowSmall', 'off', 'pressed']], [vote, ['solid', 'first', 'main', 'glow', 'wait', 'disabled']]]) {
  for (const name of names) assert.doesNotMatch(rule(source, name), /[rR]adius/, `${name}: 버튼 모서리는 상태에 따라 바뀌지 않는다`);
}
assert.match(primary, /<MintFace round=\{\(compact \? styles\.compact : styles\.btn\)\.borderRadius\} \/>/);
assert.match(vote, /<MintFace round=\{styles\.btn\.borderRadius\} \/>/);
assert.equal(face.match(/\{ borderRadius: round \}/g)?.length, 2, '면과 테두리가 버튼 모서리를 따라야 한다');

// 강조 글자 색 띠
const stops = ['#000000', '#808080', '#FFFFFF'];
assert.deepEqual([0, 0.25, 0.5, 1, 9].map((t) => mixAt(stops, t)), ['#000000', '#404040', '#808080', '#ffffff', '#ffffff']);
console.log(`주 버튼 점검 통과 (PrimaryButton ${buttons}곳, 화면 파일 ${files.length}개)`);
