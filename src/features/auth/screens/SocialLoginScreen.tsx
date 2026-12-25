// 간편 로그인 (시안 12). 지금 쓸 수 있는 것만 보인다(readySocials). 애플은 iOS 단계에서 붙인다.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View, type ImageStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BallArt, Glow, useAboveLogo } from '../../../components/Glow';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { tellTop } from '../../../components/Toast';
import { StackHeader } from '../../../components/StackHeader';
import { Text } from '../../../components/nativeText';
import { loginAsked, useHandoff } from '../../../lib/handoff';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font, size } from '../../../theme';
import { knownSocials, readySocials, signInWithSocial, SOCIAL_NAME, type Social } from '../services/authService';

/** 제공사 표시는 그쪽 색과 모양 그대로 — 바꾸면 무슨 버튼인지 못 알아본다 */
const MARK: Record<Social, { bg: string; mark: React.ReactNode }> = {
  kakao: { bg: colors.kakao, mark: <Ionicons name="chatbubble" size={20} color={colors.kakaoText} /> },
  naver: { bg: '#03C75A', mark: <Text maxFontSizeMultiplier={1} style={{ color: '#FFFFFF', fontSize: 21, lineHeight: 28, fontWeight: '800' }}>N</Text> },
  google: { bg: '#FFFFFF', mark: <Image source={require('../../../../assets/google.png')} accessible={false} resizeMode="cover" style={{ width: 40, height: 40 } as ImageStyle} /> },
};

export function SocialLoginScreen({ navigation }: any) {
  const [socials, setSocials] = useState(() => knownSocials().list);
  const [asked] = useState(() => !knownSocials().sure); // 구글은 늦게 알 수 있다 — 자리를 비워 두어 옆 버튼이 움직이지 않게
  const asking = useHandoff((s) => s.asking); // 이 화면을 나갔다 와도, 이메일 로그인·가입 중이어도 이어진다
  const [note, setNote] = useState({ text: '', failed: false });
  const lock = useLock();
  const above = useAboveLogo(324);
  useEffect(() => { void readySocials().then((list) => lock.alive() && setSocials(list)); }, []);

  const apart = socials.filter((s) => s !== 'google').map((s) => SOCIAL_NAME[s]).join('·'); // 이메일 계정과 이어지지 않는 것 — 보이는 버튼만 말한다

  const start = (s: Social) =>
    lock.run('social', async () => {
      if (loginAsked()) return;
      setNote({ text: '', failed: false });
      try {
        if (!(await signInWithSocial(s))) setNote({ text: `${SOCIAL_NAME[s]} 로그인을 취소했어요`, failed: false });
      } catch (e) {
        const text = errorText(e, '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요');
        if (navigation.isFocused() && lock.alive()) setNote({ text, failed: true });
        else tellTop(text); // 다른 화면으로 갔으면 그 위에 알린다
      }
    });

  return (
    <View style={styles.root}>
      <Glow strength={0.64} />
      <SafeAreaView style={styles.root}>
        <StackHeader title="간편 로그인" onBack={navigation.goBack} />
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <View style={styles.scene}>
            {/* 공은 로그인 첫 화면과 거의 같은 자리(머리 줄 72, 공 아래 24) */}
            <View style={[styles.ball, { minHeight: above - 96 }]}><BallArt /></View>
            <Text accessibilityRole="header" style={styles.title}>어떤 계정으로 시작할까요?</Text>
            {!!apart && <Text style={styles.hint}>{apart}는 이메일 계정과 따로 만들어져요. 이미 이메일로 가입했다면 이메일로 로그인해 주세요.</Text>}
            <View style={styles.tiles}>
              {socials.map((s) => (
                <Pressable key={s} disabled={!!asking} onPress={() => void start(s)} accessibilityRole="button" accessibilityLabel={`${SOCIAL_NAME[s]}로 로그인`} accessibilityState={{ disabled: !!asking, busy: asking === s }} style={[styles.tile, !!asking && asking !== s && styles.off]}>
                  <View style={[styles.mark, { backgroundColor: MARK[s].bg }]}>{asking === s ? <ActivityIndicator color={colors.bgRoot} /> : MARK[s].mark}</View>
                  <Text style={styles.name}>{SOCIAL_NAME[s]}</Text>
                </Pressable>
              ))}
              {asked && !socials.includes('google') && <View style={[styles.tile, styles.blank]} />}
            </View>
            <Text accessibilityLiveRegion="polite" style={[styles.note, note.failed && styles.failed]}>{note.text}</Text>
          </View>
          <PrimaryButton label="이메일로 로그인" quiet onPress={() => navigation.replace('EmailLogin')} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flexGrow: 1, paddingHorizontal: size.inset, paddingBottom: 24 },
  scene: { flexGrow: 1, paddingBottom: 24 },
  ball: { justifyContent: 'flex-end' },
  title: { marginTop: 24, color: colors.text, ...font.lead, fontSize: 24, letterSpacing: -0.8, lineHeight: 32, textAlign: 'center' },
  hint: { marginTop: 8, color: colors.textBody, ...font.sub, lineHeight: 24, textAlign: 'center' },
  tiles: { flexDirection: 'row', justifyContent: 'center', gap: 8, minHeight: 104, marginTop: 16 },
  tile: { flex: 1, maxWidth: 160, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderRadius: 16, backgroundColor: colors.cardAccount },
  blank: { backgroundColor: 'transparent' },
  off: { opacity: 0.6 },
  mark: { width: 40, height: 40, borderRadius: 13, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, ...font.sub, fontSize: 15, fontWeight: '700', lineHeight: 24 },
  note: { minHeight: 24, marginTop: 16, color: colors.textBody, ...font.sub, lineHeight: 24, textAlign: 'center' },
  failed: { color: colors.danger },
});
