// 이메일 로그인 (시안 11). 성공하면 세션이 서면서 RootNavigator 가 다음 화면으로 바꾼다.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { tellTop } from '../../../components/Toast';
import { FormScreen } from '../../../components/FormScreen';
import { Lead } from '../../../components/Lead';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { loginAsked, useHandoff } from '../../../lib/handoff';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font, size } from '../../../theme';
import { CREDENTIAL_MISMATCH } from '../authErrors';
import { EmailField, FieldError, PasswordField } from '../components/AuthFields';
import { isValidEmail } from '../email';
import { knownSocials, readySocials, signInWithPassword } from '../services/authService';

export function EmailLoginScreen({ navigation, route }: any) {
  const [email, setEmail] = useState<string>(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [social, setSocial] = useState(() => knownSocials().list.length > 0);
  const passwordRef = useRef<TextInput>(null);
  const lock = useLock();
  const asking = useHandoff((s) => s.asking); // 간편 로그인이나 가입의 답을 기다리는 중에도 막는다
  const busy = useHandoff((s) => s.active || !!s.asking);
  const wrong = error === CREDENTIAL_MISMATCH;
  useEffect(() => { void readySocials().then((list) => lock.alive() && setSocial(list.length > 0)); }, []);

  const submit = () => {
    setTried(true);
    if (!isValidEmail(email) || !password || loginAsked()) return;
    void lock.run('login', async () => {
      setError('');
      await signInWithPassword(email, password).catch((e) => {
        const text = errorText(e, '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요');
        if (navigation.isFocused() && lock.alive()) setError(text);
        else tellTop(`이메일 로그인 실패 · ${text}`); // 다른 화면으로 갔으면 그 위에 알린다
      });
    });
  };
  const edit = (set: (t: string) => void) => (t: string) => { set(t); setError(''); };
  const link = (label: string, screen: string) => (
    <Pressable accessibilityRole="button" onPress={() => navigation.navigate(screen, { email: email.trim() })} style={styles.touch}><Text style={styles.link}>{label}</Text></Pressable>
  );

  return (
    <FormScreen title="이메일 로그인" leave="back" onLeave={navigation.goBack} submitLabel="로그인" submitting={busy} submittingLabel={asking === 'join' ? '가입하는 중' : '로그인하는 중'} onSubmit={submit} error={error}
      footer={
        <View style={styles.links}>
          {link('이메일로 회원가입', 'SignUp')}
          {wrong && social && link('간편 로그인', 'SocialLogin')}
        </View>
      }
    >
      <Lead title="다시 만나 반가워요" />
      <EmailField value={email} onChangeText={edit(setEmail)} checked={tried} error={wrong} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
      <PasswordField ref={passwordRef} value={password} onChangeText={edit(setPassword)} error={wrong || (tried && !password)} returnKeyType="done" onSubmitEditing={submit} />
      {tried && !password && <FieldError>비밀번호를 적어 주세요</FieldError>}
      {link('비밀번호를 잊으셨나요?', 'ForgotPassword')}
      {wrong && <Text style={styles.hint}>{social ? '가입한 적이 없다면 회원가입을, 간편 로그인으로 가입했다면 간편 로그인을 눌러 주세요.' : '가입한 적이 없다면 아래에서 회원가입을 눌러 주세요.'}</Text>}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, marginTop: 8, marginBottom: -8 },
  touch: { minHeight: size.touch, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  link: { color: colors.textBody, ...font.body, fontWeight: '600', lineHeight: 24, textDecorationLine: 'underline' },
  hint: { marginTop: 8, color: colors.textBody, ...font.sub, lineHeight: 24, textAlign: 'center' },
});
