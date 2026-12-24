// 네모 체크 표시 — 누르는 영역(44 이상)은 감싸는 줄이 맡는다
import { StyleSheet, View } from 'react-native';
import { Icon } from '../kickday/Icon';
import { colors } from '../theme';

export function CheckBox({ checked }: { checked: boolean }) {
  return <View style={[styles.box, checked && styles.on]}>{checked && <Icon name="check" size={16} color={colors.onGreen} strokeWidth={3} />}</View>;
}

const styles = StyleSheet.create({
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: colors.checkLine, backgroundColor: colors.modalRaised, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.greenFill, borderColor: colors.greenFill },
});
