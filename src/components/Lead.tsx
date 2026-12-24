// 화면 첫머리(.lead) — 둥근 아이콘(.nmark, 선택) + 큰 제목 + 설명
import { StyleSheet, View } from 'react-native';
import { Text } from './nativeText';
import { Icon, type IconName } from '../kickday/Icon';
import { colors, font } from '../theme';

export function Lead({ title, sub, icon }: { title: string; sub?: string; icon?: IconName }) {
  return (
    <View style={styles.wrap}>
      {icon && <View style={styles.mark}><Icon name={icon} size={24} color={colors.green} /></View>}
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {!!sub && <Text style={styles.sub}>{sub}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 24, paddingBottom: 8 },
  mark: { width: 48, height: 48, borderRadius: 24, marginTop: -8, marginBottom: 24, backgroundColor: colors.greenSurface, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, ...font.lead },
  sub: { marginTop: 8, color: colors.textBody, ...font.body, lineHeight: 24 },
});
