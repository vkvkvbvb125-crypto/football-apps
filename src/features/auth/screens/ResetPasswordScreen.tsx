// 비밀번호 재설정 (시안 16). 메일 링크로 이미 로그인된 상태지만, 다 바꿀 때까지 authStore.recovery 가 이 화면을 붙잡는다 — 중간에 앱이 꺼져도 다시 여기서 시작한다.
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
import { FormScreen } from '../../../components/FormScreen';
import { Lead } from '../../../components/Lead';
import { StatusNote } from '../../../components/StatusNote';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { FieldError, PasswordField } from '../components/AuthFields';
import { isValidPassword } from '../password';
import { useAuthStore } from '../stores/authStore';

export function ResetPasswordScreen() {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const againRef = useRef<TextInput>(null);
  const lock = useLock();
  const same = password === again;

  const submit = () => {
    setTried(true);
    if (!isValidPassword(password) || !same) return;
    void lock.run('save', async () => {
      setError('');
      await useAuthStore.getState().finishRecovery(password).catch((e) => setError(errorText(e, '비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요')));
    });
  };
  const leave = () => confirmThen('재설정 그만두기', '비밀번호를 바꾸지 않고 로그인 화면으로 갈까요? 받은 링크는 다시 쓸 수 없어요.', '그만두기', () => void lock.run('save', useAuthStore.getState().signOut));

  return (
    <FormScreen title="비밀번호 재설정" leave="back" onLeave={leave} submitLabel="변경하고 로그인하기" submitting={lock.busy('save')} submittingLabel="바꾸는 중" onSubmit={submit} error={error}>
      <Lead icon="key-round" title="새 비밀번호를 정해 주세요" />
      <PasswordField label="새 비밀번호" fresh value={password} onChangeText={(t) => { setPassword(t); setError(''); }} error={tried && !isValidPassword(password)} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => againRef.current?.focus()} />
      {tried && !isValidPassword(password) && <FieldError>위 조건을 모두 맞춰 주세요</FieldError>}
      <PasswordField ref={againRef} label="새 비밀번호 확인" value={again} onChangeText={setAgain} error={!!again && !same && (tried || again.length >= password.length)} autoComplete="new-password" textContentType="newPassword" returnKeyType="done" onSubmitEditing={submit} />
      {!!again && !same && (tried || again.length >= password.length) && <FieldError>두 비밀번호가 서로 달라요</FieldError>}
      {tried && !again && <FieldError>확인을 위해 한 번 더 적어 주세요</FieldError>}
      {isValidPassword(password) && same && <View style={styles.ok}><StatusNote text="비밀번호가 일치해요" /></View>}
    </FormScreen>
  );
}

const styles = StyleSheet.create({ ok: { marginTop: 16 } });
