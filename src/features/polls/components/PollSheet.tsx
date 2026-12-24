// 투표 시트(시안의 teamvote) — 하나를 골라 '투표 완료'. 마감되면 결과만 보인다. 삭제는 팀장만.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { showToast, tell } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { isPollOpen, type PollWithResponses } from '../services/pollsService';
import { usePollsStore } from '../stores/pollsStore';

export function PollSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const found = usePollsStore((s) => s.polls.find((p) => p.id === id));
  // 닫히는 동안에도 내용이 남아 있게 마지막 투표를 들고 있는다
  const [last, setLast] = useState<PollWithResponses | undefined>(found);
  useEffect(() => { if (found) setLast(found); }, [found]);
  const poll = found ?? last;
  return (
    <Sheet visible={!!found} onClose={onClose} title={poll?.question ?? '팀 투표'}>
      {poll && <Body key={`${poll.id}${found ? '' : '-'}`} poll={poll} onClose={onClose} />}
    </Sheet>
  );
}

function Body({ poll, onClose }: { poll: PollWithResponses; onClose: () => void }) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const vote = usePollsStore((s) => s.vote);
  const deletePoll = usePollsStore((s) => s.deletePoll);
  const mine = poll.responses.find((r) => r.team_member_id === activeTeam?.membershipId)?.option_index ?? null;
  const [picked, setPicked] = useState<number | null>(mine);
  const [error, setError] = useState('');
  const lock = useLock();
  const busy = lock.busy('save');
  const open = isPollOpen(poll);
  const total = poll.responses.length;
  const until = poll.deadline ? matchWhen(poll.deadline) : null;

  const run = (job: () => Promise<void>, done: string, failed: string) => {
    const teamId = activeTeam?.team.id;
    return lock.run('save', async () => {
      setError('');
      try {
        await job();
        if (!isActiveTeam(teamId)) return;
        if (lock.alive()) onClose(); // 그새 닫고 다른 투표를 열었으면 그것을 닫지 않게
        showToast({ message: done });
      } catch (e) {
        if (isActiveTeam(teamId)) (lock.alive() ? setError : tell)(errorText(e, failed));
      }
    });
  };
  const submit = () => {
    if (!isPollOpen(poll)) return setError('방금 마감됐어요. 이제 투표할 수 없어요.');
    if (picked !== null) return run(() => vote(poll.id, picked), mine === null ? '투표했어요' : '투표를 바꿨어요', '투표를 저장하지 못했어요. 다시 눌러 주세요');
  };
  const remove = () => confirmThen('투표 삭제', '이 투표와 모든 응답을 삭제할까요? 되돌릴 수 없어요.', '삭제', () => void run(() => deletePoll(poll.id), '투표를 삭제했어요', '삭제하지 못했어요. 다시 눌러 주세요'));

  return (
    <>
      <Text style={styles.info}>{total}명 참여 · {!open ? '마감된 투표예요' : until ? `${until.date} ${until.time}까지` : '마감 없음'}</Text>
      <View accessibilityRole="radiogroup">
        {poll.options.map((text, i) => {
          const n = poll.responses.filter((r) => r.option_index === i).length;
          const on = picked === i;
          return (
            <Pressable key={i} onPress={() => setPicked(i)} disabled={!open || busy} scaleOnPress={false} accessibilityRole="radio" accessibilityLabel={`${text}, ${n}표`} aria-checked={on} style={[styles.option, on && styles.on]}>
              <Icon name={on ? 'circle-check' : 'circle'} size={20} color={on ? colors.green : colors.textMuted} />
              <Text style={styles.text}>{text}</Text>
              <Text style={styles.count}>{n}표{total > 0 ? ` · ${Math.round((n / total) * 100)}%` : ''}</Text>
            </Pressable>
          );
        })}
      </View>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {open && <PrimaryButton label={mine === null ? '투표 완료' : '투표 바꾸기'} disabled={picked === null || picked === mine} loading={busy} loadingLabel="저장하는 중" onPress={submit} style={styles.main} />}
      {activeTeam?.role === 'admin' && <Pressable onPress={remove} disabled={busy} accessibilityRole="button" style={styles.remove}><Text style={styles.removeText}>투표 삭제</Text></Pressable>}
    </>
  );
}

const styles = StyleSheet.create({
  info: { marginBottom: 8, color: colors.textMuted, ...font.sub, ...font.num, lineHeight: 24 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, marginTop: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 13, borderWidth: 1, borderColor: colors.fieldLine, backgroundColor: colors.bgRoot },
  on: { borderColor: colors.green },
  text: { flex: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  count: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  main: { marginTop: 24 },
  remove: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 8 },
  removeText: { color: colors.danger, ...font.button, lineHeight: 24 },
});
