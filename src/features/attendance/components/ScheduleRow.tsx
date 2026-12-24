// 경기 한 줄(gameLine) — 날짜 칸 + 시각·유형·장소 + 내 상태 칩·참석 수. 월간 일정(27)과 홈 '이후 일정'이 같이 쓴다.
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors, font, type Tone } from '../../../theme';
import type { MatchType } from '../../../types/database';
import type { MatchWithVotes } from '../services/attendanceService';
import { resolveCapacity } from '../utils/capacity';
import { isVoteClosed, matchWhen } from '../utils/matchWhen';

/** 자체전/대외전 표기 — 어느 화면이나 같은 말. match_type 이 없으면(마이그레이션 전) 자체전 */
export function matchTypeChip(m: { match_type?: MatchType | null; opponent_name?: string | null }): { tone: Tone; label: string } {
  return m.match_type === 'external' ? { tone: 'neutral', label: `대외전 vs ${m.opponent_name ?? ''}`.trim() } : { tone: 'neutral', label: '자체전' };
}

type ChipLook = 'yes' | 'wait' | 'no' | 'plain';

/** 내 응답이 먼저, 없으면 자리·마감 상태 (web/prototype.js gameLine 순서 + 대기·투표 마감) */
export function matchStatus(match: MatchWithVotes, memberCount: number, myId: string): { label: string; look: ChipLook; confirmed: number } {
  const cap = resolveCapacity(match.votes, match.capacity, memberCount, myId);
  const mine = match.votes.find((v) => v.team_member_id === myId)?.status;
  const of = (label: string, look: ChipLook) => ({ label, look, confirmed: cap.attendCount });
  if (cap.myWaitPosition > 0) return of(`대기 ${cap.myWaitPosition}번`, 'wait');
  if (mine === 'attend') return of('참석', 'yes');
  if (mine === 'undecided') return of('보류', 'wait');
  if (mine === 'absent') return of('불참', 'no');
  if (isVoteClosed(match)) return of('투표 마감', 'plain');
  return cap.isFull ? of('정원 마감', 'plain') : of('투표하기', 'wait');
}

interface Props {
  match: MatchWithVotes;
  memberCount: number;
  myId: string;
  /** 다른 달 경기도 섞이는 목록이면 날짜를 '1/2' 처럼 */
  showMonth?: boolean;
  onPress: () => void;
}

export function ScheduleRow({ match, memberCount, myId, showMonth, onPress }: Props) {
  const when = matchWhen(match.match_date);
  const status = matchStatus(match, memberCount, myId);
  const type = matchTypeChip(match).label;
  const place = match.location || '장소 미정';
  return (
    <Pressable
      onPress={onPress}
      scaleOnPress={false}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${when.date} ${when.time}, ${type}, ${place}, ${status.label}, 참석 ${status.confirmed}명, 정원 ${match.capacity}명`}
    >
      <View style={styles.date}>
        <Text style={styles.day}>{showMonth ? `${when.month}/` : ''}{when.day}</Text>
        <Text style={styles.weekday}>{when.weekday}요일</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.time}>{when.time}<Text style={styles.type}>{'  '}{type}</Text></Text>
        <Text style={styles.place}>{place}</Text>
      </View>
      <View style={styles.right}>
        <View style={[styles.chip, { backgroundColor: LOOK[status.look][0] }]}><Text style={[styles.chipText, { color: LOOK[status.look][1] }]}>{status.label}</Text></View>
        <Text style={styles.count}>{status.confirmed} / {match.capacity}명</Text>
      </View>
    </Pressable>
  );
}

// .chip.yes / .wait / .no / 기본
const LOOK: Record<ChipLook, [string, string]> = {
  yes: [colors.greenSurface, colors.green],
  wait: ['#3A2F21', '#FFCD87'],
  no: ['#462B2E', '#FFACA7'],
  plain: [colors.modalRaised, colors.textBody],
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, paddingVertical: 8 },
  date: { minWidth: 48, minHeight: 48, paddingHorizontal: 8, borderRadius: 11, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  day: { color: colors.text, fontSize: 17, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4, ...font.num },
  weekday: { color: colors.textMuted, fontSize: 11, lineHeight: 16, fontWeight: '500' },
  body: { flex: 1, minWidth: 0 },
  time: { color: colors.text, fontSize: 14, lineHeight: 24, fontWeight: '700', ...font.num },
  type: { color: colors.textMuted, fontSize: 12, fontWeight: '500', letterSpacing: -0.4 },
  place: { color: colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: -0.4 },
  right: { alignItems: 'flex-end' },
  chip: { borderRadius: 8, paddingHorizontal: 8 },
  chipText: { fontSize: 12, lineHeight: 24, fontWeight: '700', letterSpacing: -0.4 },
  count: { color: colors.textMuted, fontSize: 12, lineHeight: 24, fontWeight: '500', ...font.num },
});
