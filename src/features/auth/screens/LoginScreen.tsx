// src/features/auth/screens/LoginScreen.tsx — v8 로그인 화면 + 이메일·소셜 로그인
// 상단: 온보딩 1장과 같은 코드 장면(구 + 파문) + 워드마크(v8 그대로, 높이만 줄였다)
// 하단: 이메일·비밀번호, 비밀번호 찾기·회원가입 링크, 간편 로그인(카카오·네이버·구글)
// 기능은 feature/nav-and-announcements의 로그인 화면에서 가져왔다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Animated, Image, KeyboardAvoidingView, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { Field } from '../../../components/Field';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore, CREDENTIAL_MISMATCH, type SocialProvider } from '../stores/authStore';
import { ScreenBackground } from '../../../components/ScreenBackground';
import { OrbIntroScene } from '../../onboarding/components/NetworkOrb';
import { GradientText } from '../../../components/GradientText';
import { alpha, chipTones, colors, font, radius, size } from '../../../theme';
import { reduceMotion } from '../../../lib/motion';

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

type Social = (typeof SOCIALS)[number];

function SocialMark({ s }: { s: Social }) {
  if (s.image) return <Image source={s.image} style={styles.socialImage} resizeMode="cover" />;
  if (s.icon) return <Ionicons name={s.icon} size={15} color={s.fg} />;
  return <Text style={[styles.socialMark, { color: s.fg }]}>{s.text}</Text>;
}

/**
 * 등장: 위에서부터 차례로(70ms 간격) 살짝 올라오며 나타난다. 스프링이라 끝에서 조금 넘었다 자리 잡는다.
 * 로그인 화면 전용 — 공용 Appear(목록 카드용 짧은 timing)는 건드리지 않는다. '동작 줄이기'면 바로 보인다.
 */
