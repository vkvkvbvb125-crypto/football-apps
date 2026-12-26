// 첫 화면과 소개 6장 (시안 1, 3~8). 처음 여는 사람만 본다. 그림 속 이름·금액은 예시라 화면 낭독에서는 뺀다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Image, PanResponder, ScrollView, StyleSheet, useWindowDimensions, View, type ImageStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ForestSurface } from '../../../components/ForestSurface';
import { BallArt, Glow, useAboveLogo } from '../../../components/Glow';
import { ListRow } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { TeamCrest } from '../../../components/TeamCrest';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { Icon } from '../../../kickday/Icon';
import { KickdayLogo, OPENING_LOGO } from '../../../kickday/KickdayLogo';
import { Kit } from '../../../kickday/Kit';
import { pitchSlots } from '../../../kickday/tokens';
import { reduceMotion } from '../../../lib/motion';
import { colors, font, radius, raised, size } from '../../../theme';
import { ScheduleRow } from '../../attendance/components/ScheduleRow';
import { VoteButtons } from '../../attendance/components/VoteButtons';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import { MatchHero } from '../../home/components/MatchHero';

const PLAYERS = ['김민준', '이서준', '최예준', '강하준', '조현우', '박도윤', '정지우', '윤서진', '한승우', '김범준'];
const TEAM = '킥데이 FC';
const PLACE = '잠실 풋살파크 A구장';
const nothing = () => {};

/** 돌아오는 토요일 밤 8시 — 날짜가 지난 예시를 보이지 않게 */
function nextSaturday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((6 - now.getDay() + 7) % 7 || 7), 20).toISOString();
}

/** 1·2·6장 — 같은 자리의 공 아래에 앱 화면 한 조각 */
const BallWith = ({ children }: { children: ReactNode }) => (
  <View style={styles.withBall}>
    <BallArt height={240} />
    <View style={styles.piece}>{children}</View>
  </View>
);

/** 일정(27)의 경기 줄 */
function ScheduleArt() {
  const match = { match_date: nextSaturday(), match_type: 'internal', location: PLACE, capacity: 10, votes: PLAYERS.slice(0, 9).map((id) => ({ team_member_id: id, status: 'attend' })) } as unknown as MatchWithVotes;
  return <BallWith><ScheduleRow match={match} memberCount={10} myId={PLAYERS[0]} onPress={nothing} /></BallWith>;
}

/** 팀 정보(53)의 문장과 초대 코드 */
const InviteArt = () => (
  <BallWith>
    <View style={styles.invite}>
      <TeamCrest name={TEAM} size={44} />
      <View style={styles.grow}>
        <Text style={styles.codeTeam}>{TEAM}</Text>
        <Text style={styles.codeText}>SAMPLE-01</Text>
      </View>
      <View style={styles.copy}><Icon name="copy" size={20} color={colors.iconTile} /></View>
    </View>
  </BallWith>
);

/** 홈(20)의 다음 경기 카드 그대로 */
const MatchArt = () => (
  <MatchHero iso={nextSaturday()} kind="자체전" place={PLACE} going={9} capacity={10} people={PLAYERS.slice(0, 9).map((name) => ({ id: name, name }))} onPress={nothing}>
    <VoteButtons attendLabel="참석" onVote={nothing} />
  </MatchHero>
);

/** 팀 편성(38)의 코트 */
const PitchArt = () => (
  <View style={styles.pitch}>
    <Image source={require('../../../kickday/assets/futsal-court.png')} accessible={false} resizeMode="stretch" style={styles.court as ImageStyle} />
    {pitchSlots.map(([x, y], i) => (
      <View key={PLAYERS[i]} style={[styles.player, { left: `${x}%`, top: `${y}%` }]}>
        <Kit index={i < 5 ? 0 : 1} text={(i % 5) + 1} size={36} />
        <View style={styles.tag}><Text maxFontSizeMultiplier={1} numberOfLines={1} style={styles.tagText}>{PLAYERS[i]}</Text></View>
      </View>
    ))}
  </View>
);

/** 정산(45)의 금액 카드 — 지갑, 납부 막대 */
const BillArt = () => (
  <ForestSurface kind="bill">
    <Image source={require('../../../kickday/assets/wallet.png')} accessible={false} resizeMode="contain" style={styles.wallet as ImageStyle} />
    <Text style={styles.eyebrow}>{new Date().getMonth() + 1}월 구장비</Text>
    <Text style={styles.money}>150,000원</Text>
    <View style={styles.between}><Text style={styles.cardBody}>참석 인원</Text><Text style={styles.cardTitle}>10명</Text></View>
    <View style={styles.rule} />
    <View style={styles.between}><Text style={styles.cardBody}>한 사람당</Text><Text style={styles.each}>15,000원</Text></View>
    <View style={styles.track}><View style={styles.fill} /></View>
    <View style={styles.between}><Text style={styles.small}>5명 완료 · 전체 10명</Text><Text style={styles.percent}>50%</Text></View>
  </ForestSurface>
);

