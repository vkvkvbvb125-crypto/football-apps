// src/theme.ts — 홈 리디자인 디자인 토큰
// Claude Design(리디자인 산출물)에서 쓰인 값을 그대로 옮긴 것. 화면 코드에서
// 하드코딩된 색/크기를 이 파일로 점진적으로 교체해 나가면 됩니다.

export const colors = {
  // 배경
  bgRoot: '#050D0B',
  bgScreen: '#091411',
  card: '#11211D',
  cardAlt: '#0B1916',
  inputBg: '#081410',
  fieldBg: '#12241D', // 알약형 입력칸 면 — 배경보다 한 단계 밝게
  fieldBgFocus: '#163026',
  fieldLine: '#557A6A', // 입력칸 테두리 — 입력 면·화면 배경 모두와 3:1 이상 (check-chip-contrast)

  // 테두리
  border: '#31473F',
  borderSoft: '#1D322B',
  divider: '#243B33',

  // 강조 — 행성 구(orbRenderer.ts) 셰이더 초록을 그대로 옮긴 값. 민트(#57EE9A) 계열은 쓰지 않는다.
  green: '#6EFF87', // 빛나는 초록 = 구의 점·선 네트워크 vec3(.43,1,.53) — 글자·아이콘·숫자·진행 막대
  greenNav: '#82FF94', // 구 둘레 고리 vec3(.51,1,.58) — 활성 탭
  greenFill: '#6EFF87', // 버튼 면 = 빛나는 초록(홈 TODAY 글자와 같은 색) — 주 버튼·투표·선택 면 바탕. 어두운 면 위 10.47~15.27:1
  onGreen: '#050D0B', // greenFill 위 글자 = bgRoot — 15.27:1 (흰 글자는 1.29:1이라 안 씀)
  greenDeep: '#0F4F17', // 구 그늘 vec3(.06,.31,.09) — 초록 테두리
  greenTint: 'rgba(110,255,135,0.10)',
  greenTrack: '#042B12', // 구 어두운 면 vec3(.015,.17,.072) — 진행 막대 바탕

  // 텍스트
  text: '#FFFFFF',
  textStrong: '#E7ECE9',
  textBody: '#C9D3CF',
  textMuted: '#A6BDB4',
  textDim: '#95ACA2',
  textFaint: '#8FA69D',
  placeholder: '#899F95',

  // 노란 글씨 강조 (CEO 지시 2026-12-24) — 글자에만. 행동 유도 링크·주의/남은 일·마감·금액 강조.
  // 면·버튼·테두리·아이콘 타일에는 쓰지 않는다. 어두운 초록 면 모두 4.5:1 이상 (check-chip-contrast): card 10.89 · heroTop 7.10
  yellow: '#FFC94D',

  // 상태
  danger: '#F87171',
  gold: '#D2A34C',
  blue: '#60A5FA',
  neutralFill: '#3A4842',

  // 모달·시트 (공지/투표/장소/시간 선택 등 팝업 계열)
  modal: '#10201B',
  modalRaised: '#1C332B',
  borderModal: '#314A40',
  borderControl: '#395549',
  borderControlStrong: '#456456',
  overlay: 'rgba(0,0,0,0.62)',

  // 반투명 면/틴트
  fillSubtle: 'rgba(255,255,255,0.05)',
  fillMuted: 'rgba(255,255,255,0.06)',
  greenSoft: 'rgba(110,255,135,0.14)',
  goldSoft: 'rgba(210,163,76,0.16)',
  blueSoft: 'rgba(96,165,250,0.14)',

  // 탭바
  tabIdle: '#9AB2A8',

  // 초록 계열 면/선 (선택된 칩·세그먼트·히어로)
  greenSurface: '#173D2C',
  greenLine: '#345B48',
  heroTop: '#174530',
  heroMid: '#10291F',
  heroBorder: '#417C5B',

  // 보조 글자/선
  textSage: '#8FA69C', // 아바타 이니셜
  textOff: '#8DA69A', // 꺼진 토글·마감 슬롯
  neutralLine: '#48584F',
  goldLine: '#6B5426',
  goldText: '#E3C489',
  blueLine: '#2F4560',
  blueText: '#9FC2E8',
  purple: '#C084FC',

  // v8 보조 색 — 아이콘 타일·포지션 칩·상태 배지에만 쓴다 (면·배경에 쓰지 않음)
  amber: '#F5B544',
  red: '#FF7A7A',

  // 달력 주말 — 토 파랑·일 빨강. 화면 배경·카드·비선택 칩 면 모두 4.5:1 이상 (check-chip-contrast)
  saturday: '#6FA8FF',
  sunday: '#FF7A7A',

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

/**
 * 아이콘 색 (CEO 지시 2026-12-24) — 같은 종류 아이콘은 앱 어디서나 같은 색. 팔레트 안의 두 색만: 노랑(돈·알림·공지) / 초록(사람·투표·만들기·설정·위치·경기).
 * 글리프는 fg, 아이콘 상자 면은 같은 색 0.12, 테두리 0.28. 상자 위 글리프 대비는 check-chip-contrast 가 3:1 이상(WCAG 1.4.11)인지 본다.
 */
function iconTone(fg: string) {
  return { fg, bg: alpha(fg, 0.12), line: alpha(fg, 0.28) } as const;
}
const iconYellow = iconTone(colors.yellow);
const iconGreen = iconTone(colors.green);
export const iconTones = {
  notice: iconYellow, // megaphone — 공지
  money: iconYellow, // wallet·calculator — 회비·정산
  alert: iconYellow, // notifications(종) — 알림·독촉
  poll: iconGreen, // stats-chart — 투표
  people: iconGreen, // people — 멤버·명단·팀 설정
  add: iconGreen, // add·add-circle — 만들기·작성
  settings: iconGreen, // settings — 설정
  location: iconGreen, // location — 위치
  match: iconGreen, // football — 경기
  check: iconGreen, // checkmark-done — 입금 확인
} as const;
export type IconKind = keyof typeof iconTones;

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

/** 팀원 아바타 색 — 같은 사람은 어느 화면에서나 같은 색 */
// DESIGN.md: 아바타는 핫핑크·라벤더·탠저린 없이 초록 계열 + 중립 두 벌만 (이니셜 글자 색)
export const avatarPalette = ['#6EFF87', '#A6BDB4', '#D6FFAE', '#C9D3CF'] as const;
export function avatarColor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return avatarPalette[h % avatarPalette.length];
}

