// src/features/attendance/components/ScheduleRow.tsx
// "이후 일정" 목록의 한 줄 — 날짜 블록 + 장소/날씨 + 참석 수 + 상태 배지
//
// 배지 규칙 (한 곳에서만 정의한다):
//   정원 마감 : confirmed >= capacity
//   마감 임박 : 남은 자리 <= 2  (정원까지 2자리 이하)
//   투표 마감 : vote_deadline 지남 또는 status !== 'open'
//   모집중    : 그 외
//
// capacity는 matches 테이블에 컬럼이 없으므로 아래 순서로 결정한다:
//   1) match.capacity (컬럼을 추가했다면)
//   2) venue.capacity (제휴구장 정원)
//   3) DEFAULT_CAPACITY (팀 설정값 없을 때의 최종 폴백)
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { glass, colors, alpha, raised, tones, type Tone } from '../../../theme';
import { ToneChip } from '../../../components/ToneChip';
import type { MatchType } from '../../../types/database';

export const DEFAULT_CAPACITY = 12;

export type MatchBadge = '정원 마감' | '마감 임박' | '투표 마감' | '모집중';

export function resolveCapacityValue(match: { capacity?: number | null; venue_capacity?: number | null }): number {
  return match.capacity ?? match.venue_capacity ?? DEFAULT_CAPACITY;
}

export function resolveBadge(p: {
  confirmed: number;
  capacity: number;
  voteDeadline?: string | null;
  status?: string | null;
}): MatchBadge {
  const closed = p.status !== 'open' || (p.voteDeadline ? new Date(p.voteDeadline) < new Date() : false);
  if (closed) return '투표 마감';
  if (p.confirmed >= p.capacity) return '정원 마감';
  if (p.capacity - p.confirmed <= 2) return '마감 임박';
  return '모집중';
}

export const BADGE_TONE: Record<MatchBadge, { bg: string; fg: string }> = {
  '정원 마감': { bg: tones.green.bg, fg: tones.green.fg },
  '마감 임박': { bg: tones.amber.bg, fg: tones.amber.fg },
  '투표 마감': { bg: colors.fillSubtle, fg: colors.textMuted },
  '모집중': { bg: colors.fillMuted, fg: colors.textMuted },
};

/** 자체전/대외전 칩 — 일정·홈이 같은 표기를 쓴다. match_type 이 없으면(마이그레이션 전) 자체전 */
export function matchTypeChip(m: { match_type?: MatchType | null; opponent_name?: string | null }): { tone: Tone; label: string } {
  return m.match_type === 'external' ? { tone: 'blue', label: `대외전 vs ${m.opponent_name ?? ''}`.trim() } : { tone: 'neutral', label: '자체전' };
}

interface Props {
  monthLabel: string; // "8월"
  dayLabel: string; // "4"
  dowLabel: string; // "화"
  timeLabel: string; // "20:00"
  subLabel: string; // "풋살장 C구장 · 맑음 27°" / "장소 미정 · 투표 먼저 진행"
  confirmed: number;
  capacity: number;
  badge: MatchBadge;
  typeChip: { tone: Tone; label: string };
  selected?: boolean;
  onPress?: () => void;
}

export function ScheduleRow({
  monthLabel,
  dayLabel,
  dowLabel,
  timeLabel,
  subLabel,
  confirmed,
  capacity,
  badge,
  typeChip,
  selected,
  onPress,
}: Props) {
  const tone = BADGE_TONE[badge];
  return (
    <Pressable onPress={onPress} style={[styles.row, selected && styles.rowOn]}>
      <View style={[styles.accent, selected && styles.accentOn]} />
      <View style={styles.dateBlock}>
        <Text style={styles.month}>{monthLabel}</Text>
        <Text style={styles.day}>{dayLabel}</Text>
        <Text style={styles.dow}>{dowLabel}</Text>
      </View>
      <View style={styles.divider} />
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <Text style={styles.time}>{timeLabel}</Text>
        <Text style={styles.sub}>
          {subLabel}
        </Text>
        <ToneChip tone={typeChip.tone} label={typeChip.label} />
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={styles.count}>
          참석 <Text style={styles.countBig}>{confirmed}</Text>/{capacity}명
        </Text>
        <View style={[styles.badge, { backgroundColor: tone.bg }]}>
          <Text style={[styles.badgeText, { color: tone.fg }]}>{badge}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    paddingLeft: 18,
    marginBottom: 10,
    ...glass,
    ...raised,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: alpha(colors.green, 0.55) },
  accentOn: { backgroundColor: colors.green },
  rowOn: { backgroundColor: alpha(colors.green, 0.06), borderColor: colors.greenDeep },
  dateBlock: { width: 42, alignItems: 'center', gap: 1 },
  month: { color: colors.green, fontSize: 12, fontWeight: '800' },
  day: { color: colors.text, fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  dow: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border },
  time: { color: colors.textStrong, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sub: { color: colors.textBody, fontSize: 12, fontWeight: '600' },
  count: { color: colors.green, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  countBig: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 12, fontWeight: '800' },
});
