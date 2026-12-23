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
import { colors, tones, type Tone } from '../../../theme';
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
  '정원 마감': { bg: colors.fillMuted, fg: colors.textStrong }, // 초록은 주 버튼·선택일에만 — 상태는 흰·회색 위계로
  '마감 임박': { bg: colors.fillMuted, fg: colors.textStrong }, // DESIGN.md: 새 색 대신 밝은 글자
  '투표 마감': { bg: colors.fillSubtle, fg: colors.textMuted },
  '모집중': { bg: colors.fillMuted, fg: colors.textMuted },
};

/** 자체전/대외전 칩 — 일정·홈이 같은 표기를 쓴다. DESIGN.md: 색을 늘리지 않고 글자로 구분(둘 다 중립). match_type 이 없으면(마이그레이션 전) 자체전 */
export function matchTypeChip(m: { match_type?: MatchType | null; opponent_name?: string | null }): { tone: Tone; label: string } {
  return m.match_type === 'external' ? { tone: 'neutral', label: `대외전 vs ${m.opponent_name ?? ''}`.trim() } : { tone: 'neutral', label: '자체전' };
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
    <Pressable onPress={onPress} style={styles.row} accessibilityState={{ selected }}>
      <View style={styles.dateBlock}>
        <Text style={styles.month}>{monthLabel}</Text>
        <Text style={[styles.day, selected && styles.dayOn]}>{dayLabel}</Text>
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
          참석 {confirmed}/{capacity}명
        </Text>
        <View style={[styles.badge, { backgroundColor: tone.bg }]}>
          <Text style={[styles.badgeText, { color: tone.fg }]}>{badge}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // DESIGN.md 목록 행: 카드 없이 배경 위 + 1px 구분선. 선택된 날만 옅은 면
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  // 선택된 날은 날짜 숫자만 초록 (선택 상태 = 강조 색)
  dayOn: { color: colors.green },
  dateBlock: { width: 42, alignItems: 'center', gap: 1 },
  month: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  day: { color: colors.text, fontSize: 21, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  dow: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.divider },
  time: { color: colors.textStrong, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sub: { color: colors.textBody, fontSize: 12, fontWeight: '600' },
  count: { color: colors.textStrong, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
