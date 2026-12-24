// 공개 경기(시안 73)로 들어가는 자리. 서버 기능이 아직 없어 목록을 흉내 내지 않고 그대로 알린다.
// ponytail: 묶음 9(73)에서 이 파일을 실제 화면으로 바꾼다.
import { ScrollView, StyleSheet } from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { ScreenGradient } from '../../components/ScreenGradient';
import { TabHeader } from '../../components/TabHeader';
import { size } from '../../theme';

export function DiscoverScreen({ navigation }: any) {
  return (
    <ScreenGradient>
      <TabHeader title="경기 찾기" hideTeam />
      <ScrollView contentContainerStyle={styles.body}>
        <EmptyState large icon="search" title="아직 찾을 수 있는 경기가 없어요" subtitle={"다른 팀과 함께 뛰는 공개 경기는 준비하고 있어요.\n우리 팀 경기는 일정에서 볼 수 있어요."} actionLabel="팀 일정 보기" actionIcon="calendar-days" onAction={() => navigation.navigate('Attendance')} />
      </ScrollView>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, justifyContent: 'center', paddingBottom: 72, paddingHorizontal: size.inset - 16 },
});
