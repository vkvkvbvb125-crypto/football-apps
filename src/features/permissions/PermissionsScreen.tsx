// 03 권한 요청 — 온보딩 다음, 로그인 전에 한 번. 왜 필요한지 먼저 말하고, 누를 때만 시스템 권한 창을 띄운다.
// 거절해도 앱은 그대로 쓸 수 있다 (나중에 설정 화면에서 다시 켤 수 있음).
import { useEffect, useState, type ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenGradient } from '../../components/ScreenGradient';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { IconTile, ToneChip } from '../../components/ToneChip';
import { colors, font, glass, radius, size, type IconKind } from '../../theme';
import { askLocation, askNotifications, permLabel, readPermissions, type PermState, type PermStates } from './permissions';

const ITEMS: { key: keyof PermStates; icon: ComponentProps<typeof Ionicons>['name']; kind: IconKind; title: string; why: string }[] = [
  { key: 'notifications', icon: 'notifications-outline', kind: 'alert', title: '알림', why: '경기 일정·참석 투표 마감·정산 요청을 놓치지 않게 알려 드려요' },
  { key: 'location', icon: 'location-outline', kind: 'location', title: '위치 (앱 사용 중에만)', why: '경기 만들 때 주변 풋살장·축구장을 찾는 데만 써요' },
];

export function PermissionsScreen({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [states, setStates] = useState<PermStates | null>(null);

  useEffect(() => {
    readPermissions().then(setStates, () => setStates({ notifications: 'unsupported', location: 'unsupported' }));
  }, []);

  const ask = async (key: keyof PermStates) => {
    const next = key === 'notifications' ? await askNotifications() : await askLocation();
    setStates((s) => (s ? { ...s, [key]: next } : s));
  };

  return (
    <ScreenGradient>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>시작하기 전에{'\n'}두 가지만 허용해 주세요</Text>
        <Text style={styles.sub}>허용하지 않아도 앱은 쓸 수 있어요. 나중에 마이페이지 › 설정에서 바꿀 수 있어요.</Text>
        {ITEMS.map((it) => {
          const st: PermState | undefined = states?.[it.key];
          return (
            <View key={it.key} style={styles.card}>
              <View style={styles.row}>
                <IconTile kind={it.kind} icon={it.icon} size={40} />
                <View style={styles.body}>
                  <Text style={styles.cardTitle}>{it.title}</Text>
                  <Text style={styles.why}>{it.why}</Text>
                </View>
              </View>
              {st === 'undetermined' ? (
                <Pressable onPress={() => ask(it.key)} accessibilityRole="button" style={({ pressed }) => [styles.allow, pressed && { opacity: 0.85 }]}>
                  <Text style={styles.allowText}>{it.title.split(' ')[0]} 허용하기</Text>
                </Pressable>
              ) : st ? (
                <ToneChip tone={st === 'granted' ? 'green' : 'neutral'} icon={st === 'granted' ? 'checkmark' : undefined} label={permLabel[st]} />
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <PrimaryButton label="다음" onPress={onDone} />
      </View>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 24, paddingTop: 40, gap: 16 },
  title: { color: colors.text, ...font.hero, lineHeight: 34 },
  sub: { color: colors.textMuted, ...font.body, lineHeight: 20, marginBottom: 8 },
  card: { ...glass, padding: 16, gap: 16 },
  row: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  body: { flex: 1 },
  cardTitle: { color: colors.text, ...font.cardTitle },
  why: { color: colors.textMuted, ...font.body, lineHeight: 19 },
  allow: {
    minHeight: size.touch,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allowText: { color: colors.green, ...font.control },
  footer: { paddingHorizontal: 24, paddingTop: 8 },
});
