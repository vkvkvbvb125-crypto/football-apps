// 로그인 첫 화면 (시안 10). 이메일(11)·간편 로그인(12)·비밀번호 찾기(15)·회원가입(13)으로 갈라진다.
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BallArt, Glow, useAboveLogo } from '../../../components/Glow';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Text } from '../../../components/nativeText';
import { GradientText } from '../../../components/GradientText';
import { KickdayLogo, OPENING_LOGO } from '../../../kickday/KickdayLogo';
import { colors, font, size } from '../../../theme';
import { UNDELETED } from '../authErrors';
import { TermsDocModal } from '../components/TermsDocModal';
import { knownSocials, readySocials } from '../services/authService';
import { useAuthStore } from '../stores/authStore';
import { TERMS } from '../terms';

/** 로고 아래 제목부터 약관까지의 높이 */
const BELOW = 324;

export function LoginScreen({ navigation }: any) {
  const { height } = useWindowDimensions();
  const undeleted = useAuthStore((s) => s.undeleted);
  const notice = useAuthStore((s) => s.notice);
  const [social, setSocial] = useState(() => knownSocials().list.length > 0);
  // 쓸 수 있는지 아직 모르면 자리만 잡아 둔다. 답이 '없음'이어도 이번에는 그대로 — 아래 버튼이 누르는 순간 움직이지 않게
  const [slot] = useState(() => social || !knownSocials().sure);
  const above = useAboveLogo(slot ? BELOW : BELOW - 60);
  const [reading, setReading] = useState(false);
  // 처음에 묻지 못했으면 이 화면으로 돌아올 때 다시 묻는다
  useFocusEffect(useCallback(() => {
    let live = true;
    void readySocials().then((list) => live && list.length > 0 && setSocial(true));
    return () => { live = false; };
  }, []));
  const go = (screen: string) => {
    useAuthStore.setState({ notice: null });
    navigation.navigate(screen);
  };
  const link = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.touch}><Text style={styles.link}>{label}</Text></Pressable>
  );

  return (
    <View style={styles.root}>
      <Glow strength={0.32} />
      <SafeAreaView style={styles.root}>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <View style={[styles.scene, { minHeight: above }]}><BallArt height={Math.min(264, Math.round(height * 0.35))} /></View>
          <KickdayLogo size={OPENING_LOGO} />
          <Text accessibilityRole="header" style={styles.title}>우리 팀의 <GradientText>매주 그 시간</GradientText></Text>
          {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
          {undeleted && <View style={styles.erase}><Text accessibilityRole="alert" style={[styles.notice, styles.close]}>{UNDELETED[undeleted]}</Text>{link('다시 지우기', () => void useAuthStore.getState().retryErase())}</View>}
          <PrimaryButton label="이메일로 로그인" icon="mail" onPress={() => go('EmailLogin')} style={styles.button} />
          {slot && (
            <View style={[styles.slot, !social && styles.hidden]} pointerEvents={social ? 'auto' : 'none'} aria-hidden={!social} importantForAccessibility={social ? 'auto' : 'no-hide-descendants'}>
              <PrimaryButton label="간편 로그인" quiet arrow disabled={!social} onPress={() => go('SocialLogin')} style={styles.button} />
            </View>
          )}
          <View style={styles.row}>
            {link('비밀번호 찾기', () => go('ForgotPassword'))}
            <View style={styles.bar} />
            {link('이메일 회원가입', () => go('SignUp'))}
          </View>
          <Pressable accessibilityRole="button" accessibilityHint="눌러서 약관 보기" onPress={() => setReading(true)} style={styles.terms}>
            <Text style={styles.termsText}>로그인하면 <Text style={styles.inline}>이용약관</Text>과{'\n'}<Text style={styles.inline}>개인정보처리방침</Text>에 동의하게 됩니다.</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
      <TermsDocModal all doc={reading ? TERMS[1] : null} onClose={() => setReading(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flexGrow: 1, alignItems: 'center', paddingHorizontal: size.inset, paddingBottom: 16 },
  scene: { alignSelf: 'stretch', justifyContent: 'flex-end', paddingBottom: 12 },
  title: { marginTop: 16, marginBottom: 32, color: colors.text, ...font.lead, fontSize: 28, letterSpacing: -0.9, textAlign: 'center' },
  notice: { marginBottom: 16, color: colors.danger, ...font.sub, lineHeight: 24, textAlign: 'center' },
  close: { marginBottom: 0 },
  erase: { alignItems: 'center', marginBottom: 8 },
  button: { alignSelf: 'stretch', marginBottom: 12 },
  slot: { alignSelf: 'stretch' },
  hidden: { opacity: 0 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  bar: { width: 1, height: 12, backgroundColor: colors.border },
  touch: { minHeight: size.touch, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  link: { color: colors.textBody, ...font.body, fontWeight: '600', lineHeight: 24, textDecorationLine: 'underline' },
  inline: { textDecorationLine: 'underline' },
  terms: { minHeight: size.touch, marginTop: 16, paddingHorizontal: 8, justifyContent: 'center' },
  termsText: { color: colors.textMuted, ...font.sub, letterSpacing: -0.2, lineHeight: 20, textAlign: 'center' },
});
