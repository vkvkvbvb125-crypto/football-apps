// src/features/auth/screens/LoginScreen.tsx — v8 로그인 화면 + 이메일·소셜 로그인
// 상단: 온보딩 1장과 같은 코드 장면(구 + 파문) + 워드마크(v8 그대로, 높이만 줄였다)
// 하단: 이메일·비밀번호, 비밀번호 찾기·회원가입 링크, 간편 로그인(카카오·네이버·구글)
// 기능은 feature/nav-and-announcements의 로그인 화면에서 가져왔다.
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore, CREDENTIAL_MISMATCH, type SocialProvider } from '../stores/authStore';
import { ScreenBackground } from '../../../components/ScreenBackground';
import { OrbIntroScene } from '../../onboarding/components/NetworkOrb';
import { GradientText } from '../../../components/GradientText';
import { colors, radius, size } from '../../../theme';

/*
  애플 로그인은 꺼 둔다 — Supabase에서 apple provider가 꺼져 있고 Apple 개발자 계정이 없다.
  iOS를 낼 때 되살린다(그때 terms.ts의 소셜 제공사 목록에도 「애플」을 되돌린다).
*/
const APPLE_LOGIN_ENABLED = false;

/** 브랜드 마크 색은 테마를 따르지 않는다 — 바꾸면 무슨 버튼인지 못 알아본다 */
const SOCIALS: {
  key: SocialProvider;
  label: string;
  bg: string;
  fg?: string;
  image?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  text?: string;
}[] = [
  { key: 'kakao', label: '카카오', icon: 'chatbubble', bg: colors.kakao, fg: colors.kakaoText },
  { key: 'naver', label: '네이버', text: 'N', bg: '#03C75A', fg: '#FFFFFF' },
  { key: 'google', label: '구글', image: require('../../../../assets/google.png'), bg: '#FFFFFF' },
  ...(APPLE_LOGIN_ENABLED
    ? [{ key: 'apple' as const, label: '애플', icon: 'logo-apple' as const, bg: '#2B2B2B', fg: '#FFFFFF' }]
    : []),
];

function AuthField({
  icon,
  right,
  ...input
}: React.ComponentProps<typeof TextInput> & {
  icon: keyof typeof Ionicons.glyphMap;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Ionicons name={icon} size={18} color={colors.textMuted} />
      <TextInput style={styles.fieldInput} placeholderTextColor={colors.placeholder} {...input} />
      {right}
    </View>
  );
}

