// 실력 레벨 시안 미리보기 — 앱 번들에는 들어가지 않는다(앱 진입점은 index.ts). 저장·서버·소리·타이머 없음.
// 만들기: package.json main 을 잠시 scripts/skill-preview/index.tsx 로 바꿔 web 내보내기 → scripts/kickday-preview/shots.mjs 로 캡처. 순서는 docs/skill-level/design.md 끝에 있다.
// 주소: ?view=list|adjust|adjust-few|me|rate|board &teams=3(세 팀)
import { registerRootComponent } from 'expo';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { Sheet } from '../../src/components/Sheet';
import { StackHeader } from '../../src/components/StackHeader';
import { TeamBoard } from '../../src/features/assignment/components/TeamBoard';
import { groupLabelsFor } from '../../src/features/assignment/services/assignmentService';
import { useAssignmentStore } from '../../src/features/assignment/stores/assignmentStore';
import { BalanceCard, LevelAdjust, LevelListScreen, MyLevelScreen, RateScreen, type SkillPerson } from '../../src/features/skill/SkillScreens';
import { balanceTeams, teamAverages, type Placed } from '../../src/features/skill/skillLevel';
import { useTeamStore } from '../../src/features/team/stores/teamStore';
import { useAppFonts } from '../../src/lib/fonts';
import { colors, size } from '../../src/theme';
import { EXTRA, SAMPLE, resultOf, rosterOf } from './sample';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const view = params.get('view') ?? 'list';
const noop = () => {};
// 웹에서만 생기는 포커스 테두리가 캡처에 남지 않게
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '*{outline:none!important}' }));
const people: SkillPerson[] = SAMPLE.map((p) => ({ id: p.id, name: p.name, input: p, result: resultOf(p.id) }));
const person = (id: string) => people.find((p) => p.id === id)!;

function List({ open }: { open: string | null }) {
  const [id, setId] = useState(open);
  return (
    <>
      <LevelListScreen people={people} onOpen={setId} onApplyAll={noop} onBack={noop} />
      <Sheet visible={!!id} onClose={() => setId(null)} title={id ? person(id).name : ''}>{id && <LevelAdjust key={id} person={person(id)} onSave={() => setId(null)} />}</Sheet>
    </>
  );
}

// 팀 나누기: 실제 TeamBoard 에 표본 명단과 새 나누기 함수만 끼운다
const three = params.get('teams') === '3';
const roster = rosterOf(three ? 15 : 10);
const labels = groupLabelsFor(three ? 3 : 2);
const match = { id: 'g1', team_count: labels.length } as never;
const put = (rows: Placed) => useAssignmentStore.setState((s) => ({ assignments: [...s.assignments.filter((a) => !rows.some((r) => r.teamMemberId === a.team_member_id)), ...rows.map((r) => ({ match_id: 'g1', team_member_id: r.teamMemberId, group_label: r.groupLabel }))] as never }));
if (view === 'board') {
  useTeamStore.setState({ members: [...SAMPLE, ...EXTRA].map((p) => ({ id: p.id, userId: p.id, displayName: p.name, role: 'member', skillTag: null, position: null, avatarUrl: null })) });
  useAssignmentStore.setState({ loaded: true, loadAssignments: async () => {}, randomize: async () => put(balanceTeams(roster, labels)), place: async (_: string, rows: Placed) => put(rows), addGroup: async () => {}, removeLastGroup: async () => {} });
  put(balanceTeams(roster, labels));
}
function Board() {
  const placed = useAssignmentStore((s) => s.assignments).map((a) => ({ teamMemberId: a.team_member_id, groupLabel: a.group_label }));
  return (
    <SafeAreaView style={styles.root}>
      <StackHeader center title="팀 나누기" onBack={noop} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <BalanceCard teams={teamAverages(roster, placed, labels)} keepers />
        <TeamBoard match={match} confirmed={roster.map((p) => p.id)} edit />
      </ScrollView>
      <View style={styles.foot}><PrimaryButton label="편성 마치기" onPress={noop} /></View>
    </SafeAreaView>
  );
}

function Preview() {
  if (!useAppFonts()) return null;
  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        {view === 'me' ? <MyLevelScreen team="킥데이 FC" person={person('m5')} onEdit={noop} onBack={noop} />
          : view === 'rate' ? <RateScreen people={[person('m5'), person('m2'), person('m4')]} keeper="m2" onDone={noop} onBack={noop} />
            : view === 'board' ? <Board />
              : <List open={view === 'adjust' ? 'm4' : view === 'adjust-few' ? 'm7' : null} />}
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  body: { flexGrow: 1, paddingTop: 8, paddingHorizontal: size.inset, paddingBottom: 24 },
  foot: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
});
