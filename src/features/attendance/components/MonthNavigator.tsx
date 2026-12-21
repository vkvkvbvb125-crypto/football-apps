import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { colors } from '../../../theme';

interface MonthNavigatorProps {
  offset: number;
  onChange: (offset: number) => void;
}

export function MonthNavigator({ offset, onChange }: MonthNavigatorProps) {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  const label = `${date.getFullYear()}년 ${date.getMonth() + 1}월`;

  return (
    <View style={styles.row}>
      <Pressable onPress={() => onChange(offset - 1)} accessibilityRole="button" accessibilityLabel="이전 달">
        <Ionicons name="chevron-back" size={20} color={colors.green} />
      </Pressable>
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={() => onChange(offset + 1)} accessibilityRole="button" accessibilityLabel="다음 달">
        <Ionicons name="chevron-forward" size={20} color={colors.green} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 6,
  },
  label: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
  },
});
