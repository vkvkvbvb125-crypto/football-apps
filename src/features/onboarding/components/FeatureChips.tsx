// 온보딩 첫 장·로그인에 쓰는 기능 칩 3개 (실제 있는 기능만)
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/nativeText';
import { colors, font, radius, tones } from '../../../theme';

const FEATURES = [
  { icon: 'checkmark-circle-outline', label: '참석 투표', tone: tones.green },
  { icon: 'wallet-outline', label: '자동 정산', tone: tones.amber },
  { icon: 'calendar-outline', label: '경기 일정', tone: tones.blue },
] as const;

export function FeatureChips() {
  return (
    <View style={styles.row}>
      {FEATURES.map((f) => (
        <View key={f.label} style={styles.chip}>
          <Ionicons name={f.icon} size={14} color={f.tone.fg} />
          <Text maxFontSizeMultiplier={1.2} style={styles.text}>{f.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    borderTopColor: colors.greenLine,
    backgroundColor: colors.fillSubtle,
  },
  text: { color: colors.textStrong, ...font.meta, fontWeight: '700' },
});
