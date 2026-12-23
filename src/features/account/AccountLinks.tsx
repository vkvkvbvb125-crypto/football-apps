// 약관·개인정보처리방침 링크 + 계정 삭제 (스토어 정책: 앱 안에서 계정 삭제 가능해야 함)
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { colors } from '../../theme';
import { DeleteAccountSheet } from './DeleteAccountSheet';

export const TERMS_URL = 'https://kickday.app/terms';
export const PRIVACY_URL = 'https://kickday.app/privacy';

export function AccountLinks() {
  const [confirming, setConfirming] = useState(false);

  return (
    <View style={styles.row}>
      <Pressable onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} accessibilityRole="link" hitSlop={8}>
        <Text style={styles.link}>이용약관</Text>
      </Pressable>
      <Text style={styles.dot}>·</Text>
      <Pressable onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} accessibilityRole="link" hitSlop={8}>
        <Text style={styles.link}>개인정보처리방침</Text>
      </Pressable>
      <Text style={styles.dot}>·</Text>
      <Pressable onPress={() => setConfirming(true)} accessibilityRole="button" hitSlop={8}>
        <Text style={[styles.link, styles.danger]}>계정 삭제</Text>
      </Pressable>
      {confirming && <DeleteAccountSheet onClose={() => setConfirming(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 16 },
  link: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  danger: { color: colors.danger },
  dot: { color: colors.textDim, fontSize: 12 },
});
