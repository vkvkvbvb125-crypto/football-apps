// 지난 정산 — Kickday 시안 47. 완료한 정산만 경기 달로 묶어 보여 준다.
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { StackHeader } from '../../../components/StackHeader';
import { ToneChip } from '../../../components/ToneChip';
import { Text } from '../../../components/nativeText';
import { colors, font, size } from '../../../theme';
import { useAttendanceStore } from '../../attendance/stores/attendanceStore';
import { useTeamStore } from '../../team/stores/teamStore';
import { headCount, useSettlementStore, type Settlement } from '../stores/settlementStore';

export function PastSettlementsScreen({ navigation }: NativeStackScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const { past, loaded, error, load } = useSettlementStore();
  const matches = useAttendanceStore((s) => s.matches);

  // 경기 날짜, 지워진 경기면 정산을 만든 날짜
  const rows = past
    .map((s) => ({ s, date: new Date(matches.find((m) => m.id === s.matchId)?.match_date ?? s.createdAt) }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  const thisYear = new Date().getFullYear();
  const months = new Map<string, Settlement[]>();
  for (const { s, date } of rows) {
    const key = `${date.getFullYear() === thisYear ? '' : `${date.getFullYear()}년 `}${date.getMonth() + 1}월`;
    months.set(key, [...(months.get(key) ?? []), s]);
  }
  const halves = new Set(rows.map(({ date }) => `${date.getFullYear()}년 ${date.getMonth() < 6 ? '상' : '하'}반기`));
  const total = past.reduce((t, s) => t + s.totalAmount, 0);

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="지난 정산" onBack={navigation.goBack} />
      {!activeTeam || (!loaded && !error) ? (
        <LoadingState />
      ) : error && past.length === 0 ? (
        <EmptyState large icon="cloud-off" title="지난 정산을 불러오지 못했어요" subtitle="네트워크를 확인하고 다시 시도해 주세요." actionLabel="다시 시도" onAction={() => load(activeTeam.team.id, activeTeam.membershipId)} />
      ) : past.length === 0 ? (
        <EmptyState large icon="receipt-text" title="아직 끝낸 정산이 없어요" subtitle="모두 납부한 정산을 완료하면 여기에 모여요." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ForestSurface>
            <Text style={styles.eyebrow}>{halves.size === 1 ? [...halves][0] : '전체 기간'}</Text>
            <Text style={styles.price}>{total.toLocaleString()}원</Text>
            <Text style={styles.kicker}>완료된 정산 {past.length}건</Text>
          </ForestSurface>
          {[...months].map(([month, list]) => (
            <ListSection key={month} month={month} list={list} />
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function ListSection({ month, list }: { month: string; list: Settlement[] }) {
  return (
    <>
      <SectionTitle title={month} />
      <ListGroup>
        {list.map((s) => (
          <ListRow key={s.id} icon="receipt-text" title={s.memo || '구장비 정산'} sub={`${s.totalAmount.toLocaleString()}원 · ${headCount(s)}명`} right={<ToneChip tone="green" label="완료" />} />
        ))}
      </ListGroup>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { paddingHorizontal: size.inset, paddingBottom: 24 },
  eyebrow: { color: colors.iconTile, fontSize: 11, lineHeight: 24, fontWeight: '800', letterSpacing: 1.2 },
  price: { marginTop: 8, color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6, ...font.num },
  kicker: { marginTop: 16, color: colors.textBody, ...font.sub, lineHeight: 24 },
});