export function LoginScreen({ navigation }: { navigation: any }) {
  const signInWithSocial = useAuthStore((s) => s.signInWithSocial);
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);
  const clearError = useAuthStore((s) => s.clearError);
  const signingIn = useAuthStore((s) => s.signingIn);
  const error = useAuthStore((s) => s.error);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [scene, setScene] = useState({ w: 0, h: 0 });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordShown, setPasswordShown] = useState(false);

  /** 비밀번호가 틀렸다 = 소셜로 가입했을 가능성 — 구분선 문구로 알려준다 */
  const showSocialHint = error === CREDENTIAL_MISMATCH;
  const canSubmit = email.trim().length > 0 && password.length > 0 && !signingIn;

  /** 다른 화면으로 갈 땐 이전 오류를 지운다 — 돌아왔을 때 남아 있으면 지금 것처럼 읽힌다 */
  const go = (screen: 'SignUp' | 'ForgotPassword') => {
    clearError();
    navigation.navigate(screen);
  };

  const submit = () => {
    if (canSubmit) signInWithEmail(email, password);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScreenBackground />
      <ScrollView
        contentContainerStyle={[styles.root, { paddingTop: insets.top }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[styles.hero, { height: Math.max(220, Math.min(height * 0.32, 300)) }]}
          onLayout={(e) => setScene({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {scene.w > 0 && scene.h > 80 && (
            <View style={styles.scene} pointerEvents="none">
              <OrbIntroScene width={scene.w} height={scene.h - 70} active />
            </View>
          )}
          <View style={styles.wordmark}>
            <Text style={styles.brand}>
              킥 <Text style={{ color: colors.green }}>데이</Text>
            </Text>
            <Text style={styles.brandEn}>KICKDAY</Text>
          </View>
        </View>

        <View style={styles.bottom}>
          <View style={styles.taglineBlock}>
            <Text style={styles.tagline}>우리 팀의</Text>
            <GradientText id="login-title" text="매주 그 시간" fontSize={24} lineHeight={32} />
          </View>

          <View style={styles.form}>
            <AuthField
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              placeholder="이메일"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              accessibilityLabel="이메일"
            />
            <AuthField
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              placeholder="비밀번호"
              secureTextEntry={!passwordShown}
              autoCapitalize="none"
              onSubmitEditing={submit}
              returnKeyType="done"
              accessibilityLabel="비밀번호"
              right={
                <Pressable
                  onPress={() => setPasswordShown((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={passwordShown ? '비밀번호 가리기' : '비밀번호 보기'}
                >
                  <Ionicons name={passwordShown ? 'eye-outline' : 'eye-off-outline'} size={18} color={colors.textMuted} />
                </Pressable>
              }
            />

            {!!error && <Text style={styles.errorText}>{error}</Text>}

            <Pressable
              accessibilityRole="button"
              disabled={!canSubmit}
              onPress={submit}
              style={({ pressed }) => [styles.cta, !canSubmit && styles.ctaOff, pressed && canSubmit && styles.pressed]}
            >
              <Text style={styles.ctaText}>{signingIn ? '잠시만요…' : '로그인'}</Text>
            </Pressable>

            <View style={styles.linkRow}>
              <Pressable accessibilityRole="button" onPress={() => go('ForgotPassword')}>
                <Text style={styles.linkText}>비밀번호 찾기</Text>
              </Pressable>
              <View style={styles.linkDivider} />
              <Pressable accessibilityRole="button" onPress={() => go('SignUp')}>
                <Text style={styles.linkText}>이메일로 회원가입</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.orRow}>
            <View style={styles.orLine} />
            <Text style={[styles.orText, showSocialHint && styles.orTextHint]}>
              {showSocialHint ? '간편 로그인으로 가입하셨나요?' : '간편 로그인'}
            </Text>
            <View style={styles.orLine} />
          </View>

          <View style={styles.socialRow}>
            {SOCIALS.map((s) => (
              <Pressable
                key={s.key}
                disabled={signingIn}
                onPress={() => signInWithSocial(s.key)}
                accessibilityRole="button"
                accessibilityLabel={`${s.label}로 로그인`}
                style={({ pressed }) => [styles.social, pressed && styles.pressed]}
              >
                <View style={[styles.socialCircle, { backgroundColor: s.bg }]}>
                  {s.image ? (
                    <Image source={s.image} style={styles.socialImage} resizeMode="cover" />
                  ) : s.icon ? (
                    <Ionicons name={s.icon} size={24} color={s.fg} />
                  ) : (
                    <Text style={[styles.socialMark, { color: s.fg }]}>{s.text}</Text>
                  )}
                </View>
                <Text style={styles.socialLabel}>{s.label}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.terms, { paddingBottom: insets.bottom + 16 }]}>
            로그인 시 이용약관 및 개인정보처리방침에{'\n'}동의하게 됩니다
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'center' },
  pressed: { opacity: 0.85 },

  hero: { overflow: 'hidden' },
  scene: { position: 'absolute', top: 0, left: 0, right: 0 },
  wordmark: { position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center', gap: 6, paddingHorizontal: 28 },
  brand: {
    color: colors.text,
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1,
    textShadowColor: colors.overlay,
    textShadowRadius: 24,
  },
  brandEn: { color: colors.green, fontSize: 12, fontWeight: '800', letterSpacing: 4.8 },

  bottom: { gap: 20, paddingHorizontal: 24, paddingTop: 12 },
  taglineBlock: { alignItems: 'center' },
  tagline: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.8, lineHeight: 32, textAlign: 'center' },

  form: { gap: 10 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: size.controlLg,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.borderControl,
    backgroundColor: colors.inputBg,
  },
  fieldInput: { flex: 1, alignSelf: 'stretch', paddingVertical: 0, color: colors.text, fontSize: 14, fontWeight: '600' },

  errorText: { color: colors.danger, fontSize: 12, fontWeight: '600' },

  cta: {
    height: size.controlLg,
    borderRadius: radius.button,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  ctaOff: { opacity: 0.4 },
  ctaText: { color: colors.bgRoot, fontSize: 15, fontWeight: '800' },

  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  linkText: { color: colors.textMuted, fontSize: 12, fontWeight: '700', paddingHorizontal: 8 },
  linkDivider: { width: 1, height: 11, backgroundColor: colors.border },

  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.border },
  orText: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  orTextHint: { color: colors.green },

  socialRow: { flexDirection: 'row', justifyContent: 'center', gap: 22 },
  social: { alignItems: 'center', gap: 7 },
  socialCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  socialImage: { width: '100%', height: '100%' },
  socialMark: { fontSize: 22, fontWeight: '800' },
  socialLabel: { color: colors.textBody, fontSize: 11, fontWeight: '700' },

  terms: { color: colors.textDim, fontSize: 12, textAlign: 'center', lineHeight: 18 },
});
