// 팀 균형 요약 — 팀장이 팀을 나눈 뒤 편성 아래에 본다. 팀원 화면에는 그리지 않고, 팀원 기기에는 계산할 레벨도 없다.
import { StyleSheet, View } from 'react-native';
import { ToneChip } from '../../components/ToneChip';
import { Text } from '../../components/nativeText';
import { Kit } from '../../kickday/Kit';
import { isKeeper } from '../../lib/sport';
import { colors, font, radius, raised } from '../../theme';
import type { TeamMemberWithProfile } from '../team/services/teamService';
import { RULES, gapOf, playerOf, scoreOf, teamAverages } from './skillLevel';

export function BalanceCard({ members, teams }: { members: TeamMemberWithProfile[]; teams: { label: string; ids: string[] }[] }) {
  const ids = teams.flatMap((t) => t.ids);
  const of = (id: string) => members.find((m) => m.id === id);
  const unknown = ids.filter((id) => scoreOf(of(id)) === null).length;
  if (unknown === ids.length) return null; // 아무 레벨도 없으면 모두 3점이라 늘 '비슷해요'가 된다
  const averages = teamAverages(ids.map((id) => playerOf(id, members)), teams.flatMap((t) => t.ids.map((id) => ({ teamMemberId: id, groupLabel: t.label }))), teams.map((t) => t.label));
  const counts = teams.map((t) => t.ids.length);
  const even = Math.min(...counts) > 0 && Math.max(...counts) - Math.min(...counts) <= 1 && gapOf(averages) <= RULES.even + 1e-9;
  const noKeeper = teams.filter((t) => t.ids.length > 0 && !t.ids.some((id) => isKeeper(of(id)?.position)));
  const notes = [
    noKeeper.length === 0 ? '팀마다 골키퍼가 있어요.' : noKeeper.length < teams.length && `${noKeeper.map((t) => t.label).join('·')}팀에는 골키퍼가 없어요.`,
    ids.some((id) => of(id)?.skillTag) && '실력 상은 4, 중은 3, 하는 2로 계산해요.',
    unknown > 0 && `${ids.some((id) => of(id)?.skillTag) ? '실력' : '레벨'}이 없는 ${unknown}명은 3으로 봤어요.`,
    '팀장 화면에만 보여요.',
  ].filter(Boolean).join('\n');
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>팀 균형</Text>
        <View><ToneChip tone={even ? 'green' : 'amber'} label={even ? '비슷해요' : '차이가 있어요'} /></View>
      </View>
      {averages.map((t, i) => (
        <View key={t.label} accessible accessibilityLabel={`${t.label}팀 ${t.count}명${t.count ? `, 평균 ${t.average.toFixed(1)}` : ''}`} style={styles.team}>
          <Kit index={i} text={t.label} size={24} />
          <View style={styles.bar}><View style={[styles.fill, { width: `${(t.average / 5) * 100}%` }]} /></View>
          <Text style={styles.value}>{t.count}명{t.count > 0 && ` · 평균 ${t.average.toFixed(1)}`}</Text>
        </View>
      ))}
      <Text style={styles.note}>{notes}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...raised, gap: 8, marginTop: 16, padding: 16, borderRadius: radius.card, backgroundColor: colors.card },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  team: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.modalRaised, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
  value: { minWidth: 96, textAlign: 'right', color: colors.text, ...font.sub, ...font.num, lineHeight: 24 },
  note: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 16 },
});
