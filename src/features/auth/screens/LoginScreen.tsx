// src/features/auth/screens/LoginScreen.tsx — 리디자인 적용판
// 상단 56%: 온보딩 1장과 같은 코드 장면(구 + 파문) + 글로우, 하단: 태그라인 + 카카오 CTA
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../stores/authStore';
import { ScreenBackground } from '../../../components/ScreenBackground';
import { OrbIntroScene } from '../../onboarding/components/NetworkOrb';
import { FeatureChips } from '../../onboarding/components/FeatureChips';
import { GradientText } from '../../../components/GradientText';
import { colors } from '../../../theme';

export function LoginScreen() {
  const signIn = useAuthStore((s) => s.signIn);
  const signingIn = useAuthStore((s) => s.signingIn);
  const error = useAuthStore((s) => s.error);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [scene, setScene] = useState({ w: 0, h: 0 });

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackground />
      <ScrollView contentContainerStyle={styles.root} showsVerticalScrollIndicator={false}>
        <View
          style={[styles.hero, { height: Math.max(330, Math.min(height * 0.56, 500)) }]}
          onLayout={(e) => setScene({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {scene.w > 0 && scene.h > 80 && (
            // 워드마크 자리를 비워 두고 위쪽 영역에 장면을 그린다
            <View style={styles.scene} pointerEvents="none">
              <OrbIntroScene width={scene.w} height={scene.h - 80} active />
            </View>
          )}
          <View style={styles.wordmark}>
            <Text style={styles.brand}>
              킥 <Text style={{ color: colors.green }}>데이</Text>
            </Text>
            <Text style={styles.brandEn}>KICKDAY</Text>
          </View>
        </View>

        <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.taglineBlock}>
            <Text style={styles.tagline}>우리 팀의</Text>
            <GradientText id="login-title" text="매주 그 시간" fontSize={28} lineHeight={36} />
            <View style={styles.chips}>
              <FeatureChips />
            </View>
          </View>

          <View style={{ gap: 14, alignItems: 'center' }}>
            {!!error && <Text style={styles.errorText}>{error}</Text>}

            <View style={styles.hintRow}>
              <View style={styles.dot} />
              <Text style={styles.hint}>가입 없이 카카오 계정으로 3초 시작</Text>
            </View>

            <Pressable
              onPress={signIn}
              disabled={signingIn}
              style={({ pressed }) => [styles.kakao, (pressed || signingIn) && styles.kakaoPressed]}
            >
              <Text style={styles.kakaoText}>{signingIn ? '카카오 연결 중…' : '카카오톡으로 시작하기'}</Text>
            </Pressable>

            <Text style={styles.terms}>
              로그인 시 이용약관 및 개인정보처리방침에{'\n'}동의하게 됩니다
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, justifyContent: 'center' },

  hero: { overflow: 'hidden' },
  scene: { position: 'absolute', top: 0, left: 0, right: 0 },
  wordmark: { position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center', gap: 6, paddingHorizontal: 28 },
  brand: {
    color: colors.text,
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1,
    textShadowColor: colors.overlay,
    textShadowRadius: 24,
  },
  brandEn: { color: colors.green, fontSize: 12, fontWeight: '800', letterSpacing: 4.8 },

  bottom: { gap: 28, paddingHorizontal: 24, paddingTop: 16 },
  taglineBlock: { alignItems: 'center' },
  tagline: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.8, lineHeight: 36, textAlign: 'center' },
  chips: { marginTop: 14 },

  hintRow: { borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.greenTint, paddingHorizontal: 14, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.green },
  hint: { color: colors.textDim, fontSize: 12, fontWeight: '600' },

  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center' },

  kakao: {
    width: '100%',
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.kakao,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.kakao,
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  kakaoPressed: { transform: [{ scale: 0.98 }], backgroundColor: colors.kakaoPressed },
  kakaoText: { color: colors.kakaoText, fontSize: 15.5, fontWeight: '800' },

  terms: { color: colors.textDim, fontSize: 12, textAlign: 'center', lineHeight: 18 },
});
