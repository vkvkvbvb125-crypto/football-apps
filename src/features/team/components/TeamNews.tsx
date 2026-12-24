// 팀 홈의 팀 공지 묶음 — 맨 위 공지와 진행 중인 투표 (팀장·팀원 같은 모습)
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { SkeletonCards } from '../../../components/Skeleton';
import { useAnnouncementsStore } from '../../announcements/stores/announcementsStore';
import { matchWhen } from '../../attendance/utils/matchWhen';
import { isPollOpen } from '../../polls/services/pollsService';
import { useHidden } from '../../../lib/deferredDelete';
import { usePollsStore } from '../../polls/stores/pollsStore';

/** 공지와 투표를 모두 읽었다(못 읽은 것도 포함). 그 전에 아래를 그리면 줄이 늘 때 버튼이 밀린다 */
export const useNewsKnown = () => {
  const notices = useAnnouncementsStore((s) => s.loaded);
  const polls = usePollsStore((s) => s.loaded);
  return notices && polls;
};

export function TeamNews({ navigation }: { navigation: any }) {
  const { announcements, error, loadAnnouncements } = useAnnouncementsStore();
  const hidden = useHidden((s) => s.ids);
  const poll = usePollsStore((s) => s.polls.find((p) => isPollOpen(p) && !hidden.includes(p.id)));
  const top = announcements[0];
  const known = useNewsKnown();
  return (
    <>
      <SectionTitle title="팀 공지" action="전체 보기" onAction={() => navigation.navigate('Announcements')} />
      {!top && error ? <ErrorRetry message="공지를 불러오지 못했어요" onRetry={loadAnnouncements} /> : !known ? <SkeletonCards count={1} /> : (
        <ListGroup>
          {top ? <ListRow icon="megaphone" title={top.title} sub={matchWhen(top.created_at).monthDay} onPress={() => navigation.navigate('Announcement', { id: top.id })} /> : <ListRow icon="megaphone" title="아직 올라온 공지가 없어요" />}
          {poll && <ListRow icon="chart-no-axes-column" title={poll.question} sub={`${poll.responses.length}명 참여 · 투표 중`} onPress={() => navigation.navigate('Announcements', { poll: poll.id })} />}
        </ListGroup>
      )}
    </>
  );
}
