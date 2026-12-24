// React Native uses density-independent layout units.
export const color = {
  bg: '#0E1113', card: '#1B2024', raised: '#292F33', border: '#303739',
  text: '#F7FAF9', secondary: '#AEB9B5', accent: '#45F5A5', onAccent: '#062517',
  forest: '#123D30', selected: '#193C30', teamB: '#9FCDF4', tab: '#131719',
  pending: '#FFC373', danger: '#FF9696', disabled: '#56635E'
} as const
// 원본은 inset 18 · buttonHeight 50 — 앱 간격 기준(8의 배수)에 맞춰 16 · 48 로 썼다. 눈에 띄는 차이 없음.
export const layout = {inset:16, cardRadius:19, controlRadius:15, minTarget:44,
  buttonHeight:48, gaps:[8,12,16,24]} as const
export const type = {
  time: {fontSize:52, lineHeight:58, fontWeight:'800', letterSpacing:-2.5},
  title: {fontSize:23, lineHeight:31, fontWeight:'700'},
  section: {fontSize:17, lineHeight:24, fontWeight:'700'},
  body: {fontSize:14, lineHeight:21, fontWeight:'500'},
  label: {fontSize:12, lineHeight:17, fontWeight:'600'}
} as const
export const tabs=['홈','경기','팀','정산','내 정보'] as const
export type KickTab=typeof tabs[number]
export const responses=['참석','보류','불참'] as const
export type Vote=typeof responses[number] | null
export const pitchSlots = [
  [50,15],[25,25],[75,25],[37,38],[63,38],
  [37,61],[63,61],[25,73],[75,73],[50,83]
] as const
