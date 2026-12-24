// 첫 화면과 소개 6장 (시안 1, 3~8). 처음 여는 사람만 본다. 그림 속 이름·금액은 예시라 화면 낭독에서는 뺀다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Image, PanResponder, ScrollView, StyleSheet, useWindowDimensions, View, type ImageStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarStack } from '../../../components/Avatar';
import { ForestSurface } from '../../../components/ForestSurface';
import { BallArt, Glow, useAboveLogo } from '../../../components/Glow';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { Icon } from '../../../kickday/Icon';
import { KickdayLogo, OPENING_LOGO } from '../../../kickday/KickdayLogo';
import { Kit } from '../../../kickday/Kit';
import { pitchSlots } from '../../../kickday/tokens';
import { reduceMotion } from '../../../lib/motion';
import { colors, font, size } from '../../../theme';
import { matchWhen } from '../../attendance/utils/matchWhen';

const PLAYERS = ['김민준', '이서준', '최예준', '강하준', '조현우', '박도윤', '정지우', '윤서진', '한승우', '김범준'];

function InviteArt({ scale }: { scale: number }) {
  return (
    <View style={styles.invite}>
      <BallArt height={200 * scale} />
      <View style={styles.code}>
        <View style={styles.grow}>
          <Text style={styles.codeTeam}>킥데이 FC</Text>
          <Text style={styles.codeText}>SAMPLE-01</Text>
        </View>
        <View style={styles.copy}><Icon name="copy" size={20} color={colors.iconTile} /></View>
      </View>
    </View>
  );
}

/** 돌아오는 토요일 — 날짜가 지난 예시를 보이지 않게 */
function MatchArt() {
  const now = new Date();
  const days = (6 - now.getDay() + 7) % 7 || 7;
  const when = matchWhen(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 20).toISOString());
  return (
    <ForestSurface style={styles.card}>
      <View style={styles.between}>
        <View style={styles.stamp}><Text maxFontSizeMultiplier={1.2} style={styles.stampText}>D-{days}</Text></View>
        <Icon name="calendar-days" size={20} color={colors.text} />
      </View>
      <Text style={styles.big}>{when.time}</Text>
      <Text style={styles.cardTitle}>{when.date}</Text>
      <Text style={styles.cardSub}>잠실 풋살파크 A구장</Text>
      <View style={styles.rule} />
      <View style={styles.between}>
        <Text style={styles.cardTitle}>참석 9 / 10명</Text>
        <AvatarStack people={PLAYERS.slice(0, 4).map((name) => ({ id: name, name }))} />
      </View>
    </ForestSurface>
  );
}

function PitchArt({ scale }: { scale: number }) {
  return (
    <View style={[styles.pitch, { height: 344, marginVertical: -172 * (1 - scale), transform: [{ scale }] }]}>
      <Image source={require('../../../kickday/assets/futsal-court.png')} accessible={false} resizeMode="stretch" style={styles.court as ImageStyle} />
      {pitchSlots.map(([x, y], i) => (
        <View key={PLAYERS[i]} style={[styles.player, { left: `${x}%`, top: `${y}%` }]}>
          <Kit index={i < 5 ? 0 : 1} text={(i % 5) + 1} size={36} />
          <View style={styles.tag}><Text maxFontSizeMultiplier={1} numberOfLines={1} style={styles.tagText}>{PLAYERS[i]}</Text></View>
        </View>
      ))}
    </View>
  );
}

const BillArt = () => (
  <ForestSurface style={styles.card}>
    <Text style={styles.eyebrow}>{new Date().getMonth() + 1}월 구장비</Text>
    <Text style={styles.big}>150,000원</Text>
    <View style={styles.between}><Text style={styles.cardBody}>참석 인원</Text><Text style={styles.cardTitle}>10명</Text></View>
    <View style={styles.rule} />
    <View style={styles.between}><Text style={styles.cardBody}>한 사람당</Text><Text style={styles.each}>15,000원</Text></View>
  </ForestSurface>
);

