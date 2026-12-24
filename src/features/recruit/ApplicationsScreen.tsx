// 가입 신청 관리 — Kickday 시안 84. 신청을 받을 서버가 아직 없어 들어오는 길은 숨겨 두었다(ClubScreen, recruitService.ready).
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../components/EmptyState';
import { ErrorRetry } from '../../components/ErrorRetry';
import { SectionTitle } from '../../components/ListGroup';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StackHeader } from '../../components/StackHeader';
import { showToast } from '../../components/Toast';
import { Text } from '../../components/nativeText';
import { confirmThen } from '../../lib/confirm';
import { errorText, useLock } from '../../lib/useLock';
import { useRefresh } from '../../lib/useRefresh';
import { colors, font, radius, raised, size } from '../../theme';
import { InviteSheet } from '../team/components/InviteSheet';
import { isTeamAdmin, useTeamStore } from '../team/stores/teamStore';
import { recruiting, type JoinRequest } from './recruitService';

export function ApplicationsScreen({ navigation }: NativeStackScreenProps<any>) {
  const active = useTeamStore((s) => s.activeTeam);
  const [inviting, setInviting] = useState(false);
  const isAdmin = active?.role === 'admin';
  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="가입 신청" onBack={navigation.goBack} />
      {!isAdmin ? (
        <EmptyState icon="shield" title="가입 신청은 팀장이 확인해요" />
      ) : recruiting.ready ? (
        <Requests key={active.team.id} teamId={active.team.id} />
      ) : (
        <EmptyState large icon="users" title="가입 신청은 아직 받을 수 없어요" subtitle={'신청과 승인 기능을 준비하고 있어요.\n지금은 초대 코드를 받은 사람이 바로 팀원이 돼요.'} actionLabel="초대 코드 보내기" actionIcon="user-plus" onAction={() => setInviting(true)} />
      )}
      {isAdmin && <InviteSheet visible={inviting} onClose={() => setInviting(false)} />}
    </SafeAreaView>
  );
}

function Requests({ teamId }: { teamId: string }) {
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const [list, setList] = useState<JoinRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const lock = useLock();
  const load = () => recruiting.requests(teamId).then(
    (rows) => { if (lock.alive()) { setList(rows); setFailed(false); } },
    () => { if (lock.alive()) setFailed(true); });
  const { refreshing, onRefresh } = useRefresh(load);
  useEffect(() => { void load(); }, []);

  const decide = (r: JoinRequest, accept: boolean) =>
    lock.run(r.id, async () => {
      try {
        const result = await recruiting.decide(r.id, accept);
        if (!isTeamAdmin(teamId)) return;
        setList((rows) => rows && rows.filter((x) => x.id !== r.id));
        if (accept) void loadMembers();
        showToast({ message: result === 'gone' ? '이미 처리됐거나 취소된 신청이에요' : accept ? `${r.name}님이 팀원이 됐어요` : `${r.name}님의 신청을 거절했어요` });
      } catch (e) {
        if (isTeamAdmin(teamId)) showToast({ message: errorText(e, '저장하지 못했어요. 다시 눌러 주세요') });
      }
    });

  if (!list) return failed ? <EmptyState large icon="cloud-off" title="가입 신청을 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={load} /> : <LoadingState />;
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
      {failed && <ErrorRetry message="새 신청을 불러오지 못했어요" onRetry={load} />}
      <SectionTitle title={`검토 대기 ${list.length}명`} />
      {list.length === 0 && <Text style={styles.none}>검토할 신청이 없어요.</Text>}
      {list.map((r) => {
        const about = [r.note, r.position].filter(Boolean).join(' · ');
        return (
          <View key={r.id} style={styles.panel}>
            <Text style={styles.name}>{r.name}</Text>
            {!!about && <Text style={styles.about}>{about}</Text>}
            <View style={styles.buttons}>
              <PrimaryButton quiet label="거절" accessibilityLabel={`${r.name} 거절`} disabled={lock.busy(r.id)} style={styles.half} onPress={() => confirmThen('가입 신청 거절', `${r.name}님의 신청을 거절할까요?`, '거절', () => void decide(r, false))} />
              <PrimaryButton label="승인" accessibilityLabel={`${r.name} 승인`} loading={lock.busy(r.id)} loadingLabel="저장 중" style={styles.half} onPress={() => decide(r, true)} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 24 },
  panel: { ...raised, marginBottom: 16, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  name: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  about: { color: colors.textMuted, ...font.sub, lineHeight: 16 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 16 },
  half: { flex: 1 },
  none: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center', paddingVertical: 24 },
});