/** 그라데이션 — 배경은 은은하게, 히어로·배너만 딥그린 */
export const gradients = {
  screen: ['#0B2119', '#050D0B', '#000000'],
  // DESIGN.md: 카드에 그라데이션 금지 — 히어로·배너도 평평한 면(세 칸 같은 색)
  hero: ['#11211D', '#11211D', '#11211D'],
  banner: ['#11211D', '#11211D', '#11211D'],
  title: ['#EDFFCE', '#6EFF87', '#3BFF47'], // 구 빛 중심 → 선 → 점 빛
} as const;

// DESIGN.md 모서리 단계: 6(배지) · 12(버튼·컨트롤) · 16(카드) · 20(히어로) · 999(아바타·탭바 공만)
export const radius = {
  tile: 12,
  card: 16,
  hero: 20,
  button: 12,
  pill: 999,
  chip: 6,
  tabBar: 12,
  control: 12, // 칩·세그먼트·프리셋 (선택형 컨트롤 한 벌)
} as const;

/** 간격은 8dp 격자로만 (정렬 규칙 1) — 여백·간격·마진은 이 값들 중 하나. 칩·배지 안쪽의 4 이하 미세 여백만 예외(docs/screens-20/alignment.md) */
export const space = { s: 8, m: 16, l: 24, xl: 32, xxl: 40, screen: 24 } as const;

/** 크기: 터치 영역은 최소 44 (iOS HIG / WCAG 2.5.5) */
export const size = {
  touch: 44,
  control: 48, // 입력칸·주요 버튼 높이
  controlLg: 52, // 화면 하단 주 CTA
  tabBarClearance: 144, // 탭바 윗변(아래 여백 최대 34 안전영역 + 바 62 = 96)보다 48 위에서(8dp 격자) 스크롤이 끝나게 — 마지막 항목·버튼이 바·아래 흐림에 안 가림
} as const;

/**
 * 글자 단계 (Pretendard) — 같은 역할은 앱 어디서나 같은 크기·굵기. 굵기 체계: 제목·핵심 숫자 700 / 본문 500 / 보조 400.
 * 자간: 큰 글자일수록 살짝 좁게(-0.1 ~ -0.8), 본문·보조는 0. 행간: 제목 1.2~1.3배, 본문 1.45배(읽기 편하게).
 * 숫자는 Text 래퍼(nativeText)가 앱 전체에 고정폭(tabular-nums)을 깐다. 큰 숫자(시각·인원·금액·스코어)는 화면별 크기 + 700 + 크기의 -4% 자간.
 * 줄 높이를 정하지 않은 단계(meta·label·control)는 칩·배지 높이를 바꾸지 않으려고 일부러 비워 둔다.
 */
