// 참석·보류·불참 버튼 — 홈·일정·매치데이가 같은 모양·같은 상태 색을 쓴다 (시안 .hero .action, 순서 tokens.responses).
// 아직 고르지 않았으면 '참석'이 주 버튼, 고르면 고른 버튼에 체크.
import type { Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { MintFace } from '../../../components/MintFace';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { colors, font, glow, size } from '../../../theme';
import type { AttendanceStatus } from '../../../types/database';

interface Props {
  myVote?: AttendanceStatus | null;
  /** 참석 버튼 문구 ("참석" / "대기 신청" / "대기 N번") */
  attendLabel: string;
  /** 내가 대기 명단에 있으면 참석 버튼을 대기 색으로 */
  waiting?: boolean;
  disabled?: boolean;
  /** 빗금 카드(.banner) 위에서는 비선택 버튼이 불투명한 면이다 (시안 28) */
  solid?: boolean;
  /** 홈 안내가 짚을 '참석' 버튼 */
  attendRef?: Ref<View>;
  onVote: (status: AttendanceStatus) => void;
}

const OPTIONS: { status: AttendanceStatus; label: string }[] = [
  { status: 'attend', label: '참석' },
  { status: 'undecided', label: '보류' },
  { status: 'absent', label: '불참' },
];

export function VoteButtons({ myVote, attendLabel, waiting, disabled, solid, attendRef, onVote }: Props) {
  return (
    <View style={[styles.row, solid && styles.rowSolid]}>
      {OPTIONS.map((o) => {
        const on = myVote === o.status;
        const wait = on && o.status === 'attend' && waiting;
        const main = !wait && !disabled && (on || (!myVote && o.status === 'attend')); // 마감된 뒤에는 누를 곳이 아니라 민트를 쓰지 않는다
        const ink = main ? colors.onGreen : wait ? colors.gold : colors.text;
        return (
          <Pressable
            key={o.status}
            ref={o.status === 'attend' ? attendRef : undefined}
            disabled={disabled}
            onPress={() => onVote(o.status)}
            needsOffscreenAlphaCompositing={disabled && !on}
            accessibilityRole="button"
            aria-selected={on}
            accessibilityState={{ selected: on, disabled }}
            style={[styles.btn, solid && styles.solid, o.status === 'attend' && styles.first, main && styles.main, main && styles.glow, wait && styles.wait, disabled && !on && styles.disabled]}
          >
            {main && <MintFace round={styles.btn.borderRadius} />}
            {on && !wait && <Icon name="check" size={16} color={ink} strokeWidth={2.6} />}
            <Text style={[styles.text, { color: ink }]}>{o.status === 'attend' ? attendLabel : o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 }, // .hero .buttons
  rowSolid: { gap: 8 },
  btn: { flex: 1, minHeight: 46, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.fillMuted },
  solid: { minHeight: size.control, backgroundColor: colors.modalRaised },
  first: { flex: 1.15 },
  main: { backgroundColor: colors.greenFill },
  glow: { boxShadow: glow.small },
  wait: { backgroundColor: colors.goldSoft },
  disabled: { opacity: 0.55 },
  text: { flexShrink: 1, textAlign: 'center', ...font.button, lineHeight: 24 },
});
