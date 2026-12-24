// src/theme.ts — 앱 전역 디자인 토큰. 값은 Kickday 패키지(src/kickday/tokens.ts, docs/kickday-kit/web/theme.css 마지막 포레스트 규칙)에서 온다.
// 화면 코드는 색·크기를 직접 적지 않고 여기 이름으로 쓴다. 아직 다시 만들지 않은 화면도 이 파일을 통해 같은 색을 쓴다.
import { color as k, layout } from './kickday/tokens.ts';

export const colors = {
  // 배경
  bgRoot: k.bg,
  bgScreen: k.bg,
  card: k.card,
  cardAlt: k.tab,
  cardEdge: '#262D31',
  inputBg: k.bg,
  fieldBg: k.card,
  fieldBgFocus: k.card,
  fieldLine: k.border, // 입력칸 테두리 = 패키지 --line. 칸은 면 밝기·이름표·안내 글로 알아보고, 포커스·오류 테두리만 3:1 이상 (check-chip-contrast)
  checkLine: '#6F7D78', // 빈 체크 칸은 테두리가 유일한 표시라 3:1 이상으로 둔다

  // 테두리
  border: k.border,
  borderSoft: '#262E30', // .foot 위 선
  divider: k.border,

  // 강조 민트
  green: k.accent,
  greenNav: k.accent,
  greenFill: k.accent,
  onGreen: k.onAccent,
  greenDeep: '#2C6B52', // 선택 면(selected) 둘레 선
  greenTint: 'rgba(69,245,165,0.10)',
  greenTrack: k.raised, // 진행 막대 바탕

  // 텍스트
  text: k.text,
  textStrong: k.text,
  textBody: '#D5E5DF', // --dim
  textMuted: k.secondary,
  textDim: k.secondary,
  textFaint: k.secondary,
  placeholder: k.secondary,

  // 상태
  danger: k.danger,
  gold: k.pending,
  blue: k.teamB,
  neutralFill: '#3A4347',

  // 모달·시트
  modal: k.card,
  modalRaised: k.raised,
  borderModal: k.border,
  borderControl: '#3C464A',
  borderControlStrong: '#4C4D68', // .sheet 손잡이
  overlay: 'rgba(4,6,10,0.6)', // .sheetbg

  // 반투명 면/틴트
  fillSubtle: 'rgba(255,255,255,0.05)',
  fillMuted: 'rgba(255,255,255,0.09)', // .hero .action
  greenSoft: 'rgba(69,245,165,0.14)',
  goldSoft: 'rgba(255,195,115,0.16)',
  blueSoft: 'rgba(159,205,244,0.14)',

  // 탭바
  tabBar: k.tab,
  tabIdle: k.secondary,

  // 선택 면·포레스트 카드
  greenSurface: k.selected,
  greenLine: '#2C6B52',
  heroTop: k.forest,
  heroMid: '#0C3427',
  heroBorder: '#69FFAB29', // .page .hero 안쪽 선
  iconTint: '#7CDEB9', // .quick svg
  iconTile: '#AFF5D2', // .group .square 글자(--soft)

  // 보조 글자/선
  textSage: k.secondary,
  textOff: k.secondary,
  neutralLine: '#4B5559',
  goldLine: '#6B5426',
  goldText: k.pending,
  blueLine: '#2F4560',
  blueText: k.teamB,
  purple: '#CFC3FF',
  amber: k.pending,
  red: k.danger,

  // 달력 주말 — 토 파랑·일 빨강. 화면 배경·카드·비선택 칩 면 모두 4.5:1 이상 (check-chip-contrast)
  saturday: '#97BDFF', // .days 7n
  sunday: '#FA8989', // .days 7n+1

  // 예외
  kakao: '#FEE500',
  kakaoText: '#3C1E1E',
  kakaoPressed: '#E6CF00',
} as const;

/** '#RRGGBB' 토큰에 투명도를 입힌다 — 틴트는 rgba 리터럴 대신 alpha(colors.green, 0.1) 로 쓴다 */
export function alpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** 보조 색 한 벌: 글자/아이콘(fg) + 옅은 바탕(bg) + 테두리(line) */
function tone(fg: string) {
  return { fg, bg: alpha(fg, 0.14), line: alpha(fg, 0.32) } as const;
}

export const tones = {
  green: tone(colors.green),
  blue: tone(colors.blue),
  amber: tone(colors.amber),
  purple: tone(colors.purple),
  red: tone(colors.red),
  neutral: { fg: colors.textMuted, bg: colors.fillMuted, line: colors.borderControl },
} as const;
export type Tone = keyof typeof tones;

/** 참석·입금 상태는 어느 화면에서나 같은 색 */
export const statusTone = {
  attend: 'green',
  absent: 'neutral',
  undecided: 'amber',
  waiting: 'amber',
  pending: 'neutral',
  paid: 'green',
  marked: 'amber',
  unpaid: 'red',
} as const satisfies Record<string, Tone>;