function Rise({ i, children }: { i: number; children: ReactNode }) {
  const still = useRef(reduceMotion()).current;
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.spring(v, { toValue: 1, delay: i * 70, damping: 15, stiffness: 150, mass: 1, useNativeDriver: true }).start();
  }, []);
  if (still) return <>{children}</>;
  return (
    <Animated.View
      style={{
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** 첫 화면은 두 갈래만 보인다 — 고르면 그 자리에 이메일 폼 또는 간편 로그인 버튼이 펼쳐진다 */
type Mode = 'choose' | 'email' | 'social';

export function LoginScreen({ navigation }: { navigation: any }) {
  const signInWithSocial = useAuthStore((s) => s.signInWithSocial);
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);
  const clearError = useAuthStore((s) => s.clearError);
  const signingIn = useAuthStore((s) => s.signingIn);
  const error = useAuthStore((s) => s.error);
  /** 세션이 서면 곧 다음 화면으로 넘어간다 — 그 사이 버튼에 완료 표시 */
  const signedIn = useAuthStore((s) => !!s.session);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [scene, setScene] = useState({ w: 0, h: 0 });

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordShown, setPasswordShown] = useState(false);
  const [mode, setModeRaw] = useState<Mode>('choose');
  /** 갈래를 바꾸면 이전 갈래의 오류는 지운다 — 다른 방식의 오류가 지금 것처럼 읽히지 않게 */
  const setMode = (m: Mode) => {
    clearError();
    setModeRaw(m);
  };
  /** 첫 화면에서 오류(메일 링크 만료 등)가 오면 이메일 갈래를 연다 — 오류 문구가 이메일 로그인 맥락에서 읽히게 */
  useEffect(() => {
    if (error && mode === 'choose') setModeRaw('email');
  }, [error, mode]);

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
        <Rise i={0}>
        <View
          style={[styles.hero, { height: mode === 'choose' ? Math.max(260, Math.min(height * 0.42, 380)) : Math.max(220, Math.min(height * 0.32, 300)) }]}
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
        </Rise>

        <View style={styles.bottom}>
          <Rise i={1}>
          <View style={styles.taglineBlock}>
            <Text style={styles.tagline}>우리 팀의</Text>
            <GradientText id="login-title" text="매주 그 시간" fontSize={font.hero.fontSize} lineHeight={34} />
          </View>
          </Rise>

          {/* 갈래를 바꾸면 새 폼도 같은 식으로 올라온다(key로 다시 붙인다) */}
          <Rise i={mode === 'choose' ? 2 : 0} key={mode}>

          {mode === 'choose' && (
            <View style={styles.form}>
              <PrimaryButton label="이메일로 로그인" onPress={() => setMode('email')} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="간편 로그인"
                accessibilityHint="카카오·네이버·구글 버튼을 펼칩니다"
                onPress={() => setMode('social')}
                style={({ pressed }) => [styles.glassBtn, pressed && styles.pressed]}
              >
                <View style={styles.markStack}>
                  {SOCIALS.map((s, i) => (
                    <View key={s.key} style={[styles.miniMark, { backgroundColor: s.bg }, i > 0 && styles.miniMarkOverlap]}>
                      <SocialMark s={s} />
                    </View>
                  ))}
                </View>
                <Text style={styles.glassText}>간편 로그인</Text>
              </Pressable>
            </View>
          )}

          {mode === 'email' && (
            <View style={styles.form}>
              <Field
                icon="mail-outline"
              autoFocus
                value={email}
                onChangeText={setEmail}
                placeholder="이메일"
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                accessibilityLabel="이메일"
                error={showSocialHint}
              />
              <Field
                icon="lock-closed-outline"
                value={password}
                onChangeText={setPassword}
                placeholder="비밀번호"
                secureTextEntry={!passwordShown}
                autoCapitalize="none"
                onSubmitEditing={submit}
                returnKeyType="done"
                accessibilityLabel="비밀번호"
                error={showSocialHint}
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

              <PrimaryButton
                label="로그인"
                loading={signingIn}
                loadingLabel="로그인 중…"
                done={signedIn}
                disabled={!canSubmit}
                onPress={submit}
                style={styles.cta}
              />
            </View>
          )}

          {mode === 'social' && (
            <View style={styles.form}>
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
                    <LinearGradient colors={chipTones.off.fill} style={StyleSheet.absoluteFill} />
                    <View style={[styles.socialCircle, { backgroundColor: s.bg }]}>
                      <SocialMark s={s} />
                    </View>
                    <Text style={styles.socialLabel}>{s.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          </Rise>

          {/* 비밀번호 찾기·회원가입은 어느 갈래에서나 한 줄로 보인다 (이메일 폼 안에 따로 두지 않는다) */}
          <Rise i={3}>
          <View style={styles.linkRow}>
            <Pressable accessibilityRole="button" onPress={() => go('ForgotPassword')}>
              <Text style={styles.linkText}>비밀번호 찾기</Text>
            </Pressable>
            <View style={styles.linkDivider} />
            <Pressable accessibilityRole="button" onPress={() => go('SignUp')}>
              <Text style={styles.linkText}>이메일로 회원가입</Text>
            </Pressable>
          </View>
          </Rise>

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          {/* 비밀번호가 틀렸다 = 소셜로 가입했을 가능성 — 간편 로그인으로 바로 넘겨준다 */}
          {mode === 'email' && showSocialHint && (
            <Pressable accessibilityRole="button" onPress={() => setMode('social')} style={styles.backLink}>
              <Text style={[styles.linkText, styles.hintText]}>간편 로그인으로 가입하셨나요? 간편 로그인 보기</Text>
            </Pressable>
          )}

          {mode !== 'choose' && (
            <Pressable accessibilityRole="button" onPress={() => setMode(mode === 'email' ? 'social' : 'email')} style={styles.backLink}>
              <Text style={styles.linkText}>{mode === 'email' ? '카카오·네이버·구글로 로그인' : '이메일로 로그인'}</Text>
            </Pressable>
          )}

          <Rise i={4}>
          <Text style={[styles.terms, { paddingBottom: insets.bottom + 16 }]}>
            로그인 시 이용약관 및 개인정보처리방침에{'\n'}동의하게 됩니다
          </Text>
          </Rise>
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
    ...font.brand,
    textShadowColor: colors.overlay,
    textShadowRadius: 24,
  },
  brandEn: { color: colors.green, ...font.label, letterSpacing: 4.8 },

  bottom: { gap: 24, paddingHorizontal: 24, paddingTop: 16 },
  taglineBlock: { alignItems: 'center' },
  tagline: { color: colors.text, ...font.hero, lineHeight: 34, textAlign: 'center' },

  form: { gap: 12 },
  cta: { marginTop: 6 },

  errorText: { color: colors.danger, ...font.meta, paddingHorizontal: 20 },

  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  linkText: { color: colors.textMuted, ...font.meta, fontWeight: '700', paddingHorizontal: 8 },
  linkDivider: { width: 1, height: 11, backgroundColor: colors.border },


  // 소셜 버튼도 입력칸·주 버튼과 같은 알약 한 벌 — 면은 비선택 칩(chipTones.off), 브랜드 색은 마크 원에만
  socialRow: { flexDirection: 'row', gap: 8 },
  social: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: size.control,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: chipTones.off.line,
    overflow: 'hidden',
  },
  socialCircle: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  socialImage: { width: '100%', height: '100%' },
  socialMark: { ...font.control, fontWeight: '800' },
  // 글자를 키우면 잘리지 않고 줄바꿈
  socialLabel: { flexShrink: 1, color: chipTones.off.text, ...font.control, textAlign: 'center' },

  // 두 번째 알약 — 유리 면(옅은 흰 막 + 윗변 하이라이트), 주 버튼보다 한 단계 물러난다
  glassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: size.controlLg,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: alpha(colors.text, 0.16),
    borderTopColor: alpha(colors.text, 0.3),
    backgroundColor: alpha(colors.text, 0.07),
  },
  glassText: { flexShrink: 1, color: colors.text, ...font.button },
  markStack: { flexDirection: 'row' },
  miniMark: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: colors.bgScreen },
  miniMarkOverlap: { marginLeft: -6 },
  backLink: { alignSelf: 'center', paddingHorizontal: 8 },
  hintText: { color: colors.green },

  terms: { color: colors.textDim, ...font.meta, fontWeight: '500', textAlign: 'center', lineHeight: 18 },
});
