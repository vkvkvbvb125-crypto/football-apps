// 회원 탈퇴 확인 (시안 67) — 팀마다 누구에게 넘어가는지 / 팀이 삭제되는지 보여 주고, 한 번 더 물은 뒤 지운다.
// 판단은 서버(account_deletion_plan)가 한다. 화면이 보여 준 계획을 삭제 요청에 그대로 돌려보내,
// 그 사이 팀장·멤버가 바뀌었으면 서버가 PLAN_CHANGED 로 거부하고 여기서 새 계획을 다시 보여 준다.
// 점검: node scripts/check-delete-account.mjs (예시 응답만 쓴다)
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ErrorRetry } from '../../components/ErrorRetry';
import { ListGroup, ListRow } from '../../components/ListGroup';
import { Pressable } from '../../components/Pressable';
import { PrimaryButton } from '../../components/PrimaryButton';
import { Sheet } from '../../components/Sheet';
import { Pulse, Skeleton } from '../../components/Skeleton';
import { ToneChip } from '../../components/ToneChip';
import { Text } from '../../components/nativeText';
import { confirmThen } from '../../lib/confirm';
import { OFFLINE_MESSAGE } from '../../lib/online';
import { supabase } from '../../lib/supabase';
import { useLock } from '../../lib/useLock';
import { colors, font, size } from '../../theme';
import type { AccountDeletionTeam } from '../../types/database';
import { useSettlementStore } from '../settlement/stores/settlementStore';
import { OPEN_SETTLEMENT_NOTE, PAST_SETTLEMENT_NOTE } from '../settlement/utils/leaving';
import { useTeamStore } from '../team/stores/teamStore';

function teamNote(t: AccountDeletionTeam): string {
  if (t.action === 'handover') {
    const rest = t.other_admins > 1 ? ` 다른 팀장 ${t.other_admins - 1}명도 그대로예요.` : '';
    return `팀장 ${t.heir_name}님에게 넘어가요.${rest} 팀과 기록은 남아요.`;
  }
  return t.other_members > 0
    ? `이어받을 다른 팀장이 없어 팀과 모든 기록이 삭제돼요. 다른 멤버 ${t.other_members}명도 더 이상 볼 수 없어요.`
    : '나 혼자인 팀이라 팀과 모든 기록이 삭제돼요.';
}

const UNSURE = '연결이 끊겨 탈퇴됐는지 확인하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.';

/** 서버에 이 계정이 더 없는가 — 삭제는 됐는데 응답을 못 받았을 때 */
async function accountGone() {
  const { error } = await supabase.auth.getUser();
  return error?.code === 'user_not_found';
}
/** 서버 계정은 이미 없으니 기기 세션만 지운다. 세션이 사라지면 RootNavigator 가 자료를 비우고 로그인 화면으로 간다 */
const leave = () => supabase.auth.signOut({ scope: 'local' });

