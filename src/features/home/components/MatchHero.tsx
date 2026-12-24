// 홈의 다음 경기 카드(시안 20 .hero). 소개 3번째 장도 같은 카드를 보여 준다 — 아래 투표 버튼은 쓰는 쪽이 children 으로 넣는다.
import type { ReactNode } from 'react';
import { Image, StyleSheet, View, useWindowDimensions, type ImageStyle } from 'react-native';
import { AvatarStack } from '../../../components/Avatar';
import { ForestSurface } from '../../../components/ForestSurface';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { landing, useHandoff } from '../../../lib/handoff';
import { alpha, colors, font } from '../../../theme';
import { daysUntil, matchWhen } from '../../attendance/utils/matchWhen';

const art = { ball: require('../../../kickday/assets/ball.png'), venue: require('../../../kickday/assets/venue.png') };

export function ddayLabel(iso: string) {
  const d = daysUntil(iso);
  return d === 0 ? 'TODAY' : d > 0 ? `D-${d}` : `D+${-d}`;
}

interface Props {
  home?: boolean;
  iso: string;
  /** 자체전 / 대외전 vs 상대 */
  kind: string;
  place: string;
  rain?: string | null;
  going: number;
  capacity: number;
  /** 참석 수 옆 짧은 투표 안내 */
  note?: string;
  people: { id: string; name: string }[];
  onPress: () => void;
  /** 있으면 공 대신 코트를 보이고 누르면 연다 */
  onVenue?: () => void;
  children: ReactNode;
}

export function MatchHero({ home = false, iso, kind, place, rain, going, capacity, note, people, onPress, onVenue, children }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const styles = home ? homeStyles : baseStyles;
  // 시안의 시각 글자는 화면 폭을 따라 커진다 (theme.css clamp(45px, 폭 15%, 58px)). 52 = 360 폭에서 시안 PNG 와 같은 높이가 되는 크기
  // 시각이 확대돼도 공과 겹치지 않게 카드 폭 안에 맞춘다.
  const timeScale = Math.min(1.2, Math.max(1, fontScale));
  const timeSize = home
    ? Math.round(Math.min(64, width * 0.164) / timeScale)
    : Math.min(56, Math.max(45, (width * 52) / 360));
  const when = matchWhen(iso);
  const awaited = useHandoff((s) => s.landing); // 로그인 화면의 공이 이 자리로 오는 중 — 닿을 때까지 공이 둘로 보이지 않게
  return (
    <ForestSurface kind="hero" style={home && homeStyles.surface}>
      {onVenue ? (
        <Pressable onPress={onVenue} accessibilityRole="button" accessibilityLabel="구장 정보 보기" style={styles.venueBtn}>
          <Image source={art.venue} accessible={false} resizeMode="contain" style={styles.venueArt as ImageStyle} />
          <View style={styles.venueLabel}>
            <Text style={styles.venueText}>구장 정보</Text>
            <Icon name="chevron-right" size={14} color={colors.text} />
          </View>
        </Pressable>
      ) : (
        <View ref={landing} collapsable={false} pointerEvents="none" style={[styles.ball, awaited && styles.awaited]}><Image source={art.ball} accessible={false} resizeMode="contain" style={styles.fill as ImageStyle} /></View>
      )}
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint="경기 상세 열기" scaleOnPress={false} style={styles.heroTap}>
        <View style={styles.topRow}>
          <View style={styles.dday}><Text style={styles.ddayText}>{ddayLabel(iso)}</Text></View>
          <Text style={styles.date}>{when.date}</Text>
          <Text style={styles.kind}>{kind}</Text>
        </View>
        <Text style={[styles.time, { fontSize: timeSize, lineHeight: Math.round(timeSize * 1.08), letterSpacing: timeSize * (home ? -0.06 : -0.09) }]} maxFontSizeMultiplier={1.2}>{when.time}</Text>
        <View style={styles.whereRow}>
          <View style={styles.pin}><Icon name="map-pin" size={16} color={colors.text} /></View>
          <Text style={styles.where}>{place}</Text>
        </View>
        {rain && <Text style={styles.rain} maxFontSizeMultiplier={1.3}>{rain}</Text>}
      </Pressable>
      <View style={styles.divider} />
      <View style={styles.attRow}>
        <View style={styles.attCounts} accessible accessibilityLiveRegion="polite" accessibilityLabel={`참석 ${going}명, 정원 ${capacity}명${note ? `, 투표 ${note.replace('투표 ', '')}` : ''}`}>
          <Text style={styles.attLabel}>참석</Text>
          <Text style={styles.attCount}>{going}<Text style={styles.attTotal}> / {capacity}명{note ? ` · ${note}` : ''}</Text></Text>
        </View>
        <AvatarStack people={people} max={note && width < 350 ? 2 : 4} />
      </View>
      {children}
    </ForestSurface>
  );
}

