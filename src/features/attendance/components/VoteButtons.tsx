// 참석·불참·미정 버튼 — 홈 히어로와 일정 상세 카드가 같은 모양·같은 상태 색을 쓴다.
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors, radius, statusTone, tones } from '../../../theme';
import type { AttendanceStatus } from '../../../types/database';

interface Props {
  myVote?: AttendanceStatus | null;
  /** 참석 버튼 문구 ("참석" / "대기 신청" / "대기 N번") */
  attendLabel: string;
  /** 내가 대기 명단에 있으면 참석 버튼을 대기 색으로 */
  waiting?: boolean;
  disabled?: boolean;
  /** 홈·매치데이: 더 크게, 참석 버튼을 넓게 */
  large?: boolean;
  /** 아직 투표 전이면 참석(대기 신청) 버튼을 채운 초록으로 — 화면의 주 버튼 하나 (홈) */
  suggest?: boolean;
  onVote: (status: AttendanceStatus) => void;
}

const OPTIONS: { status: AttendanceStatus; label: string }[] = [
  { status: 'attend', label: '참석' },
  { status: 'absent', label: '불참' },
  { status: 'undecided', label: '미정' },
];

export function VoteButtons({ myVote, attendLabel, waiting, disabled, large, suggest, onVote }: Props) {
  return (
    <View style={styles.row}>
      {OPTIONS.map((o) => {
        const on = myVote === o.status;
        const tone = o.status === 'attend' && waiting ? tones[statusTone.waiting] : tones[statusTone[o.status as keyof typeof statusTone]];
        const solid = o.status === 'attend' && !waiting && (on || (!!suggest && !myVote && !disabled));
        return (
          <Pressable
            key={o.status}
            disabled={disabled}
            onPress={() => onVote(o.status)}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled }}
            style={({ pressed }) => [
              styles.pill,
              large && styles.pillLarge,
              large && o.status === 'attend' && { flex: 1.7 },
              on && { backgroundColor: tone.bg, borderColor: tone.line },
              on && o.status === 'absent' && styles.absentOn,
              solid && styles.solid,
              disabled && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.text, large && styles.textLarge, on && { color: o.status === 'absent' ? colors.textStrong : tone.fg }, solid && { color: colors.onGreen }]}>
              {o.status === 'attend' ? attendLabel : o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  pill: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  pillLarge: { minHeight: 52 },
  textLarge: { fontSize: 15.5 },
  solid: { backgroundColor: colors.greenFill, borderColor: colors.greenFill },
  absentOn: { backgroundColor: colors.neutralFill, borderColor: colors.neutralLine },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.82 },
  text: { textAlign: 'center', color: colors.textBody, fontSize: 13.5, fontWeight: '800' },
});
