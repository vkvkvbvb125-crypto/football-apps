// 공지사항 — Kickday 시안 58. 고정 공지·팀 투표·지난 공지. 작성·투표 만들기·삭제는 팀장에게만 보인다.
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { StackHeader } from '../../../components/StackHeader';
import { SwipeToDelete } from '../../../components/SwipeToDelete';
import { Text } from '../../../components/nativeText';
import { useRefresh } from '../../../lib/useRefresh';
import { colors, font, size } from '../../../theme';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { PollFormSheet } from '../../polls/components/PollFormSheet';
import { PollSheet } from '../../polls/components/PollSheet';
import { isPollOpen } from '../../polls/services/pollsService';
import { deferDelete, useHidden } from '../../../lib/deferredDelete';
import { usePollsStore } from '../../polls/stores/pollsStore';
import { useTeamStore } from '../../team/stores/teamStore';
import { AnnouncementFormSheet } from '../components/AnnouncementFormSheet';
import { useAnnouncementsStore } from '../stores/announcementsStore';

export function AnnouncementsScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const asked = (route.params as { poll?: string } | undefined)?.poll;
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const { announcements, loaded, error, loadAnnouncements } = useAnnouncementsStore();
  const { polls, loaded: pollsLoaded, error: pollError, loadPolls, deletePoll } = usePollsStore();
  const [sheet, setSheet] = useState<'write' | 'poll' | null>(null);
  const [voting, setVoting] = useState<string | null>(null);
  const reload = () => Promise.all([loadAnnouncements(), loadPolls()]);
  const { refreshing, onRefresh } = useRefresh(reload);
  const teamId = activeTeam?.team.id;
  const hidden = useHidden((s) => s.ids);
  useEffect(() => {
    setSheet(null);
    setVoting(null);
    void reload();
  }, [teamId]);
  useEffect(() => { if (asked) setVoting(asked); }, [asked]);

  const isAdmin = activeTeam?.role === 'admin';
  const pinned = announcements.find((a) => a.is_pinned);
  const rest = announcements.filter((a) => a !== pinned);
  const shownPolls = polls.filter((p) => !hidden.includes(p.id)).sort((a, b) => Number(isPollOpen(b)) - Number(isPollOpen(a)));
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.displayName;
  const openPost = (id: string) => navigation.navigate('Announcement', { id });

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="공지사항" onBack={navigation.goBack} right={isAdmin ? <PrimaryButton compact icon="plus" label="작성" accessibilityLabel="공지 작성" onPress={() => setSheet('write')} /> : undefined} />
      {!pollsLoaded || (!loaded && announcements.length === 0) ? (
        <LoadingState />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} colors={[colors.green]} />}>
          {error && announcements.length > 0 && <ErrorRetry message="새 공지를 불러오지 못했어요" onRetry={loadAnnouncements} />}
          {pinned ? (
            <ForestSurface>
              <Text style={styles.stamp}>고정 공지</Text>
              <Text style={styles.title}>{pinned.title}</Text>
              <Text style={styles.by}>{[nameOf(pinned.author_id), matchWhen(pinned.created_at).monthDay].filter(Boolean).join(' · ')}</Text>
              <PrimaryButton compact quiet arrow label="공지 보기" accessibilityLabel={`${pinned.title} 공지 보기`} onPress={() => openPost(pinned.id)} style={styles.open} />
            </ForestSurface>
          ) : announcements.length === 0 && (
            <View style={styles.empty}>
              {error
                ? <EmptyState icon="cloud-off" title="공지를 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" quiet={isAdmin /* 주 버튼은 머리 줄의 작성 */} onAction={reload} />
                : <EmptyState icon="megaphone" title="아직 올라온 공지가 없어요" subtitle={isAdmin ? '준비물이나 모이는 시간을 알려 보세요.' : '팀장이 공지를 올리면 여기에 모여요.'} quiet actionLabel={isAdmin ? '첫 공지 쓰기' : undefined} onAction={() => setSheet('write')} />}
            </View>
          )}
          {(isAdmin || shownPolls.length > 0 || pollError) && (
            <SectionTitle title="팀 투표" action={isAdmin ? '투표 만들기' : undefined} onAction={() => setSheet('poll')} />
          )}
          {shownPolls.length > 0 ? (
            <ListGroup>
              {shownPolls.map((p) => (
                <SwipeToDelete key={p.id} enabled={isAdmin} onDelete={() => deferDelete(p.id, () => deletePoll(p.id), '투표')}>
                  <ListRow icon="chart-no-axes-column" title={p.question} sub={`${p.responses.length}명 참여 · ${isPollOpen(p) ? '투표 중' : '마감'}`} onPress={() => setVoting(p.id)} />
                </SwipeToDelete>
              ))}
            </ListGroup>
          ) : pollError ? (
            <ErrorRetry message="투표를 불러오지 못했어요" onRetry={loadPolls} />
          ) : isAdmin && (
            <ListGroup><ListRow icon="chart-no-axes-column" title="진행 중인 투표가 없어요" sub="희망 시간이나 회식 날짜를 물어보세요." /></ListGroup>
          )}
          {rest.length > 0 && (
            <>
              <SectionTitle title="지난 공지" />
              <ListGroup>
                {rest.map((a) => <ListRow key={a.id} icon="megaphone" title={a.title} sub={`${matchWhen(a.created_at).monthDay}${a.is_pinned ? ' · 고정' : ''}`} onPress={() => openPost(a.id)} />)}
              </ListGroup>
            </>
          )}
        </ScrollView>
      )}
      <PollSheet id={voting} onClose={() => { setVoting(null); if (asked) navigation.setParams({ poll: undefined }); }} />
      {isAdmin && (
        <>
          <AnnouncementFormSheet visible={sheet === 'write'} onClose={() => setSheet(null)} />
          <PollFormSheet visible={sheet === 'poll'} onClose={() => setSheet(null)} />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 24 },
  stamp: { alignSelf: 'flex-start', overflow: 'hidden', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, color: colors.onGreen, backgroundColor: colors.green, fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: 0.4, transform: [{ skewX: '-6deg' }] },
  title: { marginTop: 16, color: colors.text, ...font.section },
  by: { marginTop: 8, color: colors.textBody, ...font.sub, lineHeight: 24 },
  open: { alignSelf: 'flex-start', marginTop: 8 },
  empty: { marginHorizontal: -16, paddingVertical: 24 },
});
