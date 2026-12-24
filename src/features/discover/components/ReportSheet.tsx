// 신고와 차단 — 이용자가 쓴 글이 보이는 화면에는 모두 있어야 한다(App Store 1.2, Google Play UGC 정책).
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip } from '../../../components/Chip';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { openMatches, type ReportTarget } from '../openMatchService';

const REASONS = ['욕설·괴롭힘', '음란·혐오', '광고·사기', '개인정보 노출', '그 밖의 문제'];

export interface Reported extends ReportTarget {
  /** 시트에 보이는 것: 경기 이름, 사람 이름, 메시지 글 */
  text: string;
  /** 차단할 사람 (경기 신고에는 없다) */
  person?: { id: string; name: string };
}

export function ReportSheet({ target, onClose, onBlocked }: { target: Reported | null; onClose: () => void; onBlocked: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [last, setLast] = useState(target); // 닫히는 동안에도 내용을 붙잡아 둔다
  const lock = useLock();
  useEffect(() => {
    if (!target) return;
    setLast(target);
    setReason(null);
    setError('');
  }, [target]);
  const t = target ?? last;
  if (!t) return null;

  const run = (key: 'report' | 'block', job: () => Promise<void>, done: string, fallback: string) => lock.run(key, async () => {
    setError('');
    try {
      await job();
      showToast({ message: done, duration: 3500 });
      onClose();
      if (key === 'block') onBlocked();
    } catch (e) {
      setError(errorText(e, fallback));
    }
  });
  const report = () => {
    if (!reason) return setError('신고하는 이유를 골라 주세요');
    void run('report', () => openMatches.report({ kind: t.kind, matchId: t.matchId, id: t.id }, reason), '신고를 보냈어요. 확인하고 조치할게요', '신고를 보내지 못했어요. 다시 눌러 주세요');
  };
  const person = t.person;

  return (
    <Sheet visible={!!target} onClose={onClose} title={t.kind === 'match' ? '경기 신고' : '신고와 차단'}>
      <Text style={styles.text}>{t.text}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="신고하는 이유">
        {REASONS.map((r) => <Chip key={r} role="radio" label={r} selected={reason === r} onPress={() => { setReason(r); setError(''); }} />)}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>
      <PrimaryButton label="신고하기" loading={lock.busy('report')} loadingLabel="보내는 중" disabled={lock.busy('block')} onPress={report} />
      {person && (
        <PrimaryButton
          quiet
          label={`${person.name} 차단하기`}
          loading={lock.busy('block')}
          loadingLabel="차단하는 중"
          disabled={lock.busy('report')}
          style={styles.block}
          onPress={() => confirmThen('차단하기', `${person.name}님을 차단할까요? 이 사람의 글이 더는 보이지 않고, 서로의 경기에 신청할 수 없어요.`, '차단', () => void run('block', () => openMatches.block(t.matchId, person.id), '차단했어요', '차단하지 못했어요. 다시 눌러 주세요'))}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  text: { marginBottom: 16, color: colors.textBody, ...font.body, lineHeight: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { minHeight: 24, marginVertical: 8, color: colors.danger, ...font.sub, lineHeight: 24, textAlign: 'center' },
  block: { marginTop: 8 },
});
