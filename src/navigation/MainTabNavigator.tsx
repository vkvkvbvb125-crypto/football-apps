// src/navigation/MainTabNavigator.tsx — 글래스 버블 탭바 v3
// 떠 있는 반투명 알약 바 + 선택 탭 뒤 납작한 유리 알약(Animated로 이동).
// 라벨 없이 아이콘 5개, 가운데는 행성 링 = 매치데이(경기 전·당일·종료 후가 자동으로 바뀌는 경기 하루).
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createRef, useEffect, useRef, useState, type RefObject } from 'react';
import { Animated, Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Pressable } from '../components/Pressable';
import { reduceMotion, springs, useReduceMotion } from '../lib/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/nativeText';
import { PlanetStill } from '../components/PlanetStill';
import { HomeScreen } from '../features/home/screens/HomeScreen';
import { AttendanceScreen } from '../features/attendance/screens/AttendanceScreen';
import { MatchdayScreen } from '../features/matchday/screens/MatchdayScreen';
import { SettlementScreen } from '../features/settlement/screens/SettlementScreen';
import { TeamHomeScreen } from '../features/team/screens/TeamHomeScreen';
import { useSettlementStore } from '../features/settlement/stores/settlementStore';
import { colors, alpha } from '../theme';
import { useTeamRealtime } from '../lib/useTeamRealtime';

const Tab = createBottomTabNavigator();

const BAR_H = 62;
const BAR_INSET = 18; // 좌우·아래 여백
const BAR_PAD = 6;
const BUBBLE_W = 60;
const BUBBLE_H = 46; // 바 안에 납작하게 들어앉는 알약
const ICON = 24;
const RING = 48;

type Glyph = 'home-outline' | 'calendar-outline' | 'card-outline' | 'people-outline';
const TABS: Record<string, { label: string; glyph?: Glyph }> = {
  Home: { label: '홈', glyph: 'home-outline' },
  Attendance: { label: '일정', glyph: 'calendar-outline' },
  Matchday: { label: '매치데이' },
  Settlement: { label: '정산', glyph: 'card-outline' },
  Team: { label: '팀', glyph: 'people-outline' },
};

// 바 배경: expo-blur 실제 배경 블러 + 은은한 틴트. iOS·웹은 그대로, Android는 API 31(12)+만 —
// 탭 화면을 BlurTargetView로 감싸고(MainTabNavigator screenLayout) 그 ref를 blurTarget으로 넘긴다.
// API 30 이하는 expo-blur 성능 이슈로 기존 cardAlt 90% 반투명 대체.
const realBlur = Platform.OS !== 'android' || (Platform.Version as number) >= 31;
// 선택 버블(웹)은 기존처럼 backdrop-filter
const webBlur = Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px) saturate(140%)' } as unknown as ViewStyle) : null;

/** 미납 = 입금 확인도, 입금했어요 표시도 없는 몫 (홈·정산 화면의 '미납'과 같은 기준) */
function useUnpaidCount() {
  return useSettlementStore((s) => (s.current ? s.current.shares.filter((x) => !x.paid && !x.markedPaid).length : 0));
}

