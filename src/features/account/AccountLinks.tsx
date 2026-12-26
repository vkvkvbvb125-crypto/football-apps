// 팀이 없는 첫 화면의 약관·계정 삭제 줄 — 설정(66)에 들어갈 수 없는 상태에서도 볼 수 있어야 한다(스토어 정책)
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { colors, size } from '../../theme';
import { TermsDocModal } from '../auth/components/TermsDocModal';
import { TERMS } from '../auth/terms';
import { DeleteAccountSheet } from './DeleteAccountSheet';

export function AccountLinks() {
  const [doc, setDoc] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const link = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.touch}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <View style={styles.row}>
        {link('이용약관', () => setDoc('tos'))}
        {link('개인정보처리방침', () => setDoc('privacy'))}
      </View>
      {/* 되돌릴 수 없는 일이라 약관 줄과 떨어뜨린다. 누르면 확인 시트가 먼저 뜬다 */}
      <View style={[styles.row, styles.apart]}>{link('회원 탈퇴', () => setLeaving(true))}</View>
      <TermsDocModal doc={TERMS.find((t) => t.key === doc) ?? null} onClose={() => setDoc(null)} />
      {leaving && <DeleteAccountSheet onClose={() => setLeaving(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  touch: { minHeight: size.touch, minWidth: size.touch, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  apart: { marginTop: 8 },
  link: { color: colors.textMuted, fontSize: 12, lineHeight: 16, fontWeight: '600', textDecorationLine: 'underline' },
});
