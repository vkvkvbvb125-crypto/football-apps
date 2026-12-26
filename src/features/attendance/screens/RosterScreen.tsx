// 참석 현황 — Kickday 시안 25. 홈 '참석 명단'과 일정의 '참석 명단 보기'에서 연다.
// 정원·대기는 resolveCapacity 그대로, 미응답 알림은 한 명이라도 푸시를 받았을 때만 '보냄'으로 바뀌고, 몇 명에게 갔는지 그대로 알린다.
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Avatar } from '../../../components/Avatar';
import { EmptyState } from '../../../components/EmptyState';
import { ForestSurface } from '../../../components/ForestSurface';
import { ProgressBar } from '../../../components/ProgressBar';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Segmented } from '../../../components/Segmented';
import { StackHeader } from '../../../components/StackHeader';
import { Text } from '../../../components/nativeText';
import { showToast } from '../../../components/Toast';
import { sportOf } from '../../../lib/sport';
import { colors, font, size } from '../../../theme';
import { useAuthStore } from '../../auth/stores/authStore';
import { notifyTeam } from '../../notifications/services/pushService';
import { notifyMessage } from '../../notifications/utils/notifyResult';
import { useTeamStore } from '../../team/stores/teamStore';
import { useAttendanceStore } from '../stores/attendanceStore';
import { resolveCapacity, seatText } from '../utils/capacity';
import { closingText, isVoteClosed, matchWhen } from '../utils/matchWhen';
import type { AttendanceStatus } from '../../../types/database';

type TabKey = AttendanceStatus | 'pending';
const TABS: [TabKey, string][] = [['attend', '참석'], ['undecided', '보류'], ['absent', '불참'], ['pending', '미응답']];