const PAGES: { head: string; accent: string; sub: string; art: (scale: number) => ReactNode }[] = [
  { head: '우리 팀 풋살 일정,', accent: '한눈에.', sub: '경기 일정부터 참석 투표와 정산까지\n킥데이에서 함께 관리해요.', art: (s) => <BallArt height={256 * s} /> },
  { head: '코드 하나로', accent: '팀원 초대 끝.', sub: '팀을 만들고 초대 코드를 공유하면\n팀원들이 바로 참여할 수 있어요.', art: (s) => <InviteArt scale={s} /> },
  { head: '다음 경기는', accent: '언제, 어디서?', sub: '시간과 장소를 한 번에 확인하고\n바로 참석 여부를 알려 주세요.', art: () => <MatchArt /> },
  { head: '오늘은', accent: '누구랑 한 팀?', sub: '참석 명단으로 두 팀을 나눠요.\n다시 섞고 싶을 때도 한 번이면 돼요.', art: (s) => <PitchArt scale={s} /> },
  { head: '구장비는', accent: '얼마씩 낼까요?', sub: '구장비와 인원을 입력하면\n한 사람당 낼 돈이 바로 나와요.', art: () => <BillArt /> },
  { head: '우리 팀의', accent: '매주 그 시간.', sub: '이제 우리 팀을 만나러 가요.', art: (s) => <BallArt height={256 * s} /> },
];

/** page 0 은 첫 화면(스플래시), 1~6 은 소개 */
export function OnboardingScreen({ onDone, start = 0 }: { onDone: () => void; start?: number }) {
  const [page, setPage] = useState(start);
  const { height } = useWindowDimensions();
  const above = useAboveLogo();
  const scale = Math.min(1, Math.max(0.5, (height - 424) / 344)); // 짧은 화면에서는 그림을 줄여 글과 버튼 자리를 지킨다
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
              <Pressable onPress={onDone} accessibilityRole="button" style={styles.skip}><Text style={styles.quiet}>건너뛰기</Text></Pressable>
            </View>
            <ScrollView key={page} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
              <Animated.View style={{ opacity: fade }}>
                <View style={[styles.art, { minHeight: 264 * scale }]} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{shown.art(scale)}</View>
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
  skip: { alignItems: 'flex-end', justifyContent: 'center' },
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: size.inset, paddingBottom: 16 },
  art: { justifyContent: 'center' },
  title: { marginTop: 24, color: colors.text, ...font.lead, fontSize: 28, lineHeight: 40, textAlign: 'center' },
  sub: { marginTop: 8, color: colors.textBody, ...font.body, fontSize: 15, lineHeight: 24, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingVertical: 16 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.modalRaised },
  dotOn: { width: 21, backgroundColor: colors.green },
  next: { marginTop: 8, marginHorizontal: size.inset, marginBottom: 24 },
  // 초대 코드
  invite: { alignItems: 'center' },
  code: { width: '86%', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, borderRadius: 19, backgroundColor: colors.card },
  codeTeam: { color: colors.textBody, ...font.sub, lineHeight: 20 },
  codeText: { color: colors.text, ...font.sheetTitle, fontSize: 18, lineHeight: 24 },
  copy: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.heroTop, alignItems: 'center', justifyContent: 'center' },
  // 일정·정산 카드
  card: { padding: 18 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  stamp: { borderRadius: 8, paddingHorizontal: 8, backgroundColor: colors.green },
  stampText: { color: colors.onGreen, fontSize: 12, lineHeight: 24, fontWeight: '800', ...font.num },
  big: { marginVertical: 8, color: colors.text, fontSize: 34, lineHeight: 48, fontWeight: '800', letterSpacing: -1.5, ...font.num },
  eyebrow: { color: colors.text, ...font.meta, lineHeight: 24 },
  cardTitle: { color: colors.text, ...font.cardTitle, fontSize: 15, lineHeight: 24, ...font.num },
  cardBody: { color: colors.text, ...font.body, lineHeight: 24 },
  cardSub: { color: colors.textBody, ...font.sub, lineHeight: 20 },
  rule: { height: 1, marginVertical: 12, backgroundColor: '#FFFFFF17' },
  each: { color: colors.green, ...font.sheetTitle, fontSize: 18, lineHeight: 24, ...font.num },
  // 팀 편성
  pitch: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  court: { position: 'absolute', width: '100%', height: '100%' },
  player: { position: 'absolute', width: 64, height: 56, marginLeft: -32, marginTop: -28, alignItems: 'center' },
  tag: { paddingHorizontal: 8, borderRadius: 7, backgroundColor: '#041815DE' },
  tagText: { color: colors.text, fontSize: 11, lineHeight: 20, fontWeight: '600', letterSpacing: -0.4 },
});
