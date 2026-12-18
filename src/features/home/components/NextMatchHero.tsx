// src/features/home/components/NextMatchHero.tsx — 홈 히어로: D-day·참석 링 / 총무 독촉·명단·경기추가 / 멤버 투표
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '../../../components/nativeText';
import { colors, radius } from '../../../theme';
import { ddayLabel } from '../../../lib/format';
import type { MatchWithVotes } from '../../attendance/services/attendanceService';
import type { AttendanceStatus } from '../../../types/database';

const RING_SIZE = 82;
const RING_STROKE = 6;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_C = 2 * Math.PI * RING_R;

const VOTE_OPTIONS: { status: AttendanceStatus; label: string }[] = [
  { status: 'attend', label: '참석' },
  { status: 'absent', label: '불참' },
  { status: 'undecided', label: '미정' },
];

interface Props {
  match: MatchWithVotes;
  weatherText: string | null;
  attend: number;
  capacity: number;
  /** 0~1 */
  pct: number;
  pending: number;
  isAdmin: boolean;
  myVote: AttendanceStatus | null;
  remindState: 'idle' | 'sent' | 'failed';
  onRemind: () => void;
  onOpenRoster: () => void;
  onCreateMatch: () => void;
  onVote: (status: AttendanceStatus) => void;
}