export function RosterScreen({ navigation, route }: NativeStackScreenProps<any>) {
  const matchId = (route.params as { matchId?: string } | undefined)?.matchId;
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const members = useTeamStore((s) => s.members);
  const loadMembers = useTeamStore((s) => s.loadMembers);
  const match = useAttendanceStore((s) => s.matches.find((m) => m.id === matchId));
  const myUserId = useAuthStore((s) => s.session?.user.id);
  const [tab, setTab] = useState<TabKey>('attend');
  const [remind, setRemind] = useState<'idle' | 'sending' | 'sent'>('idle');

  useEffect(() => {
    loadMembers();
  }, [activeTeam?.team.id]);

  const capacity = match?.capacity ?? sportOf(activeTeam?.team).capacity;
  const cap = useMemo(() => resolveCapacity(match?.votes ?? [], capacity, members.length), [match, capacity, members.length]);
  const lists = useMemo(() => {
    const by: Record<TabKey, typeof members> = { attend: [], undecided: [], absent: [], pending: [] };
    const status = new Map((match?.votes ?? []).map((v) => [v.team_member_id, v.status]));
    for (const m of members) by[status.get(m.id) ?? 'pending'].push(m);
    // 참석은 선착순(확정 → 대기) 그대로 보여 준다
    const order = [...cap.confirmed, ...cap.waitlist];
    by.attend.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return by;
  }, [match, members, cap]);

  if (!activeTeam || !match) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="참석 현황" onBack={navigation.goBack} />
        <EmptyState icon="calendar-days" title="경기를 찾을 수 없어요" subtitle="취소됐거나 다른 팀의 경기예요." />
      </SafeAreaView>
    );
  }

  const isAdmin = activeTeam.role === 'admin';
  const when = matchWhen(match.match_date);
  const closed = isVoteClosed(match);
  const shown = lists[tab];

  const remindIds = lists.pending.map((m) => m.userId).filter((id) => id !== myUserId); // 내게는 보내지 않는다

  const remindPending = async () => {
    setRemind('sending');
    try {
      const result = await notifyTeam(activeTeam.team.id, `${activeTeam.team.name} 참석 투표 독촉`, `${when.monthDay} 경기 참석 투표를 아직 안 하셨어요 — 지금 투표해주세요`, myUserId, remindIds, 'Attendance');
      setRemind(result.pushed > 0 ? 'sent' : 'idle');
      showToast({ message: notifyMessage(result), duration: 4000 });
    } catch {
      setRemind('idle');
      showToast({ message: '알림을 보내지 못했어요. 다시 눌러 주세요' });
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StackHeader title="참석 현황" onBack={navigation.goBack} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ForestSurface>
          <Text style={styles.when}>{when.date} · {when.time}</Text>
          <View style={styles.countRow}>
            <Text style={styles.confirmed}>참석 확정</Text>
            <Text style={styles.total}><Text style={styles.count}>{cap.attendCount}</Text> / {capacity}명</Text>
          </View>
          <ProgressBar now={cap.attendCount} max={capacity} />
          <Text style={styles.left}>{closed ? '투표 마감' : [seatText(cap, capacity, 0), closingText(match)].filter(Boolean).join(' · ')}</Text>
        </ForestSurface>

        <Segmented
          style={styles.tabs}
          accessibilityLabel="응답별로 보기"
          options={TABS.map(([key, label]) => ({ key, label: `${label} ${lists[key].length}` }))}
          value={tab}
          onChange={setTab}
        />

        {shown.length === 0 ? (
          <Text style={styles.empty}>{members.length === 0 ? '팀원 명단을 아직 불러오지 못했어요.' : '해당하는 팀원이 없어요.'}</Text>
        ) : (
          shown.map((m) => {
            const wait = cap.waitlist.indexOf(m.id) + 1;
            const role = [m.role === 'admin' ? '팀장' : m.id === activeTeam.membershipId ? '' : '멤버', m.id === activeTeam.membershipId ? '나' : ''].filter(Boolean).join(' · ');
            return (
              <View key={m.id} style={styles.row} accessible accessibilityLabel={`${m.displayName}, ${wait > 0 ? `대기 ${wait}번, ` : ''}${role}`}>
                <Avatar id={m.id} name={m.displayName} size={32} />
                <View style={styles.names}>
                  <Text style={styles.name} numberOfLines={1}>{m.displayName}</Text>
                  <Text style={[styles.role, wait > 0 && styles.wait]}>{wait > 0 ? `대기 ${wait}번` : role}</Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
      <View style={styles.footer}>
        {members.length === 0 || closed ? null : lists.pending.length === 0 ? (
          <Text style={styles.done}>모든 팀원이 투표했어요.</Text>
        ) : !isAdmin ? null : remindIds.length === 0 ? (
          <Text style={styles.done}>나만 아직 투표하지 않았어요.</Text>
        ) : (
          <PrimaryButton
            icon="bell"
            label={remind === 'sent' ? '알림을 보냈어요' : `미응답 ${remindIds.length}명에게 알림 보내기`}
            loadingLabel="보내는 중"
            loading={remind === 'sending'}
            done={remind === 'sent'}
            disabled={remind === 'sent'}
            accessibilityLabel={remind === 'sent' ? '미응답자에게 알림을 보냈어요' : `미응답자 ${remindIds.length}명에게 알림 보내기`}
            onPress={remindPending}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { paddingHorizontal: size.inset, paddingBottom: 16 },
  when: { color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  countRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  confirmed: { color: colors.text, ...font.section, fontSize: 18 },
  total: { color: colors.text, ...font.body, lineHeight: 40 },
  count: { ...font.num, fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -2 },
  left: { marginTop: 8, color: colors.textBody, ...font.sub, ...font.num, lineHeight: 24 },
  tabs: { marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  names: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  name: { flex: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  role: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  wait: { color: colors.gold },
  empty: { color: colors.textBody, ...font.body, lineHeight: 24, textAlign: 'center', paddingVertical: 32 },
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
  done: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
