// 마이페이지 (시안 65) — 내 정보(87)의 '프로필과 팀 설정', 팀 탭의 '내 정보'에서 들어온다.
import { useId, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';
import { initialOf } from '../../components/Avatar';
import { ForestSurface } from '../../components/ForestSurface';
import { IconButton } from '../../components/IconButton';
import { ListGroup, ListRow, SectionTitle } from '../../components/ListGroup';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Sheet } from '../../components/Sheet';
import { StackHeader } from '../../components/StackHeader';
import { showToast } from '../../components/Toast';
import { ToneChip } from '../../components/ToneChip';
import { Text } from '../../components/nativeText';
import { signOutWithCleanup } from '../../lib/sessionCleanup';
import { useLock } from '../../lib/useLock';
import { Icon } from '../../kickday/Icon';
import { colors, font, size } from '../../theme';
import { useAuthStore } from '../auth/stores/authStore';
import { useTeamStore } from '../team/stores/teamStore';

/** 이름 첫 글자를 넣은 빗금 원 (.bubble) */
function Bubble({ name }: { name: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={styles.bubble} accessible={false}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 76 76">
        <Defs><ClipPath id={id}><Circle cx={38} cy={38} r={34} /></ClipPath></Defs>
        <Circle cx={38} cy={38} r={36} stroke="#fff" strokeOpacity={0.07} strokeWidth={4} fill="none" />
        <Circle cx={38} cy={38} r={34} fill={colors.heroTop} />
        <G clipPath={`url(#${id})`}>
          {[0, 1, 2, 3, 4].map((i) => <Path key={i} d={`M${i * 24 - 30} 76 L${i * 24 + 2} 0 h11 L${i * 24 - 19} 76 Z`} fill="#fff" fillOpacity={0.07} />)}
        </G>
      </Svg>
      <Text maxFontSizeMultiplier={1} style={styles.initial}>{initialOf(name)}</Text>
    </View>
  );
}

export function MyPageScreen({ navigation }: any) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const teams = useTeamStore((s) => s.memberships);
  const [choosing, setChoosing] = useState(false);
  const me = useTeamStore((s) => s.members.find((m) => m.id === s.activeTeam?.membershipId));
  const email = useAuthStore((s) => s.session?.user.email);
  const lock = useLock();
  if (!activeTeam) return null;
  const isAdmin = activeTeam.role === 'admin';
  const name = me?.displayName ?? '내 계정';
  const tab = (screen: string) => navigation.popTo('Main', { screen });
  /** 고른 팀을 열고 팀 탭으로 */
  const open = (id: string, name: string) => {
    setChoosing(false);
    if (id !== activeTeam.team.id) {
      useTeamStore.getState().openTeam(id);
      showToast({ message: `팀을 바꿨어요 · ${name}` });
    }
    tab('Team');
  };
  const settings = () => navigation.navigate('AppSettings');

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="마이페이지" onBack={navigation.goBack} right={<IconButton icon="settings" label="설정" onPress={settings} />} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <ForestSurface style={styles.banner}>
          <Bubble name={name} />
          <Text style={styles.name}>{name}</Text>
          {!!email && <Text style={styles.email}>{email}</Text>}
          <View style={styles.rule} />
          <View style={styles.between}>
            <Text style={styles.team}>{activeTeam.team.name}</Text>
            <View><ToneChip tone={isAdmin ? 'green' : 'neutral'} label={isAdmin ? '팀장' : '팀원'} /></View>
          </View>
        </ForestSurface>

        <SectionTitle title="나의 활동" />
        <ListGroup>
          <ListRow icon="shield" title="내 팀" sub={`${teams.length}개 팀에 참여 중`} onPress={() => setChoosing(true)} />
          <ListRow icon="calendar-days" title="참석 일정" onPress={() => tab('Attendance')} />
          <ListRow icon="wallet" title="정산 내역" onPress={() => navigation.navigate('PastSettlements')} />
        </ListGroup>

        <SectionTitle title="관리" />
        <ListGroup>
          <ListRow icon="settings" title="앱 설정" onPress={settings} />
          {isAdmin && <ListRow icon="sliders-horizontal" title="팀 설정" onPress={() => navigation.navigate('TeamSettings')} />}
        </ListGroup>

        <View style={styles.grow} />
        <Pressable onPress={() => lock.run('out', signOutWithCleanup)} disabled={lock.busy('out')} accessibilityRole="button" accessibilityState={{ busy: lock.busy('out') }} style={styles.out}>
          <Icon name="log-out" size={18} color={colors.textMuted} />
          <Text style={styles.outText}>{lock.busy('out') ? '로그아웃하는 중' : '로그아웃'}</Text>
        </Pressable>
      </ScrollView>
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title="내 팀">
        <ListGroup plain>
          {teams.map(({ team, role }) => {
            const now = team.id === activeTeam.team.id;
            return <ListRow key={team.id} icon="shield" title={team.name} sub={role === 'admin' ? '팀장' : '팀원'} right={now && <ToneChip tone="green" label="보는 중" />} onPress={() => open(team.id, team.name)} />;
          })}
        </ListGroup>
        <PrimaryButton quiet icon="plus" label="다른 팀 만들기 · 참여하기" onPress={() => { setChoosing(false); navigation.navigate('JoinTeam'); }} style={styles.more} />
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 16 },
  banner: { padding: 18, paddingTop: 14 },
  bubble: { alignSelf: 'center', width: 76, height: 76, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  initial: { color: colors.green, fontSize: 31, fontWeight: '800', fontStyle: 'italic' },
  name: { color: colors.text, ...font.sheetTitle, lineHeight: 24, textAlign: 'center' },
  email: { marginTop: 4, color: colors.textBody, ...font.sub, lineHeight: 20, textAlign: 'center' },
  rule: { height: 1, marginTop: 16, marginBottom: 14, backgroundColor: '#FFFFFF17' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 24 },
  team: { flex: 1, color: colors.text, ...font.cardTitle, fontSize: 15, lineHeight: 24 },
  more: { marginTop: 16 },
  grow: { flex: 1, minHeight: 16 },
  out: { minHeight: size.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  outText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
