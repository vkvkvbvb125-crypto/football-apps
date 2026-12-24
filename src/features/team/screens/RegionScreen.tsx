// 활동 지역 찾기 — Kickday 시안 62. 장소 검색 결과의 주소에서 시·군·구만 뽑아 보여 주고, 누르면 바로 저장한다.
import { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorRetry } from '../../../components/ErrorRetry';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { SearchField } from '../../../components/SearchField';
import { SkeletonCards } from '../../../components/Skeleton';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font, size } from '../../../theme';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { isActiveTeam, useTeamStore } from '../stores/teamStore';
import { useRegionSearch } from '../useRegionSearch';
import { regionsFrom, teamRegion, type Region } from '../utils/region';

export function RegionScreen({ navigation }: NativeStackScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  if (activeTeam?.role !== 'admin') {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="활동 지역 찾기" onBack={navigation.goBack} />
        <EmptyState icon="shield" title="팀장만 활동 지역을 바꿀 수 있어요" />
      </SafeAreaView>
    );
  }
  return <Picker key={activeTeam.team.id} team={activeTeam.team} goBack={navigation.goBack} />;
}

function Picker({ team, goBack }: { team: { id: string; name: string; home_place_name: string | null; home_address: string | null }; goBack: () => void }) {
  const matches = useAttendanceStore((s) => s.matches);
  const updateHomeLocation = useTeamStore((s) => s.updateHomeLocation);
  const lock = useLock();
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState('');
  const { asked, found, retry } = useRegionSearch(query);
  const current = teamRegion(team);

  // 검색 전에는 우리 팀이 경기한 곳의 지역
  const list = asked ? found : regionsFrom([...matches].reverse().filter((m) => m.team_id === team.id));

  const pick = (r: Region) =>
    lock.run('save', async () => {
      setSaving(r.name);
      try {
        await updateHomeLocation({ placeName: r.name, address: r.name, latitude: r.latitude, longitude: r.longitude });
        if (!isActiveTeam(team.id)) return;
        goBack();
        showToast({ message: `활동 지역을 ${r.name}로 바꿨어요` });
      } catch (e) {
        if (isActiveTeam(team.id)) showToast({ message: errorText(e, '활동 지역을 저장하지 못했어요. 다시 눌러 주세요'), duration: 3500 });
      } finally {
        setSaving('');
      }
    });

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="활동 지역 찾기" onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        <SearchField value={query} onChangeText={setQuery} label="활동 지역" placeholder="시·군·구로 검색" />
        <SectionTitle title="현재 활동 지역" />
        <ForestSurface>
          <Text style={styles.region}>{current || '아직 정하지 않았어요'}</Text>
          <Text style={styles.team}>{team.name}</Text>
        </ForestSurface>
        <SectionTitle title={asked || !list.length ? '지역 목록' : '우리 팀이 경기한 지역'} />
        {list === 'loading' ? (
          <SkeletonCards count={2} />
        ) : list === 'failed' ? (
          <ErrorRetry message="지역을 불러오지 못했어요" onRetry={retry} />
        ) : list.length === 0 ? (
          <Text style={styles.none}>{asked ? '일치하는 지역이 없어요.' : '시·군·구 이름을 검색해 골라 주세요.'}</Text>
        ) : (
          <ListGroup>
            {list.map((r) => {
              const now = r.name === current;
              return <ListRow key={r.name} icon="map-pin" title={r.name} value={now ? '현재' : saving === r.name ? '저장 중' : undefined} onPress={now || saving ? undefined : () => void pick(r)} />;
            })}
          </ListGroup>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 24 },
  region: { color: colors.text, ...font.section },
  team: { color: colors.textBody, ...font.sub, lineHeight: 16 },
  none: { paddingVertical: 24, color: colors.textMuted, ...font.body, lineHeight: 24, textAlign: 'center' },
});
