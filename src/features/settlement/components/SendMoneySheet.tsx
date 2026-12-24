// 송금 방법 — Kickday 시안 49. 송금은 은행 앱에서 하고, 여기서는 계좌를 복사하고 보냈다고 알린다.
import { useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { Text } from '../../../components/nativeText';
import { colors, font } from '../../../theme';
import type { Account } from '../stores/settlementStore';
import { AccountCard } from './AccountSheet';

// 스킴은 실기기에서 아직 확인하지 못했다 — 열지 못하면 계좌만 복사된 상태로 알려 준다
const APPS: [string, (a: Account, amount: number) => string][] = [
  ['토스', (a, amount) => `supertoss://send?bank=${encodeURIComponent(a.bankName)}&accountNo=${encodeURIComponent(a.accountNo)}&amount=${amount}`],
  ['카카오뱅크', (a, amount) => `kakaobank://transfer?accountNo=${encodeURIComponent(a.accountNo)}&amount=${amount}`],
  ['국민은행', (a) => `kbbank://transfer?accountNo=${encodeURIComponent(a.accountNo)}`],
  ['신한은행', (a) => `shinhan-sr-ansimclick://transfer?accountNo=${encodeURIComponent(a.accountNo)}`],
];

interface Props {
  visible: boolean;
  onClose: () => void;
  account: Account | null;
  amount: number;
  saving: boolean;
  error: string | null;
  onSent: () => void;
}

export function SendMoneySheet({ visible, onClose, account, amount, saving, error, onSent }: Props) {
  const [notOpened, setNotOpened] = useState(false);
  const open = async (url: string) => {
    if (!account) return;
    setNotOpened(false);
    await Clipboard.setStringAsync(account.accountNo).catch(() => {});
    await Linking.openURL(url).catch(() => setNotOpened(true));
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="어떻게 송금할까요?">
      <Text style={styles.price}>{amount.toLocaleString()}원</Text>
      {account && <AccountCard account={account} />}
      {account && Platform.OS !== 'web' && (
        <View style={styles.apps}>
          {APPS.map(([name, url]) => (
            <PrimaryButton key={name} quiet compact label={name} accessibilityLabel={`${name} 앱 열기`} onPress={() => open(url(account, amount))} style={styles.app} />
          ))}
        </View>
      )}
      {notOpened && <Text style={styles.error}>앱을 열지 못했어요. 은행 앱을 직접 열어 주세요.</Text>}
      <Text style={styles.hint}>은행 앱에서 직접 송금한 후 아래 버튼을 눌러 주세요. 이 버튼으로 송금되지는 않아요.</Text>
      {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
      <PrimaryButton label="송금했어요" loading={saving} loadingLabel="알리는 중" onPress={onSent} style={styles.sent} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  price: { marginBottom: 16, color: colors.text, fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1.6, ...font.num },
  apps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  app: { flexGrow: 1 },
  hint: { marginTop: 8, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  sent: { marginTop: 24 },
});
