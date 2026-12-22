// 약관·개인정보처리방침 링크 + 계정 삭제 (스토어 정책: 앱 안에서 계정 삭제 가능해야 함)
import { useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { supabase } from '../../lib/supabase';
import { BiometricToggle } from '../auth/components/BiometricToggle';
import { colors } from '../../theme';

export const TERMS_URL = 'https://kickday.app/terms';
export const PRIVACY_URL = 'https://kickday.app/privacy';

function ask(title: string, message: string, yesLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: '취소', style: 'cancel', onPress: () => resolve(false) },
      { text: yesLabel, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) })
  );
}

function tell(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

/** 서버 오류 → 사용자 문구. LAST_ADMIN:<팀이름> 은 team_members_guard_last_admin 트리거(다른 멤버가 있는 팀의 유일한 총무). */
export function deleteErrorMessage(message: string): string {
  const m = message.match(/LAST_ADMIN:(.+)/);
  if (m) return `'${m[1].trim()}' 팀의 총무가 나뿐이에요.\n다른 멤버를 총무로 임명한 뒤 다시 시도해주세요.`;
  return '계정을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.';
}

export function AccountLinks() {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    const ok = await ask(
      '계정 삭제',
      '프로필, 팀 멤버 정보, 출석 투표, 정산 내역이 모두 지워지고 되돌릴 수 없어요.\n나 혼자인 팀은 팀째 삭제돼요.',
      '삭제'
    );
    if (!ok) return;
    setDeleting(true);
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      setDeleting(false);
      tell('계정 삭제', deleteErrorMessage(error.message));
      return;
    }
    // 서버 계정은 이미 없음 → 기기 세션만 지운다 (세션이 사라지면 RootNavigator가 로그인 화면으로)
    await supabase.auth.signOut({ scope: 'local' });
  };

  return (
    <>
      <BiometricToggle />
      <View style={styles.row}>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} accessibilityRole="link" hitSlop={8}>
          <Text style={styles.link}>이용약관</Text>
        </Pressable>
        <Text style={styles.dot}>·</Text>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} accessibilityRole="link" hitSlop={8}>
          <Text style={styles.link}>개인정보처리방침</Text>
        </Pressable>
        <Text style={styles.dot}>·</Text>
        <Pressable onPress={handleDelete} disabled={deleting} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.link, styles.danger]}>{deleting ? '삭제 중…' : '계정 삭제'}</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 12 },
  link: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  danger: { color: colors.danger },
  dot: { color: colors.textDim, fontSize: 12 },
});