export const font = {
  // 앱 이름 워드마크 (로그인)
  brand: { fontSize: 40, fontWeight: '700' as const, letterSpacing: -1 },
  hero: { fontSize: 26, lineHeight: 32, fontWeight: '700' as const, letterSpacing: -0.8 }, // 탭 화면 제목·팀 이름
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const, letterSpacing: -0.6 }, // 경기 날짜·결과·큰 섹션
  screenTitle: { fontSize: 21, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.5 }, // 지금 할 일 제목
  // 모달·바텀시트·스택 화면 헤더 제목, 화면 안 섹션 제목(20)
  sheetTitle: { fontSize: 20, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.4 },
  section: { fontSize: 17, lineHeight: 24, fontWeight: '700' as const, letterSpacing: -0.3 }, // 카드 안 섹션 제목
  itemTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const, letterSpacing: -0.3 }, // 홈 목록·카드 제목
  rowTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700' as const, letterSpacing: -0.2 }, // 설정·멤버·순위 행 제목
  cardTitle: { fontSize: 14, lineHeight: 20, fontWeight: '700' as const, letterSpacing: -0.1 }, // 작은 제목·보조 버튼 글자
  body: { fontSize: 14, lineHeight: 20, fontWeight: '500' as const }, // 본문
  link: { fontSize: 13, fontWeight: '600' as const }, // 전체보기 같은 글자 링크
  meta: { fontSize: 12, fontWeight: '400' as const }, // 보조 정보 — 가볍게
  overline: { fontSize: 12, fontWeight: '600' as const }, // 입력칸 이름·작은 소제목·묶음 라벨
  label: { fontSize: 11, fontWeight: '600' as const }, // 배지·작은 라벨
  // 입력칸 글자
  input: { fontSize: 15, fontWeight: '500' as const },
  // 주 버튼(PrimaryButton) 글자
  button: { fontSize: 16, fontWeight: '700' as const, letterSpacing: -0.2 },
  // 칩·세그먼트·토글 글자 — 선택돼도 크기·굵기는 그대로, 색만 바뀐다
  control: { fontSize: 13, fontWeight: '700' as const, letterSpacing: -0.1 },
  num: { fontVariant: ['tabular-nums'] as const },
} as const;

/**
 * 선택형 칩 한 벌 (Chip 컴포넌트가 쓴다).
 * 비선택: 시트·모달 면(#10201B~#11211D)보다 한 단계 밝은 초록 회색 그라데이션 — 묻히지 않되 은은하게.
 * 선택: 톤 색을 위가 밝은 그라데이션으로 채우고 글자는 어두운 색 — 한눈에 켜진 게 보인다.
 * 대비(WCAG AA 4.5:1 이상)는 scripts/check-chip-contrast.ts 로 확인한다.
 */
export const chipTones = {
  // DESIGN.md: 그라데이션 없음 — 위아래 같은 색으로 평평하게
  off: { fill: ['#1C322A', '#1C322A'], line: '#3E5F51', text: colors.textStrong, sub: colors.textMuted },
  // 선택: 빛나는 초록 면 + 어두운 글자 (비선택 면과 10.60:1)
  green: { fill: [colors.greenFill, colors.greenFill], line: colors.green, text: colors.onGreen, sub: colors.onGreen },
  gold: { fill: ['#F2D08C', '#D9AA52'], line: '#F6DCA6', text: colors.bgRoot, sub: '#4A3712' },
  // 비선택 칩에서 쓰는 강조 글자 색 (토·일 요일) — 비선택 면에서도 4.5:1 이상
  offAccent: { sat: colors.saturday, sun: colors.sunday },
} as const;
export type ChipTone = Exclude<keyof typeof chipTones, 'off' | 'offAccent'>;

// 그림자: 웹 box-shadow 대신 (iOS/Android 공통으로 쓰려면 이 객체를 spread)
// DESIGN.md: 스크롤 위 카드는 그림자 없음 — 깊이는 면 밝기 단계 + 1px 선으로만. 그림자는 떠 있는 패널(floating)만.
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

/** 떠 있는 카드: 그림자 + 윗변 하이라이트 */
export const raised = {
  ...shadow.card,
  borderWidth: 1,
  borderColor: colors.borderSoft,
  borderTopColor: alpha(colors.text, 0.08),
} as const;

/** Scrollable surfaces let the screen glow through. Modal backplates stay opaque. */
export const glass = {
  ...shadow.card,
  backgroundColor: alpha(colors.card, 0.78),
  borderWidth: 1,
  borderColor: colors.borderSoft,
  borderTopColor: alpha(colors.text, 0.08), // 윗변만 아주 옅게 밝힌다 (초록 선 대신)
  borderRadius: radius.card,
} as const;
