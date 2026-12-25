// 이메일 회원가입 (시안 13). 약관 보기(14)는 위에 뜨는 시트. 동의한 항목은 계정 정보에 함께 남긴다(signUpMetadata).
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { Field, FieldLabel } from '../../../components/Field';
import { FormScreen } from '../../../components/FormScreen';
import { Lead } from '../../../components/Lead';
import { ListGroup, SectionTitle } from '../../../components/ListGroup';
import { SwitchRow } from '../../../components/SwitchRow';
import { tellTop } from '../../../components/Toast';
import { loginAsked, useHandoff } from '../../../lib/handoff';
import { errorText, useLock } from '../../../lib/useLock';
import { EmailField, FieldError, PasswordField } from '../components/AuthFields';
import { SentNotice } from '../components/SentNotice';
import { TermsDocModal } from '../components/TermsDocModal';
import { isValidEmail } from '../email';
import { isValidPassword } from '../password';
import { signUpWithPassword } from '../services/authService';
import { TERMS } from '../terms';

export function SignUpScreen({ navigation, route }: any) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState<string>(route.params?.email ?? '');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const lock = useLock();
  const asking = useHandoff((s) => s.asking); // 로그인의 답을 기다리는 중에도 막는다
  const busy = useHandoff((s) => s.active || !!s.asking);
  const here = () => navigation.isFocused() && lock.alive(); // 다른 화면으로 갔으면 결과를 그 위에 알린다
  const missing = TERMS.some((t) => t.required && !agreed.includes(t.key));

  const submit = () => {
    if (loginAsked()) return;
    setTried(true);
    if (!name.trim() || !isValidEmail(email) || !isValidPassword(password) || missing) return setError('빨간 안내가 있는 칸을 확인해 주세요');
    void lock.run('join', async () => {
      setError('');
      try {
        // 메일 확인이 꺼진 서버면 바로 로그인되어 RootNavigator 가 다음 화면으로 바꾼다
        const { needsEmailConfirm } = await signUpWithPassword(email, password, name, agreed);
        if (!needsEmailConfirm) return;
        if (here()) setSent(true);
        else tellTop('가입 확인 메일을 보냈어요. 메일의 링크를 누른 다음 로그인해 주세요');
      } catch (e) {
        const text = errorText(e, '가입하지 못했어요. 잠시 뒤 다시 시도해 주세요');
        if (here()) setError(text);
        else tellTop(`회원가입 실패 · ${text}`);
      }
    });
  };
  const edit = (set: (t: string) => void) => (t: string) => { set(t); setError(''); };
  const agree = (keys: string[], on: boolean) => { setAgreed((now) => [...now.filter((k) => !keys.includes(k)), ...(on ? keys : [])]); setError(''); };

  if (sent) {
    return (
      <FormScreen key="sent" title="이메일 회원가입" leave="back" onLeave={() => setSent(false)} submitLabel="로그인하러 가기" onSubmit={() => navigation.popTo('Login')}>
        <SentNotice title="메일함을 확인해 주세요" sub="가입 확인 메일을 보냈어요. 메일의 링크를 누른 다음 로그인하면 돼요." email={email.trim()} hint="메일이 보이지 않으면 스팸함도 확인해 주세요. 이미 가입한 이메일이라면 새 메일이 오지 않아요. 그럴 때는 로그인하거나 비밀번호 찾기를 이용해 주세요." />
      </FormScreen>
    );
  }
  return (
    <FormScreen title="이메일 회원가입" leave="back" onLeave={navigation.goBack} submitLabel="가입하고 시작하기" submitting={busy} submittingLabel={asking && asking !== 'join' ? '로그인하는 중' : '가입하는 중'} onSubmit={submit} error={error}>
      <Lead title="킥데이에서 만나요" sub="팀원들에게 보여 줄 이름을 입력해 주세요." />
      <FieldLabel>이름</FieldLabel>
      <Field value={name} onChangeText={edit(setName)} placeholder="이름 또는 닉네임" autoComplete="name" textContentType="name" maxLength={20} accessibilityLabel="이름" error={tried && !name.trim()} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => emailRef.current?.focus()} />
      {tried && !name.trim() && <FieldError>이름을 적어 주세요</FieldError>}
      <EmailField ref={emailRef} value={email} onChangeText={edit(setEmail)} checked={tried} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} />
      <PasswordField ref={passwordRef} fresh value={password} onChangeText={edit(setPassword)} error={tried && !isValidPassword(password)} returnKeyType="done" />
      {tried && !isValidPassword(password) && <FieldError>위 조건을 모두 맞춰 주세요</FieldError>}
      <View style={styles.terms}><SectionTitle title="약관 동의" action="약관 보기" onAction={() => setReading(true)} /></View>
      <ListGroup>
        <SwitchRow title="모두 동의" sub="선택 항목도 함께 켜져요" value={agreed.length === TERMS.length} onChange={(on) => agree(TERMS.map((t) => t.key), on)} />
        {TERMS.map((t) => <SwitchRow key={t.key} title={t.label} sub={t.required ? '필수' : '선택'} value={agreed.includes(t.key)} onChange={(on) => agree([t.key], on)} />)}
      </ListGroup>
      {tried && missing && <FieldError>필수 항목에 동의해야 가입할 수 있어요</FieldError>}
      <TermsDocModal all doc={reading ? TERMS[1] : null} onClose={() => setReading(false)} closeLabel="가입 화면으로" />
    </FormScreen>
  );
}

const styles = StyleSheet.create({ terms: { marginTop: 8 } });