export function NextMatchHero({
  match,
  weatherText,
  attend,
  capacity,
  pct,
  pending,
  isAdmin,
  myVote,
  remindState,
  onRemind,
  onOpenRoster,
  onCreateMatch,
  onVote,
}: Props) {
  const voteHint =
    myVote === 'attend'
      ? '참석으로 투표했어요 · 언제든 변경 가능'
      : myVote === 'absent'
        ? '불참으로 투표했어요'
        : myVote === 'undecided'
          ? '미정으로 표시했어요'
          : '아직 투표하지 않았어요';

  return (
    <LinearGradient
      colors={['#16281D', '#0F1B15', '#0D1512']}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.hero}
    >
      <Image source={require('../../../../assets/축구공.png')} style={styles.heroBall} resizeMode="contain" />

      <View style={styles.heroTopRow}>
        <View style={styles.ddayBadge}>
          <Text style={styles.ddayText}>{ddayLabel(match.match_date)}</Text>
        </View>
        <Text style={styles.heroLabel}>다음 경기</Text>
        <View style={styles.spacer} />
        {!!weatherText && (
          <View style={styles.weatherChip}>
            <Text style={styles.weatherText} numberOfLines={1}>{weatherText}</Text>
          </View>
        )}
      </View>

      <View style={styles.heroMain}>
        <View style={styles.heroMainLeft}>
          <Text style={styles.heroTime}>
            {new Date(match.match_date).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}
          </Text>
          <Text style={styles.heroDate}>
            {new Date(match.match_date).toLocaleDateString('ko-KR', {
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          </Text>
          <View style={styles.heroPlaceRow}>
            <Ionicons name="location-outline" size={12} color={colors.textMuted} />
            <Text style={styles.heroPlace} numberOfLines={1}>
              {match.location ?? '장소 미정'}
            </Text>
          </View>
        </View>

        <View style={styles.ring}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_R} stroke="#1E3427" strokeWidth={RING_STROKE} fill="none" />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_R}
              stroke={colors.green}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={`${RING_C} ${RING_C}`}
              strokeDashoffset={RING_C * (1 - pct)}
              fill="none"
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter}>
            <Text style={styles.ringNum}>{attend}</Text>
            <Text style={styles.ringDen}>/ {capacity}명</Text>
          </View>
        </View>
      </View>

      {isAdmin ? (
        <View style={styles.heroFooter}>
          <View style={styles.heroFooterRow}>
            <Text style={styles.heroFooterMeta}>
              미투표 {pending}명
              {match.vote_deadline ? ` · 투표 마감 ${ddayLabel(match.vote_deadline)}` : ''}
            </Text>
            <Text style={styles.heroFooterPct}>{Math.round(pct * 100)}% 모집</Text>
          </View>
          <View style={styles.heroActionRow}>
            <Pressable
              disabled={pending === 0}
              style={({ pressed }) => [styles.primaryButton, pending === 0 && { opacity: 0.4 }, pressed && styles.pressed]}
              onPress={onRemind}
            >
              <Text style={styles.primaryButtonText}>{remindState === 'sent' ? '알림을 보냈어요' : remindState === 'failed' ? '전송 실패 · 다시 시도' : '독촉 알림 보내기'}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              onPress={onOpenRoster}
              accessibilityRole="button"
              accessibilityLabel="참석 명단 보기"
            >
              <Ionicons name="people-outline" size={19} color={colors.textStrong} />
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              onPress={onCreateMatch}
              accessibilityRole="button"
              accessibilityLabel="경기 만들기"
            >
              <Ionicons name="add" size={20} color={colors.textStrong} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.heroFooter}>
          <Text style={styles.heroFooterMeta}>{voteHint}</Text>
          <View style={styles.voteRow}>
            {VOTE_OPTIONS.map((opt) => {
              const on = myVote === opt.status;
              return (
                <Pressable
                  key={opt.status}
                  onPress={() => onVote(opt.status)}
                  style={({ pressed }) => [
                    styles.votePill,
                    on && opt.status === 'attend' && styles.votePillAttend,
                    on && opt.status === 'absent' && styles.votePillAbsent,
                    on && opt.status === 'undecided' && styles.votePillUndecided,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.votePillText,
                      on && opt.status === 'attend' && styles.votePillTextDark,
                      on && opt.status === 'absent' && styles.votePillTextLight,
                      on && opt.status === 'undecided' && styles.votePillTextGold,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  spacer: { flex: 1 },
  hero: {
    borderRadius: radius.hero,
    borderWidth: 1,
    borderColor: '#24352B',
    padding: 18,
    overflow: 'hidden',
    gap: 14,
  },
  heroBall: {
    position: 'absolute',
    width: 300,
    height: 300,
    right: -118,
    top: -60,
    opacity: 0.13,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ddayBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.green },
  ddayText: { color: colors.bgRoot, fontSize: 11, fontWeight: '800' },
  heroLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  weatherChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  weatherText: { color: colors.textBody, fontSize: 11, fontWeight: '600' },
  heroMain: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  heroMainLeft: { flex: 1, gap: 5 },
  heroTime: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  heroDate: { color: colors.textStrong, fontSize: 14, fontWeight: '600' },
  heroPlaceRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroPlace: { color: colors.textMuted, fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  ring: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ringNum: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  ringDen: { color: colors.textDim, fontSize: 10, fontWeight: '700' },
  heroFooter: {
    gap: 9,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.07)',
  },
  heroFooterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroFooterMeta: { color: colors.textMuted, fontSize: 11.5, fontWeight: '600' },
  heroFooterPct: { color: colors.green, fontSize: 11.5, fontWeight: '700' },
  heroActionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  primaryButton: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: colors.bgRoot, fontSize: 13.5, fontWeight: '800' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: '#2A3A32',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voteRow: { flexDirection: 'row', gap: 8 },
  votePill: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: '#26332D',
  },
  votePillAttend: { backgroundColor: colors.green, borderColor: colors.green },
  votePillAbsent: { backgroundColor: colors.neutralFill, borderColor: '#48584F' },
  votePillUndecided: { backgroundColor: 'rgba(210,163,76,0.16)', borderColor: '#6B5426' },
  votePillText: { color: colors.textMuted, fontSize: 13.5, fontWeight: '800' },
  votePillTextDark: { color: colors.bgRoot },
  votePillTextLight: { color: colors.textStrong },
  votePillTextGold: { color: colors.gold },
});
