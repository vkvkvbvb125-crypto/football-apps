// 계정 삭제 확인 시트 — 내가 팀장인 팀마다 누구에게 넘어가는지 / 팀이 삭제되는지 보여 주고 삭제한다.
// 판단은 서버(account_deletion_plan)가 한다. 화면이 보여 준 계획을 삭제 요청에 그대로 돌려보내,
// 그 사이 팀장·멤버가 바뀌었으면 서버가 PLAN_CHANGED 로 거부하고 여기서 새 계획을 다시 보여 준다.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { ErrorRetry } from '../../components/ErrorRetry';
import { Pressable } from '../../components/Pressable';
import { ToneChip } from '../../components/ToneChip';
import { Text } from '../../components/nativeText';
import { supabase } from '../../lib/supabase';
import { colors, font, glass, radius, size, tones } from '../../theme';
import type { AccountDeletionTeam } from '../../types/database';

function teamNote(t: AccountDeletionTeam): string {
  if (t.action === 'handover') {
    const rest = t.other_admins > 1 ? ` 다른 팀장 ${t.other_admins - 1}명도 그대로예요.` : '';
    return `팀장 ${t.heir_name}님에게 넘어가요.${rest} 팀과 기록은 남아요.`;
  }
  return t.other_members > 0
    ? `이어받을 다른 팀장이 없어 팀과 모든 기록이 삭제돼요. 다른 멤버 ${t.other_members}명도 더 이상 볼 수 없어요.`
    : '나 혼자인 팀이라 팀과 모든 기록이 삭제돼요.';
}

export function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const [plan, setPlan] = useState<AccountDeletionTeam[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setPlan(null);
    setLoadFailed(false);
    const { data, error } = await supabase.rpc('account_deletion_plan');
    if (error) setLoadFailed(true);
    else setPlan(data);
  };
  useEffect(() => {
    load();
  }, []);

  const handleDelete = async () => {
    if (!plan || deleting) return;
    setNotice('');
    setDeleting(true);
    const { error } = await supabase.rpc('delete_my_account', { p_plan: plan });
    if (!error) {
      // 서버 계정은 이미 없음 → 기기 세션만 지운다 (세션이 사라지면 RootNavigator가 로그인 화면으로)
      await supabase.auth.signOut({ scope: 'local' });
      return;
    }
    if (error.message.includes('PLAN_CHANGED')) {
      setNotice('그 사이 팀의 팀장이나 멤버가 바뀌었어요. 아직 아무것도 삭제하지 않았으니 바뀐 내용을 다시 확인해주세요.');
      await load();
    } else {
      setNotice('계정을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.');
    }
    setDeleting(false);
  };

  const close = () => {
    if (!deleting) onClose();
  };
  const losesTeam = !!plan?.some((t) => t.action === 'delete');
  const losesSharedTeam = !!plan?.some((t) => t.action === 'delete' && t.other_members > 0);
  const blocked = !plan || deleting;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable scaleOnPress={false} style={styles.backdrop} onPress={close} accessibilityRole="button" accessibilityLabel="닫기" />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>계정을 삭제할까요?</Text>
          <Text style={styles.body}>
            프로필, 팀 멤버 정보, 출석 투표, 내 정산 내역이 모두 지워져요. <Text style={styles.strong}>삭제하면 되돌릴 수 없어요.</Text>
          </Text>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
            {!!notice && <Text style={styles.notice} accessibilityRole="alert">{notice}</Text>}
            {loadFailed ? (
              <ErrorRetry message="팀이 어떻게 되는지 확인하지 못했어요" onRetry={load} />
            ) : !plan ? (
              <ActivityIndicator color={colors.green} accessibilityLabel="불러오는 중" />
            ) : (
              plan.map((t) => (
                <View key={t.team_id} style={styles.team}>
                  <View style={styles.teamHead}>
                    <Text style={styles.teamName}>{t.team_name}</Text>
                    <ToneChip tone={t.action === 'delete' ? 'red' : 'green'} label={t.action === 'delete' ? '팀 삭제' : '팀 유지'} />
                  </View>
                  <Text style={styles.body}>{teamNote(t)}</Text>
                </View>
              ))
            )}
            {losesSharedTeam && <Text style={styles.hint}>팀을 남기고 싶다면 삭제하기 전에 멤버 목록에서 다른 멤버를 팀장으로 임명해주세요.</Text>}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable accessibilityRole="button" onPress={close} disabled={deleting} style={[styles.btn, styles.cancel]}>
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: blocked, busy: deleting }}
              onPress={handleDelete}
              disabled={blocked}
              style={[styles.btn, styles.delete, blocked && { opacity: 0.6 }]}
            >
              <Text style={styles.deleteText}>{deleting ? '삭제 중…' : losesTeam ? '계정과 팀 삭제' : '계정 삭제'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderColor: colors.border,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 26,
    gap: 14,
  },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.borderControlStrong, marginBottom: 4 },
  title: { color: colors.text, ...font.sheetTitle },
  body: { color: colors.textBody, ...font.body, lineHeight: 20 },
  strong: { color: colors.danger, fontWeight: '800' },
  notice: { color: colors.goldText, ...font.body, lineHeight: 20 },
  hint: { color: colors.textDim, ...font.meta, lineHeight: 18 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  list: { gap: 12 },
  team: { ...glass, padding: 14, gap: 8 },
  teamHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '800' },
  footer: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, minHeight: size.control, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: colors.cardAlt, borderColor: colors.border },
  cancelText: { color: colors.textStrong, fontSize: 14, fontWeight: '700' },
  delete: { backgroundColor: tones.red.bg, borderColor: tones.red.line },
  deleteText: { color: colors.danger, fontSize: 14, fontWeight: '800' },
});
