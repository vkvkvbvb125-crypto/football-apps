// 비밀번호 찾기 (시안 15) — 재설정 링크를 메일로 보낸다. 가입한 이메일인지 아닌지는 어디서도 알려 주지 않는다.
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { FormScreen } from '../../../components/FormScreen';
import { Lead } from '../../../components/Lead';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { EmailField } from '../components/AuthFields';
import { SentNotice } from '../components/SentNotice';
import { isValidEmail } from '../email';
import { resetPassword } from '../services/authService';

export function ForgotPasswordScreen({ navigation, route }: any) {
  const [email, setEmail] = useState<string>(route.params?.email ?? '');
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const lock = useLock();

  const submit = () => {
    setTried(true);
    if (!isValidEmail(email)) return;
    void lock.run('send', async () => {
      setError('');
      try {
        await resetPassword(email);
        setSent(true);
      } catch (e) {
        setError(errorText(e, '메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요'));
      }
    });
  };
  const again = () => { setSent(false); setTried(false); };

  if (sent) {
    return (
      <FormScreen key="sent" title="비밀번호 찾기" leave="back" onLeave={again} submitLabel="로그인으로 돌아가기" onSubmit={() => navigation.popTo('Login')}
        footer={<Pressable accessibilityRole="button" onPress={again} style={styles.again}><Text style={styles.againText}>다시 보내기</Text></Pressable>}>
        <SentNotice title="메일함을 확인해 주세요" sub="킥데이에 가입한 이메일이라면 재설정 링크가 도착해요. 이 휴대폰에서 링크를 눌러 주세요." email={email.trim()} hint="메일이 보이지 않으면 스팸함도 확인해 주세요. 카카오나 네이버로 시작했다면 비밀번호가 없으니 간편 로그인을 이용해 주세요." />
      </FormScreen>
    );
  }
  return (
    <FormScreen title="비밀번호 찾기" leave="back" onLeave={navigation.goBack} submitLabel="재설정 링크 받기" submitting={lock.busy('send')} submittingLabel="보내는 중" onSubmit={submit} error={error}>
      <Lead icon="mail" title="재설정 링크를 보내드려요" sub="가입한 이메일 주소를 확인해 주세요." />
      <EmailField value={email} onChangeText={(t) => { setEmail(t); setError(''); }} checked={tried} returnKeyType="send" onSubmitEditing={submit} />
      <Text style={styles.hint}>메일이 보이지 않으면 스팸함도 확인해 주세요.</Text>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  hint: { marginTop: 16, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  again: { alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: -8 },
  againText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
});
