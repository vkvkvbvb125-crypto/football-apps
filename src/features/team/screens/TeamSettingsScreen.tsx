// 팀 설정 — Kickday 시안 63(오류는 64). 팀장만 연다. 이름과 정기 경기는 '변경 사항 저장'으로, 지역·계좌는 각 화면에서 바로 저장한다.
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { Field, FieldButton, FieldLabel } from '../../../components/Field';
import { FormScreen } from '../../../components/FormScreen';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Pressable } from '../../../components/Pressable';
import { StackHeader } from '../../../components/StackHeader';
import { TeamCrest } from '../../../components/TeamCrest';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { InviteSheet } from '../components/InviteSheet';
import { RegularMatchSheet, regularLabel, type Regular } from '../components/RegularMatchSheet';
import { fetchTeamSettings, upsertTeamSettings } from '../services/teamSettingsService';
import { isActiveTeam, useTeamStore } from '../stores/teamStore';
import { teamRegion } from '../utils/region';

export function TeamSettingsScreen({ navigation }: NativeStackScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const teamId = activeTeam?.team.id;
  const isAdmin = activeTeam?.role === 'admin';
  const [loaded, setLoaded] = useState<{ teamId: string; regular: Regular } | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!teamId || !isAdmin) return;
    let live = true; // 팀이 바뀐 뒤 늦게 온 이전 팀 설정이 새 팀 양식에 들어가지 않게
    setFailed(false);
    // 못 읽었는데 빈 양식을 보여 주면 저장할 때 원래 설정을 덮어쓴다 → 오류 화면으로 막는다
    fetchTeamSettings(teamId)
      .then((s) => live && setLoaded({ teamId, regular: { days: s?.defaultWeekdays ?? [], time: s?.defaultTime?.slice(0, 5) ?? null, capacity: s?.defaultCapacity ?? 12 } }))
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [teamId, isAdmin, retry]);

  if (teamId && isAdmin && loaded?.teamId === teamId) return <SettingsForm key={teamId} start={loaded.regular} navigation={navigation} />;
  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="팀 설정" onBack={navigation.goBack} />
      {!isAdmin ? (
        <EmptyState icon="shield" title="팀 설정은 팀장만 볼 수 있어요" />
      ) : failed ? (
        <>
          <View style={styles.scene}><EmptyState large icon="cloud-off" title="설정을 불러오지 못했어요" subtitle="기존 설정은 그대로 유지돼요." actionLabel="다시 시도" onAction={() => setRetry((n) => n + 1)} /></View>
          <Pressable onPress={() => navigation.popTo('Main', { screen: 'Team' })} accessibilityRole="button" style={styles.home}><Text style={styles.homeText}>팀 홈으로</Text></Pressable>
        </>
      ) : (
        <LoadingState />
      )}
    </SafeAreaView>
  );
}

const same = (a: Regular, b: Regular) => JSON.stringify(a) === JSON.stringify(b);

function SettingsForm({ start, navigation }: { start: Regular; navigation: NativeStackScreenProps<any>['navigation'] }) {
  const team = useTeamStore((s) => s.activeTeam!.team);
  const renameTeam = useTeamStore((s) => s.renameTeam);
  const [name, setName] = useState(team.name);
  const [savedRegular, setSavedRegular] = useState(start);
  const [regular, setRegular] = useState(start);
  const [sheet, setSheet] = useState<'invite' | 'regular' | null>(null);
  const lock = useLock();
  const saving = lock.busy('save');
  const renamed = name.trim() !== team.name;
  const moved = !same(regular, savedRegular);

  const leave = () => {
    if (saving || !(renamed || moved)) return navigation.goBack();
    confirmThen('저장하지 않고 나가기', '바꾼 내용이 저장되지 않아요. 그래도 나갈까요?', '나가기', navigation.goBack);
  };
  const submit = () => {
    if (!name.trim()) return showToast({ message: '팀 이름을 입력해 주세요' });
    if (!renamed && !moved) return showToast({ message: '바뀐 내용이 없어요' });
    return lock.run('save', async () => {
      try {
        if (moved) {
          await upsertTeamSettings(team.id, { defaultWeekdays: regular.days, defaultTime: regular.time, defaultCapacity: regular.capacity });
          setSavedRegular(regular); // 이름 저장만 실패하면 다음에는 이름만 다시 보낸다
        }
        if (renamed) await renameTeam(team.id, name.trim());
        if (!isActiveTeam(team.id)) return;
        navigation.goBack();
        showToast({ message: '팀 설정을 저장했어요' });
      } catch (e) {
        if (isActiveTeam(team.id)) showToast({ message: errorText(e, '저장하지 못했어요. 입력한 내용은 그대로 있어요'), duration: 3500 });
      }
    });
  };

  return (
    <>
      <FormScreen title="팀 설정" leave="back" onLeave={leave} submitLabel="변경 사항 저장" submitting={saving} onSubmit={submit}>
        <View style={styles.crest}><TeamCrest name={name || team.name} size={70} /></View>
        <FieldLabel>팀 이름</FieldLabel>
        <Field value={name} onChangeText={setName} editable={!saving} maxLength={30} placeholder="팀 이름" accessibilityLabel="팀 이름" />
        <FieldLabel>주 활동 지역</FieldLabel>
        <FieldButton label="주 활동 지역" value={teamRegion(team) || '지역을 골라 주세요'} onPress={() => !saving && navigation.navigate('Region')} />
        <SectionTitle title="팀 관리" action="지역 찾기" onAction={() => !saving && navigation.navigate('Region')} />
        <ListGroup>
          <ListRow icon="users" title="멤버와 역할" onPress={() => navigation.navigate('Members')} />
          <ListRow icon="link" title="초대 코드" onPress={() => setSheet('invite')} />
          <ListRow title="가입 방식" sub="초대 코드를 입력하면 승인 없이 바로 가입돼요." />
        </ListGroup>
        <View style={styles.gap} />
        <ListGroup>
          <ListRow icon="calendar-days" title="정기 경기" sub={regularLabel(regular)} onPress={saving ? undefined : () => setSheet('regular')} />
          <ListRow icon="landmark" title="입금 계좌" sub="정산을 만들 때 쓰는 계좌예요." onPress={() => navigation.navigate('SettlementAccount')} />
        </ListGroup>
      </FormScreen>
      <InviteSheet visible={sheet === 'invite'} onClose={() => setSheet(null)} />
      <RegularMatchSheet
        visible={sheet === 'regular'}
        value={regular}
        onClose={() => setSheet(null)}
        onChange={(v) => { setRegular(v); setSheet(null); }}
        onCreate={(params) => { setSheet(null); navigation.navigate('MatchForm', params); }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  scene: { flex: 1, justifyContent: 'center' },
  home: { alignSelf: 'center', justifyContent: 'center', minHeight: 48, paddingHorizontal: 16, marginBottom: 16 },
  homeText: { color: colors.textBody, ...font.body, lineHeight: 24 },
  crest: { alignItems: 'center', paddingVertical: 8 },
  gap: { height: 16 },
});