/** 매주 여는 정기 경기 */
const WeeklyArt = () => <BallWith><ListRow icon="calendar-days" title="매주 토요일 20:00" sub={PLACE} right={<View style={styles.chip}><Text style={styles.chipText}>정기 경기</Text></View>} /></BallWith>;

const PAGES: { head: string; accent: string; sub: string; Art: () => ReactNode }[] = [
  { head: '우리 팀 풋살 일정,', accent: '한눈에.', sub: '경기 일정부터 참석 투표와 정산까지\n킥데이에서 함께 관리해요.', Art: ScheduleArt },
  { head: '코드 하나로', accent: '팀원 초대 끝.', sub: '팀을 만들고 초대 코드를 공유하면\n팀원들이 바로 참여할 수 있어요.', Art: InviteArt },
  { head: '다음 경기는', accent: '언제, 어디서?', sub: '시간과 장소를 한 번에 확인하고\n바로 참석 여부를 알려 주세요.', Art: MatchArt },
  { head: '오늘은', accent: '누구랑 한 팀?', sub: '참석 명단으로 두 팀을 나눠요.\n다시 섞고 싶을 때도 한 번이면 돼요.', Art: PitchArt },
  { head: '구장비는', accent: '얼마씩 낼까요?', sub: '구장비와 인원을 입력하면\n한 사람당 낼 돈이 바로 나와요.', Art: BillArt },
  { head: '우리 팀의', accent: '매주 그 시간.', sub: '이제 우리 팀을 만나러 가요.', Art: WeeklyArt },
];

/** 여섯 장이 함께 쓰는 그림 칸. 높이가 같아 제목과 공이 장마다 같은 자리에 있다.
 *  그림이 칸보다 크면(짧은 화면·큰 글꼴) 통째로 줄인다 — 잘리거나 글을 밀지 않게. 예시라 눌리지 않고 낭독에서 뺀다 */
function Stage({ height, children }: { height: number; children: ReactNode }) {
  const [natural, setNatural] = useState(0);
  return (
    <View style={[styles.stage, { height }]} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View onLayout={(e) => setNatural(e.nativeEvent.layout.height)} style={{ transform: [{ scale: natural > height ? height / natural : 1 }] }}>{children}</View>
    </View>
  );
}

/** 그림 칸 — 코트(가장 큰 그림)가 들어가는 높이. AROUND 는 그 위아래 머리 줄·글·점·버튼의 합 */
const STAGE = 344;
const AROUND = 368;

