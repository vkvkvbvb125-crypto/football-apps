// 15 마이페이지 — 내 프로필(이름·이메일·로그인 방법), 내 팀 목록, 설정·로그아웃. 진입: 팀 탭 머리의 사람 아이콘.
// 모두 실제 세션·팀 데이터만 보여 준다 (프로필 편집·팀 전환은 아직 앱에 없어 넣지 않음).
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ScreenGradient } from '../../components/ScreenGradient';
import { StackHeader } from '../../components/StackHeader';
import { Avatar } from '../../components/Avatar';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { ToneChip } from '../../components/ToneChip';
import { useAuthStore } from '../auth/stores/authStore';
import { useTeamStore } from '../team/stores/teamStore';
import { signOutWithCleanup } from '../../lib/sessionCleanup';
import { sportOf } from '../../lib/sport';
import { colors, font, glass, iconTones, size, type IconKind } from '../../theme';

const PROVIDER: Record<string, string> = { kakao: '카카오', google: '구글', apple: 'Apple', email: '이메일' };

function confirmSignOut() {
  if (Platform.OS === 'web') {
    if (window.confirm('로그아웃할까요?')) signOutWithCleanup();
    return;
  }
  Alert.alert('로그아웃', '로그아웃할까요?', [
    { text: '아니오', style: 'cancel' },
    { text: '로그아웃', style: 'destructive', onPress: signOutWithCleanup },
  ]);
}

function Row({ icon, kind, title, sub, onPress }: { icon: keyof typeof Ionicons.glyphMap; kind: IconKind; title: string; sub?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      <Ionicons name={icon} size={20} color={iconTones[kind].fg} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {!!sub && <Text style={styles.rowSub}>{sub}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

export function MyPageScreen({ navigation }: any) {
  const user = useAuthStore((s) => s.session?.user);
  const memberships = useTeamStore((s) => s.memberships);
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const me = useTeamStore((s) => s.members.find((m) => m.userId === user?.id));
  const name = me?.displayName ?? (user?.user_metadata?.display_name as string | undefined) ?? '이름 없음';
  const provider = PROVIDER[user?.app_metadata?.provider ?? ''] ?? user?.app_metadata?.provider;

  return (
    <ScreenGradient>
      <StackHeader title="마이페이지" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, styles.profile]}>
          <Avatar id={me?.id ?? user?.id ?? 'me'} name={name} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{name}</Text>
            {!!user?.email && <Text style={styles.meta}>{user.email}</Text>}
            {!!provider && <Text style={styles.meta}>{provider}로 로그인</Text>}
          </View>
        </View>

        <Text style={styles.groupLabel}>내 팀</Text>
        <View style={styles.card}>
          {memberships.map((m, i) => (
            <View key={m.membershipId} style={[styles.team, i > 0 && styles.rule]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{m.team.name}</Text>
                <Text style={styles.rowSub}>{sportOf(m.team).label}</Text>
              </View>
              {m.membershipId === activeTeam?.membershipId && <View><ToneChip tone="green" label="보는 중" /></View>}
              <View><ToneChip tone="neutral" label={m.role === 'admin' ? '총무' : '멤버'} /></View>
            </View>
          ))}
        </View>

        <Text style={styles.groupLabel}>앱</Text>
        <View style={styles.card}>
          <Row icon="settings-outline" kind="settings" title="설정" sub="알림·위치 권한 · 약관 · 앱 정보 · 계정 삭제" onPress={() => navigation.navigate('AppSettings')} />
          {activeTeam?.role === 'admin' && (
            <>
              <View style={styles.rule} />
              <Row icon="people-outline" kind="people" title="팀 설정" sub="정기모임 · 회비 · 실력 레벨 · 게스트" onPress={() => navigation.navigate('TeamSettings')} />
            </>
          )}
        </View>

        <Pressable onPress={confirmSignOut} style={({ pressed }) => [styles.signOut, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={18} color={colors.textMuted} />
          <Text style={styles.signOutText}>로그아웃</Text>
        </Pressable>
      </ScrollView>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 24, paddingBottom: 64, gap: 8 },
  card: { ...glass, paddingHorizontal: 16 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16 },
  name: { color: colors.text, ...font.section },
  meta: { color: colors.textMuted, ...font.meta },
  groupLabel: { color: colors.textDim, ...font.label, marginTop: 8, marginLeft: 8 },
  team: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 60, paddingVertical: 8 },
  rule: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowTitle: { color: colors.textStrong, ...font.rowTitle, ...font.cardTitle },
  rowSub: { color: colors.textDim, ...font.meta },
  signOut: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: size.touch, marginTop: 16 },
  signOutText: { color: colors.textMuted, ...font.control },
});
