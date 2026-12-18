// src/theme.ts — 홈 리디자인 디자인 토큰
// Claude Design(리디자인 산출물)에서 쓰인 값을 그대로 옮긴 것. 화면 코드에서
// 하드코딩된 색/크기를 이 파일로 점진적으로 교체해 나가면 됩니다.

export const colors = {
  // 배경
  bgRoot: '#07100D',
  bgScreen: '#0F1512',
  card: '#111A16',
  cardAlt: '#0D1512',
  inputBg: '#0C1310',

  // 테두리
  border: '#1E2A25',
  borderSoft: '#161F1B',
  divider: '#1B2521',

  // 강조
  green: '#4ADE80',
  greenNav: '#35F58A',
  greenTimer: '#50D978',
  greenDeep: '#2F4A3A',
  greenTint: 'rgba(74,222,128,0.10)',
  greenTrack: '#173A28',

  // 텍스트
  text: '#FFFFFF',
  textStrong: '#E7ECE9',
  textBody: '#C9D3CF',
  textMuted: '#8A9490',
  textDim: '#6F7B76',
  textFaint: '#5F6B66',
  placeholder: '#5A625E',

  // 상태
  danger: '#F87171',
  gold: '#D2A34C',
  blue: '#60A5FA',
  neutralFill: '#3A4842',

  // 모달·시트 (공지/투표/장소/시간 선택 등 팝업 계열)
  modal: '#141A17',
  modalRaised: '#1B231F',
  borderModal: '#22302A',
  borderControl: '#26332D',
  borderControlStrong: '#2C3833',
  overlay: 'rgba(0,0,0,0.62)',

  // 반투명 면/틴트
  fillSubtle: 'rgba(255,255,255,0.05)',
  fillMuted: 'rgba(255,255,255,0.06)',
  greenSoft: 'rgba(74,222,128,0.14)',
  goldSoft: 'rgba(210,163,76,0.16)',
  blueSoft: 'rgba(96,165,250,0.14)',

  // 탭바
  tabIdle: '#7C8A85',

  // 초록 계열 면/선 (선택된 칩·세그먼트·히어로)
  greenSurface: '#1B2A22',
  greenLine: '#2A3A32',
  heroTop: '#16281D',
  heroMid: '#0F1B15',
  heroBorder: '#24352B',

  // 보조 글자/선
  textSage: '#8FA69C', // 아바타 이니셜
  textOff: '#4A544F', // 꺼진 토글·마감 슬롯
  neutralLine: '#48584F',
  goldLine: '#6B5426',
  goldText: '#E3C489',
  blueLine: '#2F4560',
  blueText: '#9FC2E8',
  purple: '#C084FC',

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

export const radius = {
  tile: 16,
  card: 18,
  hero: 20,
  button: 14,
  pill: 999,
  chip: 8,
} as const;

export const space = [0, 4, 6, 8, 10, 12, 14, 16, 20, 24] as const;

/** 크기: 터치 영역은 최소 44 (iOS HIG / WCAG 2.5.5) */
export const size = {
  touch: 44,
  control: 48, // 입력칸·주요 버튼 높이
  controlLg: 52, // 화면 하단 주 CTA
  tabBarClearance: 120, // 떠 있는 탭바에 가리지 않도록 스크롤 하단 여백
} as const;

/** 작은 아이콘·글자 버튼의 터치 확장 — 20pt 아이콘 + 12×2 = 44 */
export const touch = {
  slop: { top: 12, bottom: 12, left: 12, right: 12 },
} as const;

export const font = {
  hero: { fontSize: 26, fontWeight: '800' as const, letterSpacing: -0.8 },
  screenTitle: { fontSize: 21, fontWeight: '800' as const, letterSpacing: -0.4 },
  // 모달·바텀시트·스택 화면 헤더 제목 (16~20 혼재하던 것을 하나로)
  sheetTitle: { fontSize: 18, fontWeight: '800' as const, letterSpacing: -0.3 },
  section: { fontSize: 15, fontWeight: '800' as const, letterSpacing: -0.2 },
  cardTitle: { fontSize: 14, fontWeight: '700' as const },
  body: { fontSize: 13, fontWeight: '500' as const },
  meta: { fontSize: 12, fontWeight: '600' as const },
  label: { fontSize: 11, fontWeight: '700' as const },
  num: { fontVariant: ['tabular-nums'] as const },
} as const;

// 그림자: 웹 box-shadow 대신 (iOS/Android 공통으로 쓰려면 이 객체를 spread)
export const shadow = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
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
