// 계좌 등록 — Kickday 시안 51(은행 고르기는 52). 팀 설정의 입금 계좌를 바꾼다. 이미 보낸 정산의 계좌는 그대로다.
import { useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptyState, LoadingState } from '../../../components/EmptyState';
import { Field, FieldLabel } from '../../../components/Field';
import { FormScreen } from '../../../components/FormScreen';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { StackHeader } from '../../../components/StackHeader';
import { showToast } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import { BankSheet } from '../components/BankSheet';
import { nextAccount, useSettlementStore } from '../stores/settlementStore';

export function SettlementAccountScreen({ navigation }: NativeStackScreenProps<any>) {
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const known = useSettlementStore((s) => s.account !== undefined);
  const loadAccount = useSettlementStore((s) => s.loadAccount);
  const teamId = activeTeam?.team.id;
  useEffect(() => {
    if (teamId && !known) loadAccount(teamId);
  }, [teamId, activeTeam?.role]);

  if (!teamId || activeTeam.role !== 'admin' || !known) {
    return (
      <SafeAreaView style={styles.root}>
        <StackHeader title="계좌 등록" onBack={navigation.goBack} />
        {teamId && activeTeam.role === 'admin' ? <LoadingState /> : <EmptyState icon="shield" title="팀장만 계좌를 바꿀 수 있어요" />}
      </SafeAreaView>
    );
  }
  return <AccountForm key={teamId} teamId={teamId} goBack={navigation.goBack} />;
}

function AccountForm({ teamId, goBack }: { teamId: string; goBack: () => void }) {
  const saveAccount = useSettlementStore((s) => s.saveAccount);
  const [start] = useState(() => nextAccount(useSettlementStore.getState()));
  const [bankName, setBank] = useState(start?.bankName ?? '');
  const [accountNo, setNo] = useState(start?.accountNo ?? '');
  const [accountHolder, setHolder] = useState(start?.accountHolder ?? '');
  const [picking, setPicking] = useState(false);
  const lock = useLock();

  const submit = () => {
    const account = { bankName: bankName.trim(), accountNo: accountNo.trim(), accountHolder: accountHolder.trim() };
    if (!account.bankName) return showToast({ message: '은행을 골라 주세요' });
    if (account.accountNo.replace(/-/g, '').length < 6) return showToast({ message: '계좌번호를 확인해 주세요' });
    if (!account.accountHolder) return showToast({ message: '예금주를 입력해 주세요' });
    return lock.run('save', async () => {
      try {
        await saveAccount(teamId, account);
        if (!isActiveTeam(teamId)) return;
        goBack();
        showToast({ message: '계좌를 저장했어요' });
      } catch (e) {
        if (isActiveTeam(teamId)) showToast({ message: errorText(e, '계좌를 저장하지 못했어요. 다시 시도해 주세요'), duration: 3500 });
      }
    });
  };

  return (
    <>
      <FormScreen title="계좌 등록" leave="back" onLeave={goBack} submitLabel="계좌 저장하고 돌아가기" submitting={lock.busy('save')} onSubmit={submit}>
        <Text accessibilityRole="header" style={styles.lead}>입금받을 계좌를 확인해 주세요</Text>
        <Text style={styles.desc}>정산을 요청하면 참여한 팀원에게 표시돼요.</Text>
        <SectionTitle title="입금 은행" />
        <ListGroup>
          <ListRow icon="landmark" title={bankName || '은행 고르기'} onPress={() => setPicking(true)} />
        </ListGroup>
        <FieldLabel>계좌번호</FieldLabel>
        <Field value={accountNo} onChangeText={(t) => setNo(t.replace(/[^0-9-]/g, ''))} keyboardType="numbers-and-punctuation" maxLength={24} autoCorrect={false} autoComplete="off" placeholder="숫자와 - 만 입력" accessibilityLabel="계좌번호" style={font.num} />
        <FieldLabel>예금주</FieldLabel>
        <Field value={accountHolder} onChangeText={setHolder} maxLength={20} autoCorrect={false} autoComplete="off" placeholder="통장에 적힌 이름" accessibilityLabel="예금주" />
        <Text style={styles.hint}>팀 설정에도 저장돼 다음 정산부터 쓰여요. 이미 요청한 정산의 계좌는 바뀌지 않아요.</Text>
      </FormScreen>
      <BankSheet visible={picking} value={bankName} onClose={() => setPicking(false)} onSelect={setBank} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  lead: { marginTop: 8, color: colors.text, ...font.lead },
  desc: { marginTop: 8, marginBottom: 16, color: colors.textBody, ...font.body, lineHeight: 24 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