/** page 0 은 첫 화면(스플래시), 1~6 은 소개 */
export function OnboardingScreen({ onDone, start = 0 }: { onDone: () => void; start?: number }) {
  const [page, setPage] = useState(start);
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const above = useAboveLogo();
  const stage = Math.min(STAGE, Math.max(176, height - top - bottom - AROUND)); // 짧은 화면에서는 그림을 줄여 글과 버튼 자리를 지킨다
  const fade = useRef(new Animated.Value(1)).current;
  const go = (next: number) => {
    if (next < 0) return;
    if (next > PAGES.length) return onDone();
    if (!reduceMotion()) fade.setValue(0);
    setPage(next);
  };
  // 새 장이 붙은 뒤에 나타나게 한다 — 먼저 시작하면 앞 장이 떨어지며 움직임도 멈춘다
  useEffect(() => { Animated.timing(fade, { toValue: 1, duration: reduceMotion() ? 0 : 260, useNativeDriver: true }).start(); }, [page]);
  const turn = useRef(go);
  turn.current = go;
  const now = useRef(page);
  now.current = page;

  // 뒤로 버튼은 앞 장으로. 첫 화면에서는 앱이 닫힌다
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (now.current === 0) return false;
      turn.current(now.current - 1);
      return true;
    });
    return () => sub.remove();
  }, []);
  // 옆으로 밀어 넘기기. 마지막 장에서는 밀어도 끝내지 않는다
  const swipe = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_e, g) => {
      if (Math.abs(g.dx) < 48) return;
      const next = now.current + (g.dx < 0 ? 1 : -1);
      if (next <= PAGES.length) turn.current(next);
    },
  })).current;

  const shown = PAGES[page - 1];
  return (
    <View style={styles.root}>
      <Glow />
      <SafeAreaView style={styles.root} {...swipe.panHandlers}>
        {!shown ? (
          <Animated.View style={[styles.splash, { opacity: fade }]}>
            <View style={[styles.scene, { height: above }]}><BallArt /></View>
            <KickdayLogo size={OPENING_LOGO} />
            <View style={styles.grow} />
            <Pressable onPress={() => go(1)} accessibilityRole="button" style={styles.begin}>
              <Text style={styles.quiet}>시작하기</Text>
              <Icon name="arrow-right" size={16} color={colors.textBody} />
            </Pressable>
          </Animated.View>
        ) : (
          <>
            <View style={styles.head}>
              <Text style={styles.counter} accessibilityLabel={`${PAGES.length}장 가운데 ${page}번째`}>0{page} / 0{PAGES.length}</Text>
              <Pressable onPress={onDone} accessibilityRole="button" style={styles.skip}><Text style={[styles.quiet, styles.linked]}>건너뛰기</Text></Pressable>
            </View>
            <ScrollView key={page} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
              <Animated.View style={{ opacity: fade }}>
                <Stage height={stage}><shown.Art /></Stage>
                <Text accessibilityRole="header" style={styles.title}>{shown.head}{'\n'}<GradientText>{shown.accent}</GradientText></Text>
                <Text style={styles.sub}>{shown.sub}</Text>
              </Animated.View>
            </ScrollView>
            <View style={styles.dots} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {PAGES.map((p, i) => <View key={p.head} style={[styles.dot, i === page - 1 && styles.dotOn]} />)}
            </View>
            <PrimaryButton label={page < PAGES.length ? '다음' : '시작하기'} icon={page < PAGES.length ? undefined : 'arrow-right'} onPress={() => go(page + 1)} style={styles.next} />
          </>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  quiet: { color: colors.textBody, ...font.body, lineHeight: 24 },
  // 1 첫 화면
  splash: { flex: 1, alignItems: 'center', paddingHorizontal: size.inset, paddingBottom: 24 },
  scene: { alignSelf: 'stretch', justifyContent: 'flex-end', paddingBottom: 24 },
  begin: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 16 },
  // 3~8 소개
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 72, paddingHorizontal: size.inset },
  counter: { color: colors.textBody, ...font.meta, ...font.num, lineHeight: 24 },
  linked: { textDecorationLine: 'underline' },
  skip: { alignItems: 'flex-end', justifyContent: 'center' },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: size.inset, paddingBottom: 16 },
  stage: { justifyContent: 'center' },
  title: { marginTop: 24, color: colors.text, ...font.lead, fontSize: 28, lineHeight: 40, textAlign: 'center' },
  sub: { minHeight: 48, marginTop: 8, color: colors.textBody, ...font.body, fontSize: 15, lineHeight: 24, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingVertical: 16 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.modalRaised },
  dotOn: { width: 21, backgroundColor: colors.green },
  next: { marginTop: 8, marginHorizontal: size.inset, marginBottom: 24 },
  // 공 + 조각 (320)
  withBall: { gap: 8 },
  piece: { ...raised, minHeight: 72, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.card, backgroundColor: colors.card },
  invite: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeTeam: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
  codeText: { color: colors.text, ...font.sheetTitle, fontSize: 17, lineHeight: 24 },
  copy: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.heroTop, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: radius.chip, paddingHorizontal: 8, backgroundColor: colors.greenSurface },
  chipText: { color: colors.green, fontSize: 12, lineHeight: 24, fontWeight: '700', letterSpacing: -0.4 },
  // 정산 카드 — 값은 SettlementScreen 의 금액 카드와 같다
  wallet: { position: 'absolute', right: 11, top: 10, width: '23%', height: 78, transform: [{ rotate: '6deg' }] },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  eyebrow: { color: colors.textBody, fontSize: 15, lineHeight: 24, fontWeight: '700', letterSpacing: -0.5 },
  money: { marginTop: 8, marginBottom: 16, color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6, ...font.num },
  cardTitle: { color: colors.text, ...font.cardTitle, fontSize: 15, lineHeight: 24, ...font.num },
  cardBody: { color: colors.textBody, ...font.body, lineHeight: 24 },
  rule: { height: 1, marginVertical: 12, backgroundColor: 'rgba(255,255,255,0.09)' },
  each: { color: colors.green, ...font.sheetTitle, fontSize: 18, lineHeight: 24, ...font.num },
  track: { height: 8, marginTop: 16, marginBottom: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.13)' },
  fill: { width: '50%', height: 8, borderRadius: 4, backgroundColor: colors.green },
  small: { color: colors.textBody, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: -0.4, ...font.num },
  percent: { color: colors.green, fontSize: 14, lineHeight: 24, fontWeight: '700', ...font.num },
  // 팀 편성 — 선수 이름은 TeamBoard 와 같은 값
  pitch: { width: '100%', maxWidth: 480, height: STAGE, alignSelf: 'center' },
  court: { position: 'absolute', width: '100%', height: '100%' },
  player: { position: 'absolute', width: 64, height: 56, marginLeft: -32, marginTop: -28, alignItems: 'center' },
  tag: { minWidth: 44, maxWidth: 64, paddingHorizontal: 4, borderRadius: 7, backgroundColor: '#041815DE', alignItems: 'center' },
  tagText: { color: colors.text, fontSize: 12, lineHeight: 20, fontWeight: '600', letterSpacing: -0.4 },
});