const baseStyles = StyleSheet.create({
  // 경기 카드 — 공은 카드 모서리에 붙는다(.proball 47% · 최대 158)
  ball: { position: 'absolute', right: 0, top: 0, width: '47%', maxWidth: 158, aspectRatio: 156 / 136 },
  awaited: { opacity: 0 },
  fill: { width: '100%', height: '100%' },
  venueBtn: { position: 'absolute', top: 20, right: 8, width: '42%', height: 112, zIndex: 1, alignItems: 'center', justifyContent: 'center' },
  venueArt: { width: '98%', height: 80, transform: [{ rotate: '-6deg' }] },
  venueLabel: { flexDirection: 'row', alignItems: 'center' },
  venueText: { color: colors.text, fontSize: 12, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4 },
  heroTap: { alignSelf: 'stretch', paddingBottom: 12 },
  // 긴 상대 팀 이름은 공·코트와 겹치지 않게 다음 줄로
  topRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, minHeight: 24, maxWidth: '64%' },
  dday: { backgroundColor: colors.green, borderRadius: 8, paddingHorizontal: 6 },
  // 날짜(14)와 크기가 달라 밑선을 1 내려 맞춘다
  ddayText: { top: 1, color: colors.onGreen, fontSize: 12, lineHeight: 24, fontWeight: '800', ...font.num },
  date: { color: colors.text, fontSize: 14, lineHeight: 24, fontWeight: '700', letterSpacing: -0.6, ...font.num },
  kind: { top: 1, color: colors.textBody, fontSize: 12, lineHeight: 24, fontWeight: '500', letterSpacing: -0.4 },
  time: { color: colors.text, fontWeight: '800', marginTop: 10, paddingRight: 8, /* 좁힌 자간만큼 끝 글자가 잘리지 않게 */ transform: [{ translateX: -2 }, { skewX: '-5deg' }], alignSelf: 'flex-start', ...font.num },
  pin: { height: 24, justifyContent: 'center' },
  whereRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minHeight: 24, maxWidth: '58%', marginTop: 3 },
  where: { color: colors.textBody, fontSize: 13, lineHeight: 24, fontWeight: '500', letterSpacing: -0.6, flexShrink: 1 },
  // 공·코트 아래 빈 곳. 늦게 와도 아래 투표 버튼을 밀지 않게 자리를 차지하지 않는다
  rain: { position: 'absolute', right: 0, bottom: 2, maxWidth: '42%', textAlign: 'right', color: colors.textBody, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: -0.4, ...font.num },
  divider: { height: 1, backgroundColor: '#ffffff1b' },
  attRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 51 },
  attCounts: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  attLabel: { color: colors.text, fontSize: 14, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  attCount: { color: colors.green, fontSize: 18, lineHeight: 32, fontWeight: '800', ...font.num },
  attTotal: { color: colors.textBody, fontSize: 13, fontWeight: '500', ...font.num },
});

// 소개 화면은 원래 비율을 유지하고 홈에만 아래 값을 적용한다.
const homeStyles = StyleSheet.create({
  ...baseStyles,
  surface: { borderColor: alpha(colors.green, 0.3), paddingBottom: 16 },
  ball: { ...baseStyles.ball, right: -4, width: '48%', maxWidth: 168 },
  heroTap: { ...baseStyles.heroTap, marginLeft: -8, paddingLeft: 8, paddingBottom: 16 },
  topRow: { ...baseStyles.topRow, columnGap: 8 },
  kind: { ...baseStyles.kind, color: colors.textMuted },
  time: { ...baseStyles.time, marginTop: 8 },
  whereRow: { ...baseStyles.whereRow, marginTop: 4 },
  where: { ...baseStyles.where, color: colors.text, fontSize: 14, fontWeight: '600', letterSpacing: -0.4 },
  rain: { ...baseStyles.rain, bottom: 4 },
  divider: { ...baseStyles.divider, backgroundColor: colors.heroBorder },
  attRow: { ...baseStyles.attRow, minHeight: 48 },
  attCounts: { ...baseStyles.attCounts, gap: 8, flexShrink: 1 },
  attCount: { ...baseStyles.attCount, flexShrink: 1, fontSize: 20 },
});
