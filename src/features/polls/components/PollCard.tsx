import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import type { PollWithResponses } from '../services/pollsService';
import { glass, colors, alpha } from '../../../theme';

interface PollCardProps {
  poll: PollWithResponses;
  selfMemberId: string;
  isAdmin: boolean;
  onVote: (optionIndex: number) => void;
  onDelete: () => void;
}

export function PollCard({ poll, selfMemberId, isAdmin, onVote, onDelete }: PollCardProps) {
  const myResponse = poll.responses.find((r) => r.team_member_id === selfMemberId);
  const totalVotes = poll.responses.length;
  const deadlinePassed = poll.deadline ? new Date(poll.deadline) < new Date() : false;

  const deadlineLabel = poll.deadline
    ? new Date(poll.deadline).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.question}>{poll.question}</Text>
        {isAdmin && (
          <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel="삭제">
            <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={styles.options}>
        {poll.options.map((option, index) => {
          const count = poll.responses.filter((r) => r.option_index === index).length;
          const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isMine = myResponse?.option_index === index;

          return (
            <Pressable
              key={index}
              disabled={deadlinePassed}
              style={({ pressed }) => [styles.option, isMine && styles.optionSelected, pressed && styles.pressedOpacity]}
              onPress={() => onVote(index)}
            >
              <View style={[styles.optionFill, { width: `${percent}%` }]} />
              <Text style={[styles.optionText, isMine && styles.optionTextSelected]}>
                {option}
              </Text>
              <Text style={[styles.optionCount, isMine && styles.optionTextSelected]}>
                {count}표 ({percent}%)
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.footer}>
        {totalVotes}명 참여
        {!!deadlineLabel && ' · '}
        {!!deadlineLabel && <Text style={!deadlinePassed && { color: colors.yellow }}>마감 {deadlineLabel}{deadlinePassed ? ' (종료)' : ''}</Text>}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...glass,
    padding: 16,
    borderColor: colors.borderModal,
    gap: 8,
  },
  pressedOpacity: {
    opacity: 0.7,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  question: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  options: {
    gap: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderModal,
    backgroundColor: colors.bgScreen,
    paddingHorizontal: 16,
    paddingVertical: 8,
    overflow: 'hidden',
  },
  optionSelected: {
    borderColor: colors.green,
  },
  optionFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    backgroundColor: alpha(colors.green, 0.2),
  },
  optionText: {
    marginRight: 8,
    flex: 1,
    color: colors.textStrong,
    fontSize: 13,
    fontWeight: '600',
  },
  optionTextSelected: {
    color: colors.green,
  },
  optionCount: {
    color: colors.textMuted,
    fontSize: 12,
  },
  footer: {
    color: colors.placeholder,
    fontSize: 11,
  },
});
