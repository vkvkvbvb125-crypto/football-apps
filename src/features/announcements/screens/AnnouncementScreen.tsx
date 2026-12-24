// 공지 상세 — Kickday 시안 59. 연결된 경기와 '공지 확인'은 저장할 곳이 없어 넣지 않았다(계획 문서 §4).
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../../components/Avatar';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { IconButton } from '../../../components/IconButton';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { StackHeader } from '../../../components/StackHeader';
import { ToneChip } from '../../../components/ToneChip';
import { Text } from '../../../components/nativeText';
import { colors, font, size } from '../../../theme';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { useTeamStore } from '../../team/stores/teamStore';
import { AnnouncementFormSheet } from '../components/AnnouncementFormSheet';
import { useAnnouncementsStore } from '../stores/announcementsStore';

export function AnnouncementScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const id = (route.params as { id?: string } | undefined)?.id;
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  const { announcements, loaded, error, loadAnnouncements } = useAnnouncementsStore();
  const post = announcements.find((a) => a.id === id);
  const author = useTeamStore((s) => s.members.find((m) => m.id === post?.author_id));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!post) void loadAnnouncements(); }, [id]);
  const others = announcements.filter((a) => a !== post).slice(0, 3);

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="팀 공지" onBack={navigation.goBack} right={isAdmin && post ? <IconButton icon="pencil" label="공지 수정" onPress={() => setEditing(true)} /> : undefined} />
      {!post ? (
        !loaded ? <LoadingState />
          : error ? <EmptyState large icon="cloud-off" title="공지를 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={loadAnnouncements} />
            : <EmptyState large icon="megaphone" title="공지를 찾을 수 없어요" subtitle="삭제됐거나 다른 팀의 공지예요." actionLabel="공지 목록 보기" onAction={() => navigation.popTo('Announcements')} />
      ) : (
        <ScrollView key={post.id} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {post.is_pinned && <View style={styles.chip}><ToneChip tone="green" label="고정 공지" /></View>}
          <Text accessibilityRole="header" style={styles.title}>{post.title}</Text>
          <View style={styles.by}>
            {author && <Avatar id={author.id} name={author.displayName} size={32} />}
            <Text style={styles.name}>{author?.displayName ?? '이전 팀장'}</Text>
            <Text style={styles.when}>{[author && (author.role === 'admin' ? '팀장' : '팀원'), matchWhen(post.created_at).monthDay].filter(Boolean).join(' · ')}</Text>
          </View>
          <View style={styles.rule} />
          <Text selectable style={styles.body}>{post.body}</Text>
          {others.length > 0 && (
            <View style={styles.more}>
              <SectionTitle title="다른 공지" action="전체 보기" onAction={() => navigation.popTo('Announcements')} />
              <ListGroup>
                {others.map((a) => <ListRow key={a.id} icon="megaphone" title={a.title} sub={matchWhen(a.created_at).monthDay} onPress={() => navigation.setParams({ id: a.id })} />)}
              </ListGroup>
            </View>
          )}
        </ScrollView>
      )}
      {isAdmin && <AnnouncementFormSheet visible={editing && !!post} editing={post} onClose={() => setEditing(false)} onDeleted={() => { setEditing(false); navigation.goBack(); }} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 24 },
  chip: { alignSelf: 'flex-start' },
  title: { marginTop: 8, color: colors.text, ...font.lead },
  by: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 24 },
  name: { flexShrink: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  when: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  rule: { height: 1, marginVertical: 16, backgroundColor: colors.border },
  body: { marginTop: 8, color: colors.text, ...font.body, lineHeight: 24 },
  more: { marginTop: 24 },
});
