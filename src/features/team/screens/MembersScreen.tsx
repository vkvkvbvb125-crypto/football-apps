// 멤버 관리(시안 55)와 검색(56·57) — 검색어가 있으면 같은 화면이 검색 모드로 바뀐다. 팀원에게는 명단만 보인다.
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { SearchField } from '../../../components/SearchField';
import { StackHeader } from '../../../components/StackHeader';
import { Text } from '../../../components/nativeText';
import { useRefresh } from '../../../lib/useRefresh';
import { colors, font, size } from '../../../theme';
import { InviteSheet } from '../components/InviteSheet';
import { MemberRow, findMembers } from '../components/MemberRow';
import { MemberSheet } from '../components/MemberSheet';
import { useTeamStore } from '../stores/teamStore';

export function MembersScreen({ navigation }: NativeStackScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const failed = useTeamStore((s) => s.membersFailed);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const { refreshing, onRefresh } = useRefresh(loadMembers);
  const teamId = activeTeam?.team.id;
  useEffect(() => {
    setQuery('');
    setPicked(null);
    setInviting(false);
    void loadMembers();
  }, [teamId]);
  const isAdmin = activeTeam?.role === 'admin';
  const searching = !!query.trim();
  const shown = findMembers(members, query);

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader
        title={searching ? '멤버 검색' : isAdmin ? '멤버 관리' : '팀 멤버'}
        onBack={navigation.goBack}
        right={searching ? (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="검색 닫기" style={styles.close}><Text style={styles.closeText}>닫기</Text></Pressable>
        ) : isAdmin ? <PrimaryButton compact label="초대" accessibilityLabel="팀원 초대" onPress={() => setInviting(true)} /> : undefined}
      />
      {members.length === 0 ? (
        failed ? <EmptyState icon="cloud-off" title="멤버를 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" actionIcon="refresh-cw" onAction={loadMembers} /> : <LoadingState />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
          <SearchField value={query} onChangeText={setQuery} label="멤버 검색" placeholder="이름으로 검색" />
          <SectionTitle title={searching ? '검색 결과' : '전체 멤버'} count={searching ? undefined : members.length} />
          {shown.map((m, i) => <MemberRow key={m.id} manage={isAdmin} member={m} isMe={m.id === activeTeam?.membershipId} first={i === 0} onPress={() => setPicked(m.id)} />)}
          {shown.length === 0 && (
            <>
              <Text style={styles.none}>일치하는 멤버가 없어요.</Text>
              <View style={styles.empty}><EmptyState icon="search-x" title="다른 이름으로 찾아보세요" subtitle="띄어쓰기나 이름을 확인해 주세요." actionLabel="검색어 지우기" quiet onAction={() => setQuery('')} /></View>
            </>
          )}
        </ScrollView>
      )}
      <MemberSheet id={picked} onClose={() => setPicked(null)} />
      {isAdmin && <InviteSheet visible={inviting} onClose={() => setInviting(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 24 },
  close: { alignItems: 'flex-end', justifyContent: 'center' },
  closeText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  none: { color: colors.textBody, ...font.body, lineHeight: 24, textAlign: 'center' },
  empty: { flex: 1, justifyContent: 'center', marginHorizontal: -16 },
});