export function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const navigation = useNavigation<any>();
  const memberships = useTeamStore((s) => s.memberships);
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const settlement = useSettlementStore((s) => s.current);
  const [plan, setPlan] = useState<AccountDeletionTeam[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const unsure = useRef(false);
  const lock = useLock();
  const deleting = lock.busy('delete');

  const load = async () => {
    setPlan(null);
    setLoadFailed(false);
    const { data, error } = await supabase.rpc('account_deletion_plan');
    if (error) setLoadFailed(true);
    else setPlan(data);
  };
  useEffect(() => {
    void load();
    if (activeTeam) void useSettlementStore.getState().load(activeTeam.team.id, activeTeam.membershipId);
  }, []);

  const remove = (seen: AccountDeletionTeam[]) =>
    lock.run('delete', async () => {
      setNotice('');
      if (unsure.current && (await accountGone())) return void (await leave());
      const { error, status } = await supabase.rpc('delete_my_account', { p_plan: seen });
      if (!error) return void (await leave());
      if (error.message.includes('PLAN_CHANGED')) {
        setNotice('그 사이 팀의 팀장이나 멤버가 바뀌었어요. 아직 아무것도 삭제하지 않았으니 바뀐 내용을 다시 확인해 주세요.');
        return load();
      }
      if (error.message.includes(OFFLINE_MESSAGE)) return setNotice('인터넷에 연결되지 않아 탈퇴하지 않았어요. 연결되면 다시 눌러 주세요.');
      if (status > 0 && status < 502) return setNotice('탈퇴하지 못했어요. 계정과 팀은 그대로예요. 잠시 후 다시 시도해 주세요.');
      // 서버의 답을 받지 못했다(끊김·중간 서버 오류) — 지워졌는지 아닌지 단정하지 않는다
      if (await accountGone()) return void (await leave());
      unsure.current = true;
      setNotice(UNSURE);
    });

  const lost = plan?.filter((t) => t.action === 'delete') ?? [];
  const ask = () => {
    if (!plan || deleting) return;
    const teams = lost.length ? `${lost.map((t) => t.team_name).join(', ')} 팀과 그 팀의 모든 기록도 함께 삭제돼요. ` : '';
    confirmThen('회원 탈퇴', `계정을 삭제할까요? ${teams}되돌릴 수 없어요.`, lost.length ? '계정과 팀 삭제' : '계정 삭제', () => void remove(plan));
  };

  const close = () => {
    if (!deleting) onClose();
  };
  const goTo = (go: () => void) => () => {
    if (deleting) return;
    onClose();
    go();
  };
  const losesOthers = lost.some((t) => t.action === 'delete' && t.other_members > 0);
  const here = lost.find((t) => t.team_id === activeTeam?.team.id && t.action === 'delete' && t.other_members > 0);
  const asMember = plan ? memberships.filter((m) => m.role !== 'admin' && !plan.some((t) => t.team_id === m.team.id)) : [];

  return (
    <Sheet visible onClose={close} title="정말 탈퇴하시겠어요?">
      <Text style={styles.text}>탈퇴 전에 {memberships.some((m) => m.role === 'admin') ? '팀장 권한과 ' : ''}남은 정산을 확인해 주세요. 내 정보와 참석 투표, 정산 납부 기록이 지워지고 되돌릴 수 없어요.</Text>
      <Text style={styles.text}>{PAST_SETTLEMENT_NOTE} {OPEN_SETTLEMENT_NOTE} 득점·도움은 이름 없이 남아요.</Text>
      {!!notice && <Text style={styles.notice} accessibilityRole="alert">{notice}</Text>}

      <View style={styles.teams}>
        {loadFailed ? (
          <ErrorRetry message="팀이 어떻게 되는지 확인하지 못했어요" onRetry={load} />
        ) : !plan ? (
          <Pulse><View style={styles.wait} accessibilityLabel="불러오는 중"><Skeleton width="45%" height={16} /><Skeleton width="85%" /></View></Pulse>
        ) : (
          <>
            {plan.map((t) => <Team key={t.team_id} name={t.team_name} gone={t.action === 'delete'} note={teamNote(t)} />)}
            {asMember.map((m) => <Team key={m.team.id} name={m.team.name} note="팀은 그대로 남고, 멤버 목록에서 나만 빠져요." />)}
          </>
        )}
      </View>
      {losesOthers && !here && <Text style={styles.notice}>팀을 남기려면 탈퇴하기 전에 다른 멤버를 팀장으로 지정해 주세요.</Text>}

      <ListGroup plain>
        {here && <ListRow icon="shield" tile={false} title="팀장 권한 넘기기" sub={`${here.team_name} · 다른 멤버를 팀장으로 지정하면 팀이 남아요`} onPress={goTo(() => navigation.navigate('Members'))} />}
        {settlement && <ListRow icon="wallet" tile={false} title="진행 중인 정산 확인" sub={settlement.memo || activeTeam?.team.name} onPress={goTo(() => navigation.popTo('Main', { screen: 'Settlement' }))} />}
      </ListGroup>

      <PrimaryButton label="계속 이용하기" onPress={close} disabled={deleting} style={styles.stay} />
      <Pressable onPress={ask} disabled={!plan || deleting} accessibilityRole="button" accessibilityState={{ disabled: !plan || deleting, busy: deleting }} style={[styles.leave, (!plan || deleting) && styles.off]}>
        <Text style={styles.leaveText}>{deleting ? '탈퇴하는 중' : '회원 탈퇴'}</Text>
      </Pressable>
    </Sheet>
  );
}

function Team({ name, note, gone = false }: { name: string; note: string; gone?: boolean }) {
  return (
    <View style={styles.team}>
      <View style={styles.teamHead}>
        <Text style={styles.teamName}>{name}</Text>
        <View><ToneChip tone={gone ? 'red' : 'green'} label={gone ? '팀 삭제' : '팀 유지'} /></View>
      </View>
      <Text style={styles.text}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.textBody, ...font.sub, lineHeight: 20 },
  notice: { marginTop: 8, color: colors.goldText, ...font.sub, lineHeight: 20 },
  teams: { gap: 8, marginTop: 16, marginBottom: 8 },
  wait: { gap: 8, padding: 16 },
  team: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.modalRaised },
  teamHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamName: { flex: 1, color: colors.text, ...font.cardTitle, lineHeight: 24 },
  stay: { marginTop: 16 },
  leave: { minHeight: size.touch, marginTop: 8, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.6 },
  leaveText: { color: colors.danger, ...font.sub, lineHeight: 24 },
});
