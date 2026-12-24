// 메일을 보낸 뒤 — 무엇을 하면 되는지와 메일이 안 올 때의 길
import { StyleSheet, View } from 'react-native';
import { Lead } from '../../../components/Lead';
import { StatusNote } from '../../../components/StatusNote';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';

export function SentNotice({ title, sub, email, hint }: { title: string; sub: string; email: string; hint: string }) {
  return (
    <View>
      <Lead icon="mail" title={title} sub={sub} />
      <View style={styles.note}><StatusNote text={email} /></View>
      <Text style={styles.hint}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: 8 },
  hint: { marginTop: 16, color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