/** 팀원 아바타 색 — 패키지 5벌(web/prototype.js colors) [면, 글자]. 같은 사람은 어느 화면에서나 같은 색 */
export const avatarPalette = [['#3C385D', '#CFC3FF'], ['#3B4125', '#DEF884'], ['#483036', '#FFB6A3'], ['#45324F', '#E3BEF7'], ['#273D48', '#AADAEF']] as const;
export function avatarColor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return avatarPalette[h % avatarPalette.length];
}

/** 그라데이션 — 화면 바탕은 평평하다. 초록 카드는 components/ForestSurface 가 그린다 */
export const gradients = {
  title: [colors.green, colors.green, colors.green],
} as const;

export const radius = {
  tile: 12,
  card: layout.cardRadius,
  hero: 23, // .page .hero
  button: layout.controlRadius,
  pill: 999,
  chip: 8,
  tabBar: 12,
  control: 12, // 칩·세그먼트
  field: 13,
} as const;

export const space = [0, 4, 6, 8, 10, 12, 14, 16, 20, 24] as const;

/** 크기: 터치 영역은 최소 44 (iOS HIG / WCAG 2.5.5). 간격·높이는 8의 배수 */
export const size = {
  inset: layout.inset, // 화면 좌우 여백
  touch: layout.minTarget,
  control: layout.buttonHeight, // 입력칸·버튼
  controlLg: layout.buttonHeight,
  tabBarClearance: 24, // 탭바는 바닥에 고정돼 내용과 겹치지 않는다 — 마지막 항목 아래 여백만
} as const;

export const font = {
  brand: { fontSize: 40, fontWeight: '800' as const, letterSpacing: -1 },
  hero: { fontSize: 26, fontWeight: '800' as const, letterSpacing: -0.8 },
  // .lead — 빈 화면·안내 화면의 큰 제목
  lead: { fontSize: 25, lineHeight: 32, fontWeight: '800' as const, letterSpacing: -1.5 },
  // .top h1 · tokens.type.title
  screenTitle: { fontSize: 23, lineHeight: 32, fontWeight: '700' as const, letterSpacing: -1.4 },
  // .sheet h2
  sheetTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.7 },
  // .headrow h2 · tokens.type.section
  section: { fontSize: 17, lineHeight: 24, fontWeight: '700' as const, letterSpacing: -0.6 },
  cardTitle: { fontSize: 14, fontWeight: '700' as const, letterSpacing: -0.4 },
  body: { fontSize: 14, fontWeight: '500' as const, letterSpacing: -0.4 },
  sub: { fontSize: 13, fontWeight: '500' as const, letterSpacing: -0.4 },
  meta: { fontSize: 12, fontWeight: '600' as const },
  label: { fontSize: 11, fontWeight: '700' as const },
  input: { fontSize: 16, fontWeight: '500' as const },
  button: { fontSize: 15, fontWeight: '700' as const, letterSpacing: -0.5 },
  // 칩·세그먼트·토글 글자 — 선택돼도 크기·굵기는 그대로, 색만 바뀐다
  control: { fontSize: 13, fontWeight: '700' as const, letterSpacing: -0.4 },
  num: { fontVariant: ['tabular-nums'] as 'tabular-nums'[] },
} as const;

/**
 * 선택형 칩 한 벌 (Chip 컴포넌트가 쓴다) — .xchoices button / .sel.
 * 대비(WCAG AA 4.5:1 이상)는 scripts/check-chip-contrast.ts 로 확인한다.
 */
export const chipTones = {
  off: { fill: [k.raised, k.raised], line: k.raised, text: colors.textStrong, sub: colors.textMuted },
  // 선택: 어두운 초록 면 + 민트 글자 + 민트 선
  green: { fill: [k.selected, k.selected], line: k.accent, text: k.accent, sub: colors.textBody },
  gold: { fill: ['#3A2F21', '#3A2F21'], line: k.pending, text: k.pending, sub: colors.textBody },
  offAccent: { sat: colors.saturday, sun: colors.sunday },
} as const;
export type ChipTone = Exclude<keyof typeof chipTones, 'off' | 'offAccent'>;

// 그림자: 웹 box-shadow 대신 (iOS/Android 공통으로 쓰려면 이 객체를 spread)
// 스크롤 위 카드는 그림자 없음 — 깊이는 면 밝기 단계 + 1px 선으로만. 그림자는 떠 있는 패널(floating)만.
export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  // 떠 있는 패널(알림 패널, 더보기 팝오버)
  floating: {
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
} as const;

/** 카드 면 — 그림자 없이, 면보다 한 단계 밝은 1px 가장자리로만 바탕에서 띄운다 */
export const raised = {
  ...shadow.card,
  borderWidth: 1,
  borderColor: colors.cardEdge,
} as const;

export const glass = {
  ...raised,
  backgroundColor: colors.card,
  borderRadius: radius.card,
} as const;
