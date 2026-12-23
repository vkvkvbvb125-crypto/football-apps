// 20 오프라인 화면 — 인터넷이 끊기면 화면 맨 위에 띠를 띄운다. 이미 불러온 내용은 그대로 보이게 화면을 막지 않는다.
// isInternetReachable 은 Android 에서 검증 안 된 망(사내망·VPN)에서도 false 가 될 수 있어 isConnected 만 본다.
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNetworkState } from 'expo-network';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './nativeText';
import { colors, font, tones } from '../theme';

export function OfflineBanner({ force = false }: { force?: boolean }) {
  const net = useNetworkState();
  const insets = useSafeAreaInsets();
  if (!force && net.isConnected !== false) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { paddingTop: insets.top + 6 }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <View style={styles.bar}>
        <Ionicons name="cloud-offline-outline" size={16} color={tones.amber.fg} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>인터넷 연결이 끊겼어요</Text>
          <Text style={styles.sub}>보이는 내용은 마지막으로 불러온 것이에요 · 연결되면 다시 불러와 주세요</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.modalRaised,
    borderWidth: 1,
    borderColor: tones.amber.line,
  },
  title: { color: colors.textStrong, ...font.cardTitle },
  sub: { color: colors.textMuted, ...font.meta, marginTop: 1 },
});
