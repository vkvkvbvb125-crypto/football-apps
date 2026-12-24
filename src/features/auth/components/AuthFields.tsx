// 로그인·가입·재설정이 함께 쓰는 입력칸. 비밀번호는 화면 안에만 있고 기기에 저장하지 않는다.
import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Field, FieldLabel } from '../../../components/Field';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Icon } from '../../../kickday/Icon';
import { colors, font, size } from '../../../theme';
import { EMAIL_FORMAT_HINT, isValidEmail, suggestEmailFix } from '../email';
import { passwordChecks } from '../password';

type Input = Omit<ComponentProps<typeof Field>, 'icon' | 'onChangeText' | 'value'> & { value: string; onChangeText: (t: string) => void };

/** 칸 아래 한 줄 — 무엇을 고쳐야 하는지 */
export const FieldError = ({ children }: { children: string }) => <Text accessibilityLiveRegion="polite" style={styles.error}>{children}</Text>;

/** checked: 보내기를 눌러 본 뒤 — 적는 중에는 형식을 탓하지 않는다 */
export function EmailField({ checked, error, ...input }: Input & { checked: boolean }) {
  const bad = checked && !isValidEmail(input.value);
  // 형식은 맞지만 도착하지 않을 주소(naver.con)
  const fix = isValidEmail(input.value) ? suggestEmailFix(input.value) : null;
  return (
    <>
      <FieldLabel>이메일</FieldLabel>
      <Field icon="mail" placeholder="kickday@example.com" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" maxLength={254} accessibilityLabel="이메일" error={error || bad} {...input} />
      {bad && <FieldError>{EMAIL_FORMAT_HINT}</FieldError>}
      {!!fix && (
        <Pressable accessibilityRole="button" onPress={() => input.onChangeText(fix)} style={styles.fix}>
          <Text style={styles.fixText}>혹시 {fix} 아닌가요? 눌러서 바꾸기</Text>
        </Pressable>
      )}
    </>
  );
}

/** fresh: 새로 정하는 비밀번호 — 조건을 보여 주고 채울 때마다 켜진다 */
export function PasswordField({ label = '비밀번호', fresh, ...input }: Input & { label?: string; fresh?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <FieldLabel>{label}</FieldLabel>
      <Field
        icon="lock"
        secureTextEntry={!shown}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={fresh ? 'new-password' : 'current-password'}
        textContentType={fresh ? 'newPassword' : 'password'}
        maxLength={72}
        accessibilityLabel={label}
        right={
          <Pressable onPress={() => setShown((v) => !v)} accessibilityRole="button" accessibilityLabel={`${label} ${shown ? '가리기' : '보기'}`} style={styles.eye}>
            <Icon name={shown ? 'eye' : 'eye-off'} size={20} color={colors.textMuted} />
          </Pressable>
        }
        {...input}
      />
      {fresh && (
        <View style={styles.rules}>
          {passwordChecks(input.value).map(({ label: rule, ok }) => (
            <View key={rule} accessible accessibilityLabel={`${rule}, ${ok ? '맞음' : '아직'}`} style={styles.rule}>
              <Icon name="check" size={14} color={ok ? colors.green : colors.neutralLine} />
              <Text style={[styles.ruleText, ok && { color: colors.green }]}>{rule}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  fix: { alignSelf: 'flex-start', justifyContent: 'center' },
  fixText: { color: colors.gold, ...font.sub, lineHeight: 24 },
  eye: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  rules: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, marginTop: 8 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ruleText: { color: colors.textMuted, ...font.sub, fontSize: 12, lineHeight: 24 },
});
