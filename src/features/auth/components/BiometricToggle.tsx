// 계정 영역의 「생체인증 잠금」 스위치. 기기에 생체인증이 없거나 등록이 안 돼 있으면(웹 포함) 아예 안 보인다.
import { useState } from 'react';
import { Platform, StyleSheet, Switch } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { useBiometricStore } from '../stores/biometricStore';
import { colors } from '../../../theme';

export function BiometricToggle() {
  const available = useBiometricStore((s) => s.available);
  const enabled = useBiometricStore((s) => s.enabled);
  const setEnabled = useBiometricStore((s) => s.setEnabled);
  const [busy, setBusy] = useState(false);
  if (!available) return null;

  const label = Platform.OS === 'ios' ? 'Face ID로 잠금' : '지문으로 잠금';
  const toggle = async () => {
    setBusy(true);
    await setEnabled(!enabled);
    setBusy(false);
  };
  return (
    <Pressable
      style={styles.row}
      onPress={toggle}
      disabled={busy}
      scaleOnPress={false}
      accessibilityRole="switch"
      accessibilityState={{ checked: enabled, disabled: busy }}
      accessibilityLabel={label}
      accessibilityHint="앱을 열 때 생체인증을 거쳐야 로그인 상태가 이어져요"
    >
      <Text style={styles.label}>{label}</Text>
      <Switch
        accessible={false}
        pointerEvents="none"
        value={enabled}
        trackColor={{ false: colors.borderModal, true: colors.green }}
        thumbColor={colors.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
});
