// src/features/profile/ProfileScreen.tsx — '내 정보' 탭 임시 화면
// ponytail: 시안 65(마이페이지)·87(내 정보: 레벨·경기 수·득점)이 아직 없어 이름·팀·계정 메뉴만 둔다. 87 구현 때 이 파일을 교체.
import { ScrollView, StyleSheet, View } from 'react-native';
import { ScreenGradient } from '../../components/ScreenGradient';
import { TabHeader } from '../../components/TabHeader';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { AccountLinks } from '../account/AccountLinks';
import { useTeamStore } from '../team/stores/teamStore';
import { signOutWithCleanup } from '../../lib/sessionCleanup';
import { color, layout } from '../../kickday/tokens';

export function ProfileScreen() {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const me = useTeamStore((s) => s.members.find((m) => m.id === s.activeTeam?.membershipId));
  return (
    <ScreenGradient>
      <TabHeader title="내 정보" hideTeam />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.name}>{me?.displayName ?? '내 계정'}</Text>
          <Text style={styles.sub}>{activeTeam ? `${activeTeam.team.name} · ${activeTeam.role === 'admin' ? '팀장' : '팀원'}` : ''}</Text>
        </View>
        <Pressable style={styles.row} onPress={signOutWithCleanup} accessibilityRole="button">
          <Text style={styles.rowText}>로그아웃</Text>
        </Pressable>
        <AccountLinks />
      </ScrollView>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.inset, gap: 12 },
  card: { backgroundColor: color.card, borderRadius: layout.cardRadius, padding: 18, gap: 4 },
  name: { color: color.text, fontSize: 20, fontWeight: '700' },
  sub: { color: color.secondary, fontSize: 13, fontWeight: '500' },
  row: { backgroundColor: color.card, borderRadius: layout.controlRadius, minHeight: layout.buttonHeight, justifyContent: 'center', paddingHorizontal: 18 },
  rowText: { color: color.text, fontSize: 15, fontWeight: '600' },
});
