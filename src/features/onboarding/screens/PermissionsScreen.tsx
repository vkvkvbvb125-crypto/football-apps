// 권한 안내 (시안 9) — 로그인한 뒤 한 번. 화면이 뜨는 것만으로는 묻지 않고, 아래 버튼을 누를 때 켜 둔 것만 기기 권한 창으로 묻는다.
// 거절하거나 건너뛰어도 앱은 그대로 쓴다. 다시 켜는 곳은 설정(66).
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Lead } from '../../../components/Lead';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { SwitchRow } from '../../../components/SwitchRow';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { Icon, type IconName } from '../../../kickday/Icon';
import { askPermission, readPermission, type PermissionKind } from '../../../lib/permissions';
import { useLock } from '../../../lib/useLock';
import { colors, font, radius, size } from '../../../theme';
import { useAuthStore } from '../../auth/stores/authStore';
import { registerForPushNotifications } from '../../notifications/services/pushService';
import { useOnboardingStore } from '../stores/onboardingStore';

const ROWS: { kind: PermissionKind; icon: IconName; title: string; sub: string }[] = [
  { kind: 'notifications', icon: 'bell', title: '알림', sub: '경기 시간과 정산 소식을 받아요.' },
  { kind: 'location', icon: 'map-pin', title: '위치', sub: '주변 풋살장을 거리순으로 확인해요.' },
];

export function PermissionsScreen() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const done = useOnboardingStore((s) => s.markAsked);
  const [want, setWant] = useState<Record<PermissionKind, boolean>>({ notifications: true, location: false });
  const lock = useLock();
  // 이미 허용한 위치를 꺼진 것처럼 보이지 않게
  useEffect(() => { void readPermission('location').then((now) => now === 'on' && lock.alive() && setWant((w) => ({ ...w, location: true }))); }, []);

  const start = () =>
    lock.run('ask', async () => {
      const denied: string[] = [];
      for (const { kind, title } of ROWS) {
        if (!want[kind]) continue;
        const now = await askPermission(kind).catch(() => 'off' as const); // 묻지 못해도 앱은 시작한다
        if (now === 'off') denied.push(title);
        if (now === 'on' && kind === 'notifications' && userId) void registerForPushNotifications(userId);
      }
      done();
      if (denied.length > 0) showToast({ message: `${denied.join('·')} 없이 시작해요. 내 정보의 설정에서 다시 켤 수 있어요`, duration: 3500 });
    });

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>시작하기</Text>
        <Pressable onPress={done} disabled={lock.busy('ask')} accessibilityRole="button" style={styles.skip}><Text style={styles.skipText}>건너뛰기</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.emblem}><View style={styles.upright}><Icon name="shield-check" size={32} color={colors.green} /></View></View>
        <Lead title="필요한 권한을 선택해 주세요" sub="둘 다 선택 사항이에요. 나중에 설정에서 바꿀 수 있어요." />
        {ROWS.map((r) => (
          <View key={r.kind} style={styles.card}>
            <View style={styles.mark}><Icon name={r.icon} size={20} color={colors.iconTile} /></View>
            <SwitchRow title={r.title} sub={r.sub} value={want[r.kind]} disabled={lock.busy('ask')} onChange={(on) => setWant((w) => ({ ...w, [r.kind]: on }))} />
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}><PrimaryButton label="킥데이 시작하기" icon="arrow-right" loading={lock.busy('ask')} onPress={start} /></View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 72, paddingHorizontal: size.inset },
  title: { flexShrink: 1, color: colors.text, ...font.screenTitle },
  skip: { alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { color: colors.textBody, ...font.body, lineHeight: 24, textDecorationLine: 'underline' },
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  emblem: { alignSelf: 'center', width: 72, height: 72, marginTop: 40, marginBottom: 16, borderRadius: 25, backgroundColor: colors.greenSurface, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  upright: { transform: [{ rotate: '6deg' }] },
  card: { marginTop: 8, padding: 12, borderRadius: radius.card, backgroundColor: colors.card },
  mark: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.heroTop, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
});
