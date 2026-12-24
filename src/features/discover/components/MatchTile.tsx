// 야간 구장 사진이 깔린 경기 카드(.mtile) — 공개 경기와 우리 팀 경기가 같은 모양을 쓴다. 상세 머리(.matchhero)의 사진도 여기 있다.
import { useId, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ImageStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { colors, font, size } from '../../../theme';
import { matchWhen } from '../../attendance/utils/matchWhen';
import type { Ticket } from '../openMatch';

/** 웹은 뒤에 숨은 화면의 같은 이름을 먼저 찾아 그라데이션이 사라진다 — 카드마다 다른 이름 */
const useSvgId = () => useId().replace(/[^a-zA-Z0-9]/g, '');

const ground = require('../../../kickday/assets/ground.png'); // 가로 2 : 세로 1
const HERO = '#103425';

export function TicketTag({ label, on }: Ticket) {
  return <View style={[styles.ticket, !on && styles.ticketOff]}><Text style={[styles.ticketText, !on && styles.ticketTextOff]}>{label}</Text></View>;
}
export function Tag({ label, mint }: { label: string; mint?: boolean }) {
  return <View style={[styles.tag, mint && styles.tagMint]}><Text style={[styles.tagText, mint && styles.tagTextMint]}>{label}</Text></View>;
}

export function LikeButton({ liked, name, onPress }: { liked: boolean; name: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" aria-pressed={liked} accessibilityState={{ selected: liked }} accessibilityLabel={`${liked ? '관심 해제' : '관심 등록'}, ${name}`} style={styles.like}>
      <Icon name="heart" size={21} color={liked ? colors.green : colors.text} fill={liked ? colors.green : 'none'} />
    </Pressable>
  );
}

interface TileProps {
  start: string;
  place: string;
  ticket: Ticket;
  tag: string;
  count: number;
  capacity: number;
  /** 낭독기에 더 읽어 줄 것 (경기 이름 등) */
  name: string;
  onPress: () => void;
  /** 오른쪽 위 하트 */
  corner?: ReactNode;
}

export function MatchTile({ start, place, ticket, tag, count, capacity, name, onPress, corner }: TileProps) {
  const when = matchWhen(start);
  const id = useSvgId();
  return (
    <View style={styles.tile}>
      <View style={styles.night} pointerEvents="none"><View style={styles.nightImage}><Image source={ground} accessible={false} resizeMode="cover" style={styles.fill as ImageStyle} /></View></View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.45" stopColor={colors.heroTop} stopOpacity="1" />
            <Stop offset="0.62" stopColor={colors.heroTop} stopOpacity="0.7" />
            <Stop offset="0.86" stopColor={colors.heroTop} stopOpacity="0.1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <Pressable onPress={onPress} scaleOnPress={false} accessibilityRole="button" accessibilityLabel={`${name}, ${ticket.label}, ${when.date} ${when.time}, ${place}, ${tag}, 정원 ${capacity}명 가운데 ${count}명`} style={styles.body}>
        <TicketTag {...ticket} />
        <Text style={styles.when}>{when.date} {when.time}</Text>
        <Place text={place} />
        <View style={styles.foot}>
          <View style={styles.shrink}><Tag label={tag} /></View>
          <View style={styles.people}><Icon name="user-round" size={15} color={colors.text} /><Text style={styles.small}>{count}/{capacity}</Text></View>
        </View>
      </Pressable>
      {corner && <View style={styles.corner}>{corner}</View>}
    </View>
  );
}

export function Place({ text }: { text: string }) {
  return (
    <View style={styles.place}>
      <View style={styles.pin}><Icon name="map-pin" size={15} color={colors.text} /></View>
      <Text style={[styles.small, styles.shrink]}>{text}</Text>
    </View>
  );
}

/** 상세 머리 카드 — 위쪽 80%가 구장 사진이고 아래로 갈수록 카드 색 */
export function MatchHero({ start, title, place, ticket, tags }: { start: string; title: string; place: string; ticket: Ticket; tags: string[] }) {
  const when = matchWhen(start);
  const id = useSvgId();
  return (
    <View style={styles.hero}>
      <View style={styles.heroNight} pointerEvents="none">
        <Image source={ground} accessible={false} resizeMode="cover" style={styles.fill as ImageStyle} />
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs><LinearGradient id={id} x1="0" y1="1" x2="0" y2="0"><Stop offset="0.02" stopColor={HERO} stopOpacity="1" /><Stop offset="0.72" stopColor={HERO} stopOpacity="0" /></LinearGradient></Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </View>
      <View style={styles.heroTop}><TicketTag {...ticket} /><Text style={styles.heroWhen}>{when.date} {when.time}</Text></View>
      <Text accessibilityRole="header" style={styles.heroTitle}>{title}</Text>
      <Place text={place} />
      <View style={styles.tags}>{tags.map((t) => <Tag key={t} label={t} />)}</View>
    </View>
  );
}

const edge = { borderWidth: 1, borderColor: '#8CEFC316' } as const; // .mtile 안쪽 선
const styles = StyleSheet.create({
  tile: { ...edge, overflow: 'hidden', borderRadius: 16, backgroundColor: colors.heroTop, marginBottom: 12 },
  night: { position: 'absolute', top: 0, right: 0, bottom: 0, width: '55%', overflow: 'hidden' },
  nightImage: { position: 'absolute', top: 0, right: -20, height: '100%', aspectRatio: 2, minWidth: '112%', opacity: 0.81 },
  fill: { width: '100%', height: '100%' },
  body: { minHeight: 126, paddingVertical: 12, paddingHorizontal: 14 },
  ticket: { alignSelf: 'flex-start', maxWidth: '80%', borderRadius: 7, paddingHorizontal: 8, backgroundColor: colors.green },
  ticketOff: { backgroundColor: colors.neutralFill },
  ticketText: { color: colors.onGreen, fontSize: 12, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  ticketTextOff: { color: colors.text },
  when: { marginTop: 4, color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.8, ...font.num },
  place: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  pin: { height: 24, justifyContent: 'center' },
  small: { color: colors.text, ...font.sub, ...font.num, lineHeight: 24 },
  shrink: { flexShrink: 1, minWidth: 0 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  people: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tag: { borderRadius: 7, paddingHorizontal: 8, backgroundColor: '#FFFFFF1C' },
  tagText: { color: colors.text, fontSize: 12, lineHeight: 24, fontWeight: '700', letterSpacing: -0.4 },
  tagMint: { backgroundColor: '#194233' },
  tagTextMint: { color: colors.iconTile },
  like: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', top: 2, right: 2 },
  hero: { ...edge, overflow: 'hidden', borderRadius: 16, backgroundColor: HERO, paddingTop: 108, paddingHorizontal: 14, paddingBottom: 16 },
  heroNight: { position: 'absolute', top: 0, left: 0, right: 0, height: 190 },
  heroTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  heroWhen: { color: colors.text, fontSize: 13, lineHeight: 24, fontWeight: '700', letterSpacing: -0.4, ...font.num },
  heroTitle: { marginVertical: 4, color: colors.text, fontSize: 21, lineHeight: 28, fontWeight: '800', letterSpacing: -0.8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8, marginTop: 8 },
});