function GlassTabBar({ state, descriptors, navigation, blurTarget }: BottomTabBarProps & { blurTarget: RefObject<View | null> }) {
  const insets = useSafeAreaInsets();
  const unpaid = useUnpaidCount();
  const [width, setWidth] = useState(0);
  const itemW = width > 0 ? (width - BAR_PAD * 2) / state.routes.length : 0;
  const bubbleX = useRef(new Animated.Value(0)).current;
  const scales = useRef(state.routes.map((_, i) => new Animated.Value(i === state.index ? 1.12 : 1))).current;
  const placed = useRef(false);

  useEffect(() => {
    if (!itemW) return;
    const x = BAR_PAD + state.index * itemW + (itemW - BUBBLE_W) / 2;
    // 처음 자리 잡을 때는 바로, 이후 탭 이동은 스프링으로
    const still = reduceMotion();
    if (!placed.current || still) {
      bubbleX.setValue(x);
      placed.current = true;
    } else {
      Animated.spring(bubbleX, { toValue: x, ...springs.toggle, useNativeDriver: true }).start();
    }
    scales.forEach((v, i) => {
      const to = i === state.index ? 1.12 : 1;
      if (still) v.setValue(to);
      else Animated.spring(v, { toValue: to, ...springs.toggle, useNativeDriver: true }).start();
    });
  }, [state.index, itemW]);

  const bottom = Math.max(BAR_INSET, insets.bottom);
  return (
    <>
    {/* 바 아래 흐림 — 바 뒤로 지나가는 글자가 바와 겹쳐 반쯤 잘려 보이지 않게 화면 바닥을 배경색으로 서서히 덮는다 */}
    <LinearGradient
      pointerEvents="none"
      colors={[alpha(colors.bgRoot, 0), alpha(colors.bgRoot, 0.9), colors.bgRoot]}
      locations={[0, 0.4, 0.75]}
      style={[styles.scrim, { height: bottom + BAR_H + 56 }]}
    />
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.bar, { bottom }]}
    >
      {/* 유리 바: 실제 배경 블러(iOS·웹·Android 12+)/반투명(Android 11 이하), 아주 옅은 무지갯빛, 얇은 하이라이트 테두리 */}
      <View pointerEvents="none" style={styles.barGlass}>
        {realBlur && (
          <BlurView
            tint="dark"
            intensity={40}
            blurTarget={blurTarget}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={StyleSheet.absoluteFill}
          />
        )}
        {realBlur && <View style={styles.barTint} />}
        <LinearGradient
          colors={['rgba(120,210,255,0.06)', 'rgba(255,255,255,0)', 'rgba(255,160,230,0.05)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(255,255,255,0.09)', 'rgba(255,255,255,0)']}
          end={{ x: 0, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </View>

      {itemW > 0 && (
        <Animated.View pointerEvents="none" style={[styles.bubble, webBlur, { transform: [{ translateX: bubbleX }] }]}>
          <LinearGradient
            colors={['rgba(255,255,255,0.20)', 'rgba(255,255,255,0.06)', 'rgba(140,255,200,0.08)']}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}

      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const tab = TABS[route.name];
        const showBadge = route.name === 'Settlement' && unpaid > 0;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            aria-selected={focused}
            accessibilityLabel={showBadge ? `${tab.label}, 미납 ${unpaid}명` : tab.label}
            onPress={onPress}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            testID={descriptors[route.key].options.tabBarButtonTestID}
            style={styles.item}
          >
            <Animated.View style={{ transform: [{ scale: scales[i] }] }}>
              {tab.glyph ? (
                <View style={styles.glyph}>
                  <Ionicons name={tab.glyph} size={ICON} color={focused ? colors.greenNav : colors.tabIdle} />
                  {showBadge && (
                    <View style={styles.badge}>
                      <Text maxFontSizeMultiplier={1} style={styles.badgeText}>{unpaid > 99 ? '99+' : unpaid}</Text>
                    </View>
                  )}
                </View>
              ) : (
                <View style={[styles.ring, focused && styles.ringLit]}>
                  <PlanetStill size={34} />
                </View>
              )}
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
    </>
  );
}

export function MainTabNavigator() {
  useTeamRealtime();
  const still = useReduceMotion();
  // 탭 화면마다 BlurTargetView ref 하나 — 바는 지금 보이는 화면의 것을 블러한다 (바는 대상 밖 형제여야 함)
  const targets = useRef<Record<string, RefObject<View | null>>>({}).current;
  const targetFor = (key: string) => (targets[key] ??= createRef<View>());
  return (
    <Tab.Navigator
      tabBar={(props) => <GlassTabBar {...props} blurTarget={targetFor(props.state.routes[props.state.index].key)} />}
      // iOS·웹에서 BlurTargetView는 일반 View
      screenLayout={({ route, children }) => (
        <BlurTargetView ref={targetFor(route.key)} style={styles.blurTarget}>
          {children}
        </BlurTargetView>
      )}
      // 화면이 탭바 뒤로 스크롤되도록 — 각 화면은 contentContainer에 size.tabBarClearance 적용
      // 탭 전환: 살짝 옆으로 밀리며 겹쳐 사라지는 전환을 스프링으로. '동작 줄이기'면 짧은 페이드만
      screenOptions={
        still
          ? { headerShown: false, animation: 'fade' }
          : { headerShown: false, animation: 'shift', transitionSpec: { animation: 'spring', config: springs.tab } }
      }
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Attendance" component={AttendanceScreen} />
      <Tab.Screen name="Matchday" component={MatchdayScreen} />
      <Tab.Screen name="Settlement" component={SettlementScreen} />
      <Tab.Screen name="Team" component={TeamHomeScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  // 배경을 칠해야 Android 블러가 투명 대신 화면 바탕을 흐린다 (씬 배경과 같은 색이라 iOS·웹 변화 없음)
  blurTarget: { flex: 1, backgroundColor: colors.bgRoot },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: {
    position: 'absolute',
    start: BAR_INSET,
    end: BAR_INSET,
    height: BAR_H,
    paddingHorizontal: BAR_PAD,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.38,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  barGlass: {
    ...StyleSheet.absoluteFill,
    borderRadius: BAR_H / 2,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.13)',
    backgroundColor: realBlur ? 'transparent' : alpha(colors.cardAlt, 0.9),
  },
  // 블러 위 틴트 — 아이콘 가독성 보정 (낮추면 더 비치고, 올리면 더 또렷)
  barTint: { ...StyleSheet.absoluteFill, backgroundColor: alpha(colors.cardAlt, 0.22) },
  bubble: {
    position: 'absolute',
    left: 0,
    top: 7,
    width: BUBBLE_W,
    height: BUBBLE_H,
    borderRadius: BUBBLE_W / 2,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  item: { flex: 1, minWidth: 44, height: BAR_H, alignItems: 'center', justifyContent: 'center' },
  glyph: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.red,
    borderWidth: 1.5,
    borderColor: colors.cardAlt,
  },
  badgeText: { color: '#1A0505', fontSize: 10, lineHeight: 12, fontWeight: '700' },
  ring: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: alpha(colors.green, 0.85),
    backgroundColor: colors.bgRoot,
  },
  // 행성 선택: 링이 또렷해지고 은은한 초록 빛만 (비선택은 글로우 없음)
  ringLit: {
    borderColor: colors.green,
    shadowColor: colors.green,
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});
