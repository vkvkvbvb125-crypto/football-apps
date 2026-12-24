// 16 설정 — 알림·위치 권한 상태(+ 휴대폰 설정 열기), 약관·개인정보처리방침, 앱 버전, 계정 삭제. 진입: 마이페이지 › 설정.
// 팀 운영 설정(정기모임·회비 등)은 기존 '팀 설정' 화면이 맡는다.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { ScreenGradient } from '../../components/ScreenGradient';
import { StackHeader } from '../../components/StackHeader';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { ToneChip } from '../../components/ToneChip';
import { AccountLinks } from './AccountLinks';
import { askLocation, askNotifications, permLabel, readPermissions, type PermStates } from '../permissions/permissions';
import { colors, font, glass, iconTones, type IconKind } from '../../theme';

const PERMS: { key: keyof PermStates; icon: keyof typeof Ionicons.glyphMap; kind: IconKind; title: string; sub: string }[] = [
  { key: 'notifications', icon: 'notifications-outline', kind: 'alert', title: '알림', sub: '일정·투표 마감·정산 알림' },
  { key: 'location', icon: 'location-outline', kind: 'location', title: '위치', sub: '주변 구장 찾기 (앱 사용 중에만)' },
];

export function SettingsScreen({ navigation }: any) {
  const [perms, setPerms] = useState<PermStates | null>(null);
  const refresh = useCallback(() => {
    readPermissions().then(setPerms, () => {});
  }, []);

  // 휴대폰 설정에서 바꾸고 돌아오면 다시 읽는다
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  const onPerm = async (key: keyof PermStates) => {
    const st = perms?.[key];
    if (st === 'undetermined') {
      const next = key === 'notifications' ? await askNotifications() : await askLocation();
      setPerms((p) => (p ? { ...p, [key]: next } : p));
    } else if (st !== 'unsupported' && Platform.OS !== 'web') {
      Linking.openSettings();
    }
  };

  return (
    <ScreenGradient>
      <StackHeader title="설정" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.groupLabel}>권한</Text>
        <View style={styles.card}>
          {PERMS.map((p, i) => {
            const st = perms?.[p.key];
            return (
              <Pressable
                key={p.key}
                onPress={() => onPerm(p.key)}
                disabled={!st || st === 'unsupported'}
                style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={`${p.title} 권한, ${st ? permLabel[st] : '확인 중'}`}
              >
                <Ionicons name={p.icon} size={20} color={iconTones[p.kind].fg} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{p.title}</Text>
                  <Text style={styles.rowSub}>{p.sub}</Text>
                </View>
                {!!st && <View><ToneChip tone={st === 'granted' ? 'green' : 'neutral'} label={permLabel[st]} /></View>}
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.hint}>
          {Platform.OS === 'web' ? '웹에서는 푸시 알림을 지원하지 않아요.' : '눌러서 허용하거나, 휴대폰 설정에서 켜고 끌 수 있어요.'}
        </Text>

        <Text style={styles.groupLabel}>앱 정보</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Ionicons name="information-circle-outline" size={20} color={colors.textMuted} />
            <Text style={[styles.rowTitle, { flex: 1 }]}>버전</Text>
            <Text style={styles.rowSub}>{Constants.expoConfig?.version ?? '-'}</Text>
          </View>
        </View>

        <AccountLinks />
      </ScrollView>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 24, paddingBottom: 64, gap: 8 },
  card: { ...glass, paddingHorizontal: 16 },
  groupLabel: { color: colors.textDim, ...font.label, marginTop: 8, marginLeft: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 60, paddingVertical: 8 },
  rule: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowTitle: { color: colors.textStrong, ...font.rowTitle, ...font.cardTitle },
  rowSub: { color: colors.textDim, ...font.meta },
  hint: { color: colors.textFaint, ...font.meta, lineHeight: 16, marginLeft: 8 },
});
