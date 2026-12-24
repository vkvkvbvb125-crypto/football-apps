// 둥근 아이콘 버튼(.ico) — 뒤로·닫기·벨. 패키지 42 를 터치 기준 44 로.
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Pressable } from './Pressable';
import { Icon, type IconName } from '../kickday/Icon';
import { colors, size } from '../theme';

export function IconButton({ icon, label, onPress, raised = false, bare = false, children }: { icon: IconName; label: string; onPress: () => void; raised?: boolean; /** 면 없이 아이콘만 (.ctop .ico) */ bare?: boolean; children?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.btn, raised && styles.raised, bare && styles.bare]}>
      <Icon name={icon} size={22} color={colors.text} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: size.touch, height: size.touch, borderRadius: size.touch / 2, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  raised: { backgroundColor: colors.modalRaised },
  bare: { backgroundColor: 'transparent' },
});
