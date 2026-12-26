// 입금 계좌 카드 + 번호 복사 — 정산 계좌 시트와 송금 방법(시안 49)이 같이 쓴다.
import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import type { Account } from '../stores/settlementStore';

export function AccountCard({ account }: { account: Account }) {
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(account.accountNo);
      setCopied('ok');
    } catch {
      setCopied('failed');
    }
  };
  return (
    <>
      <View style={styles.box}>
        <Text style={styles.name}>{account.bankName} · {account.accountHolder}</Text>
        <Text selectable style={styles.no}>{account.accountNo}</Text>
      </View>
      <PrimaryButton quiet icon={copied === 'ok' ? 'check' : 'copy'} label={copied === 'ok' ? '계좌번호를 복사했어요' : '계좌번호 복사'} onPress={copy} style={styles.copy} />
      {copied === 'failed' && <Text style={styles.failed}>복사하지 못했어요. 번호를 길게 눌러 복사해 주세요.</Text>}
    </>
  );
}

export function AccountSheet({ visible, onClose, account, onChange }: { visible: boolean; onClose: () => void; account: Account | null; onChange?: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="정산 계좌">
      {account && <AccountCard account={account} />}
      {onChange && (
        <>
          <Text style={styles.hint}>이 정산에 적힌 계좌예요. 바꾸면 다음 정산부터 새 계좌가 쓰여요.</Text>
          <PrimaryButton quiet label="다음 정산 계좌 바꾸기" onPress={onChange} style={styles.change} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: { padding: 16, borderRadius: 14, backgroundColor: colors.bgRoot },
  name: { color: colors.text, ...font.cardTitle, lineHeight: 24 },
  no: { marginTop: 8, color: colors.text, ...font.sheetTitle, ...font.num, lineHeight: 24 }, // 옮겨 적는 번호라 크게. 은행마다 자리가 달라 등록한 그대로 보인다
  copy: { marginTop: 16 },
  failed: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  change: { marginTop: 8 },
});
