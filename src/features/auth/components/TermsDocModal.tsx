// 약관 보기(시안 14) — 가입·로그인·설정·팀 시작 화면이 같은 시트를 쓴다. 본문은 앱 안에 있어 연결이 없어도 열린다.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip } from '../../../components/Chip';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import { TERMS, type TermDoc } from '../terms';

interface Props {
  doc: TermDoc | null;
  onClose: () => void;
  /** 다른 약관으로 넘겨 볼 수 있게 (가입 화면) */
  all?: boolean;
  closeLabel?: string;
}

const HEADING = /^(제\d+조|\[)/;
/** '1. …' 은 빈 줄 다음이면 제목, 문장에 이어지면 나열 */
const isHeading = (line: string, before: string | undefined) => HEADING.test(line) || (!before && /^\d+\. /.test(line));

export function TermsDocModal({ doc, onClose, all, closeLabel = '닫기' }: Props) {
  const [picked, setPicked] = useState<TermDoc | null>(null);
  useEffect(() => setPicked(null), [doc]);
  // 내려가는 동안에도 내용이 남아 있게
  const last = useRef(TERMS[1]);
  const shown = (last.current = picked ?? doc ?? last.current);
  return (
    <Sheet visible={!!doc} onClose={onClose} title={shown.title}>
      {all && (
        <View style={styles.tabs} accessibilityRole="radiogroup">
          {TERMS.map((t) => <Chip key={t.key} role="radio" label={t.title.replace(' (선택)', '')} selected={t.key === shown.key} onPress={() => setPicked(t)} />)}
        </View>
      )}
      {shown.body.split('\n').map((line, i, all) => (line ? <Text key={i} selectable style={[styles.line, isHeading(line, all[i - 1]) && styles.heading]}>{line}</Text> : <View key={i} style={styles.gap} />))}
      <PrimaryButton label={closeLabel} onPress={onClose} style={styles.close} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  line: { color: colors.textBody, ...font.body, lineHeight: 24 },
  heading: { color: colors.text, ...font.section, fontSize: 16 },
  gap: { height: 8 },
  close: { marginTop: 24 },
});
