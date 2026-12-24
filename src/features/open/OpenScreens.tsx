// 공개 경기(시안 73)·팀원 모집(시안 83)으로 들어가는 자리. 서버 기능이 아직 없어 목록이나 양식을 흉내 내지 않고 그대로 알린다.
// ponytail: 묶음 9(73)·8(83)에서 이 파일을 실제 화면으로 바꾼다.
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/EmptyState';
import { ScreenGradient } from '../../components/ScreenGradient';
import { StackHeader } from '../../components/StackHeader';
import { TabHeader } from '../../components/TabHeader';
import { colors, size } from '../../theme';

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

export function HiringScreen({ navigation }: any) {
  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="팀원 모집" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.body}>
        <EmptyState large icon="users-round" title="모집 글은 아직 올릴 수 없어요" subtitle={"모집 기능을 준비하고 있어요.\n지금은 초대 코드로 팀원을 부를 수 있어요."} actionLabel="초대 코드 보기" actionIcon="user-plus" onAction={() => navigation.popTo('Main', { screen: 'Team' })} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, justifyContent: 'center', paddingBottom: 72, paddingHorizontal: size.inset - 16 },
});
