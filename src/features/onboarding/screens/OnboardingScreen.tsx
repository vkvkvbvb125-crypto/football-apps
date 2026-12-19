// src/features/onboarding/screens/OnboardingScreen.tsx — 리디자인 적용판
// 진행 세그먼트 + 하단 고정 다음/이전 CTA. 마지막 장에서 로그인으로 넘어간다.
import { useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Animated, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenGradient } from '../../../components/ScreenGradient';
import { OnboardingScene, type SceneKind } from '../components/OnboardingScenes';
import { FeatureChips } from '../components/FeatureChips';
import { GradientText } from '../../../components/GradientText';
import { colors } from '../../../theme';

// 그림은 이미지 대신 코드로 그린 장면(OnboardingScene)이다.
const SLIDES: { scene: SceneKind; label: string; t1: string; t2: string; sub: string }[] = [
  {
    scene: 'intro',
    label: '풋살 팀 운영 앱',
    t1: '우리 팀 풋살 운영,',
    t2: '킥데이 하나로',
    sub: '일정 · 참석 투표 · 팀 나누기 · 회비 정산까지',
  },
  {
    scene: 'team',
    label: 'STEP 01',
    t1: '팀을 만들고',
    t2: '팀원을 초대하세요',
    sub: '초대 링크 하나로 팀 구성 완료',
  },
  {
    scene: 'schedule',
    label: 'STEP 02',
    t1: '경기 일정을',
    t2: '쉽게 관리하세요',
    sub: '참가 여부와 일정 조율을 한눈에',
  },
  {
    scene: 'split',
    label: 'STEP 03',
    t1: '참석 인원으로',
    t2: '팀을 나눠보세요',
    sub: '랜덤 분배 후 필요하면 직접 조정할 수 있어요',
  },
  {
    scene: 'settle',
    label: 'STEP 04',
    t1: '회비 정산도',
    t2: '자동으로 계산해요',
    sub: '총무는 입금 확인 체크만 하면 끝',
  },
  {
    scene: 'intro',
    label: 'STEP 05',
    t1: '킥데이와 함께',
    t2: '풋살을 시작해보세요',
    sub: '카카오 계정으로 3초면 시작할 수 있어요',
  },
];

interface Props {
  onDone: () => void;
}

export function OnboardingScreen({ onDone }: Props) {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState({ w: 0, h: 0 });
  const onArtLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (w !== area.w || h !== area.h) setArea({ w, h });
  };

  const fades = useMemo(() => SLIDES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)), []);

  const goTo = (next: number) => {
    Animated.parallel([
      Animated.timing(fades[index], { toValue: 0, duration: 220, useNativeDriver: true }),
      Animated.timing(fades[next], { toValue: 1, duration: 260, useNativeDriver: true }),
    ]).start();
    setIndex(next);
  };

  return (
    <ScreenGradient>
      <View style={[styles.root, { paddingBottom: Math.max(insets.bottom, 16) + 14 }]}>
        <View style={styles.topRow}>
          <View style={styles.segments}>
            {SLIDES.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.segment,
                  { flex: i === index ? 1.8 : 1 },
                  i < index && styles.segmentPast,
                  i === index && styles.segmentNow,
                ]}
              />
            ))}
          </View>
          <Pressable onPress={onDone}>
            <Text style={styles.skip}>건너뛰기</Text>
          </Pressable>
        </View>

        <View style={styles.imageArea} onLayout={onArtLayout}>
          {SLIDES.map((s, i) => (
            <Animated.View key={i} style={[StyleSheet.absoluteFill, { opacity: fades[i], pointerEvents: 'none' }]}>
              {/* 이웃 장(페이드 중)까지만 마운트해 SVG 노드 수를 줄인다 */}
              {area.w > 0 && Math.abs(i - index) <= 1 && <OnboardingScene kind={s.scene} width={area.w} height={area.h} active={i === index} />}
            </Animated.View>
          ))}
        </View>

        <View style={styles.copy}>
          <View style={styles.label}>
            <Text style={styles.labelText}>{slide.label}</Text>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{slide.t1}</Text>
            <GradientText id={`onb-title-${index}`} text={slide.t2} fontSize={29} lineHeight={37} />
          </View>
          <Text style={styles.sub}>{slide.sub}</Text>
          {index === 0 && <FeatureChips />}
        </View>

        <View style={styles.ctaRow}>
          <Pressable
            disabled={index === 0}
            onPress={() => goTo(Math.max(0, index - 1))}
            style={[styles.prev, index === 0 && { opacity: 0.3 }]} accessibilityRole="button" accessibilityLabel="뒤로">
            <Ionicons name="chevron-back" size={20} color={colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => (isLast ? onDone() : goTo(index + 1))}
            style={({ pressed }) => [styles.next, pressed && { opacity: 0.9 }]}
          >
            <Text style={styles.nextText}>{isLast ? '시작하기' : '다음'}</Text>
          </Pressable>
        </View>
      </View>
    </ScreenGradient>
  );
}

const styles = StyleSheet.create({
  // height:'100%'는 부모가 flex를 안 줘도 화면 전체를 차지하게 하는 보험
  root: { flex: 1, height: '100%', paddingHorizontal: 24, paddingTop: 8 },

  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  segments: { flex: 1, flexDirection: 'row', gap: 5 },
  segment: { height: 4, borderRadius: 2, backgroundColor: colors.border },
  segmentPast: { backgroundColor: colors.greenDeep },
  segmentNow: { backgroundColor: colors.green },
  skip: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },

  // 이미지는 남는 공간만 차지하고, 하단 CTA를 절대 밀어내지 않는다
  imageArea: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 80, marginHorizontal: -18 },

  copy: { flexShrink: 0, alignItems: 'center', gap: 10, paddingTop: 10, paddingBottom: 18 },
  label: { borderWidth: 1, borderColor: colors.greenLine, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.greenTint },
  labelText: { color: colors.green, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  titleBlock: { alignSelf: 'stretch', alignItems: 'center' },
  title: {
    color: colors.text,
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -0.8,
    lineHeight: 37,
    textAlign: 'center',
  },
  sub: { color: colors.textMuted, fontSize: 14, fontWeight: '500', lineHeight: 21, textAlign: 'center' },

  ctaRow: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  prev: {
    width: 54,
    minHeight: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fillSubtle,
    borderWidth: 1,
    borderColor: colors.borderControl,
  },
  next: {
    flex: 1,
    minHeight: 54,
    borderRadius: 16,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.green,
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  nextText: { color: colors.bgRoot, fontSize: 15.5, fontWeight: '800' },
});
