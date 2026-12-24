// src/navigation/MainTabNavigator.tsx — 떠 있는 둥근 유리 탭바, 가운데는 행성 (예전 시안: origin/feature/split-layout, CEO 최종 지시)
// 아이콘+라벨 5개: 홈·경기·팀·정산·내 정보 (tokens.tabs 순서). 선택된 탭만 민트 빛 알약, 가운데 '팀'은 고리 안의 행성. 규칙: docs/design/nav-icons
// 월간 일정(Attendance)·매치데이는 탭바에 없는 라우트다 — 홈 버튼과 푸시(screen 이름)가 그대로 들어온다.
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurTargetView, BlurView } from 'expo-blur';
import { createRef, useEffect, useRef, useState, type RefObject } from 'react';
import { Image, Keyboard, Platform, StyleSheet, View, type ImageStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/nativeText';
import { HomeScreen } from '../features/home/screens/HomeScreen';
import { AttendanceScreen } from '../features/attendance/screens/AttendanceScreen';
import { MatchdayScreen } from '../features/matchday/screens/MatchdayScreen';
import { SettlementScreen } from '../features/settlement/screens/SettlementScreen';
import { TeamHomeScreen } from '../features/team/screens/TeamHomeScreen';
import { ClubScreen } from '../features/team/screens/ClubScreen';
import { CostsScreen } from '../features/settlement/screens/CostsScreen';
import { DiscoverScreen } from '../features/discover/screens/DiscoverScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { dueCount, useSettlementStore } from '../features/settlement/stores/settlementStore';
import { useTeamStore } from '../features/team/stores/teamStore';
import { useTeamRealtime } from '../lib/useTeamRealtime';
import { useReduceMotion, springs } from '../lib/motion';
import { EvenIcon, type IconName } from '../kickday/Icon';
import { color, tabs, type KickTab } from '../kickday/tokens';
import { alpha } from '../theme';
import { BAR_H, LABEL, barBottom } from './TabBarSpace';

const Tab = createBottomTabNavigator();

// 탭 라벨(tokens.tabs) → 라우트·아이콘 (경기는 유니폼 — 시안의 달력은 홈의 '일정' 달력과 헷갈린다)
const BAR: Record<KickTab, { route: string; icon: IconName }> = {
  홈: { route: 'Home', icon: 'house' },
  경기: { route: 'Discover', icon: 'shirt' },
  팀: { route: 'Team', icon: 'users' },
  정산: { route: 'Settlement', icon: 'wallet' },
  '내 정보': { route: 'Profile', icon: 'user-round' },
};

// 팀장은 관리 화면이 탭의 첫 화면이다: 팀=82, 정산=85·86. 팀원은 54·46
const ADMIN: Record<string, string> = { Team: 'Club', Settlement: 'Costs' };
// 탭바에 없는 화면에서 켜 둘 탭 (web/prototype.js: calendar→경기, match→팀)
const PARENT: Record<string, string> = { Attendance: 'Discover', Matchday: 'Team', Club: 'Team', Costs: 'Settlement' };

// 뒤 화면을 흐리게 비춘다. Android 는 12(API 31)부터만 부담 없이 되므로 그 아래는 거의 불투명한 면으로 대신한다
const blurs = Platform.OS !== 'android' || Number(Platform.Version) >= 31;

/** 유리 면: 흐림 + 어두운 틴트(글자가 읽히게) + 위에서 내려오는 옅은 빛 + 얇은 밝은 테두리 */
function Glass({ target }: { target?: RefObject<View | null> }) {
  return (
    <View pointerEvents="none" style={styles.glass}>
      {blurs && <BlurView tint="dark" intensity={40} blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: alpha(color.tab, blurs ? 0.78 : 0.95) }]} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="tabSheen" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.12} />
            <Stop offset="0.6" stopColor="#fff" stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tabSheen)" />
      </Svg>
    </View>
  );
}

/** 선택된 탭 뒤의 유리 알약과 은은한 민트 빛 */
function Lit() {
  return (
    <View pointerEvents="none" style={styles.lit}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="tabLit" cx="50%" cy="42%" r="62%">
            <Stop offset="0" stopColor={color.accent} stopOpacity={0.34} />
            <Stop offset="1" stopColor={color.accent} stopOpacity={0.06} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tabLit)" />
      </Svg>
    </View>
  );
}

/** 글자를 치는 동안은 떠 있는 바가 쓰던 칸을 가리지 않게 치운다 */
function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const subs = [Keyboard.addListener('keyboardDidShow', () => setShown(true)), Keyboard.addListener('keyboardDidHide', () => setShown(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return shown;
}

export function KickdayTabBar({ state, navigation, blurTarget }: BottomTabBarProps & { blurTarget?: RefObject<View | null> }) {
  const insets = useSafeAreaInsets();
  const typing = useKeyboardShown();
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  const unpaid = useSettlementStore((s) => dueCount(s, isAdmin));
  const current = state.routes[state.index].name;
  if (typing) return null;
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { bottom: barBottom(insets.bottom) }]}>
      <Glass target={blurTarget} />
      {tabs.map((label) => {
        const { route, icon } = BAR[label];
        const target = state.routes.find((r) => r.name === route);
        if (!target) return null;
        const focused = (PARENT[current] ?? current) === route;
        const tint = focused ? color.accent : color.secondary;
        const showBadge = route === 'Settlement' && unpaid > 0;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: target.key, canPreventDefault: true });
          const first = (isAdmin && ADMIN[route]) || route;
          if (current !== first && !event.defaultPrevented) navigation.navigate(first, state.routes.find((r) => r.name === first)?.params);
        };
        return (
          <Pressable
            key={route}
            accessibilityRole="tab"
            aria-selected={focused}
            accessibilityLabel={showBadge ? `${label}, ${isAdmin ? '미납' : '내가 낼 정산'} ${unpaid}건` : label}
            onPress={onPress} // onLongPress 를 달면 0.5초 넘게 누른 뒤 뗄 때 onPress 가 오지 않는다
            style={styles.item}
          >
            {focused && <Lit />}
            {route === 'Team' ? (
              // 행성은 늘 보이지만, 선택되지 않으면 고리도 빛도 가라앉는다
              <View style={[styles.ring, focused && styles.ringOn]}>
                <Image source={require('../../assets/planet.png')} accessible={false} fadeDuration={0} style={[styles.planet, !focused && styles.planetOff] as ImageStyle[]} />
              </View>
            ) : (
              <View style={styles.icon}>
                <EvenIcon name={icon} box={22} color={tint} fill={focused ? '#45f5a522' : 'none'} />
                {showBadge && (
                  <View style={[styles.badge, { width: unpaid > 99 ? 29 : unpaid > 9 ? 21 : 17 }]}>
                    <Text maxFontSizeMultiplier={1} style={styles.badgeText}>{unpaid > 99 ? '99+' : unpaid}</Text>
                  </View>
                )}
              </View>
            )}
            <Text maxFontSizeMultiplier={LABEL.max} style={[styles.label, { color: tint }, focused && styles.labelOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MainTabNavigator() {
  useTeamRealtime();
  const still = useReduceMotion();
  // Android 흐림은 비출 화면을 BlurTargetView 로 감싸 알려 줘야 한다(iOS·웹에서는 일반 View). 지금 보이는 화면의 것을 넘긴다
  const targets = useRef<Record<string, RefObject<View | null>>>({}).current;
  const targetOf = (key: string) => (targets[key] ??= createRef<View>());
  return (
    <Tab.Navigator
      tabBar={(props) => <KickdayTabBar {...props} blurTarget={targetOf(props.state.routes[props.state.index].key)} />}
      screenLayout={({ route, children }) => <BlurTargetView ref={targetOf(route.key)} style={styles.scene}>{children}</BlurTargetView>}
      screenOptions={
        still
          ? { headerShown: false, animation: 'fade' }
          : { headerShown: false, animation: 'shift', transitionSpec: { animation: 'spring', config: springs.tab } }
      }
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Discover" component={DiscoverScreen} />
      <Tab.Screen name="Attendance" component={AttendanceScreen} />
      <Tab.Screen name="Team" component={TeamHomeScreen} />
      <Tab.Screen name="Settlement" component={SettlementScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
      <Tab.Screen name="Matchday" component={MatchdayScreen} />
      <Tab.Screen name="Club" component={ClubScreen} />
      <Tab.Screen name="Costs" component={CostsScreen} />
    </Tab.Navigator>
  );
}

const RING = 44; // 예전 48 — 아래에 이름표가 들어가게 줄였다. 행성도 같은 비율(34 → 31)

const styles = StyleSheet.create({
  scene: { flex: 1, backgroundColor: color.bg }, // 바탕이 칠해져 있어야 Android 흐림이 투명 대신 화면색을 흐린다
  bar: { position: 'absolute', left: 18, right: 18, bottom: 0, minHeight: BAR_H, paddingHorizontal: 6, flexDirection: 'row', borderRadius: BAR_H / 2, boxShadow: '0 8px 18px rgba(0,0,0,0.38)' },
  glass: { ...StyleSheet.absoluteFill, borderRadius: BAR_H / 2, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  item: { flex: 1, minHeight: BAR_H, alignItems: 'center', paddingTop: 5, paddingBottom: 4 },
  lit: { position: 'absolute', top: 5, bottom: 3, left: 1, right: 1, borderRadius: 24 /* 바와 같은 둥글기면 '내 정보'가 아랫변에 닿는다 */, overflow: 'hidden', borderWidth: 1, borderColor: alpha(color.accent, 0.3) },
  icon: { marginTop: 14, marginBottom: 9 }, // 고리(44)와 같은 자리를 써서 다섯 이름표가 한 줄에 선다
  ring: { width: RING, height: RING, marginBottom: 1, borderRadius: RING / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#47605A', backgroundColor: '#070B0C' },
  ringOn: { borderColor: color.accent, boxShadow: `0 0 12px ${alpha(color.accent, 0.6)}` },
  planet: { width: 31, height: 31 },
  planetOff: { opacity: 0.6 },
  label: { fontSize: LABEL.size, lineHeight: LABEL.line, fontWeight: '600' },
  labelOn: { fontWeight: '700' },
  // 왼쪽을 고정해 두 자리·99+ 는 바깥으로 자란다 — 지갑을 덮지 않는다
  badge: {
    position: 'absolute',
    top: -6,
    left: 15,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.danger,
    borderWidth: 1.5,
    borderColor: color.tab,
  },
  badgeText: { color: '#1A0505', fontSize: 10, lineHeight: 12, fontWeight: '800' },
});
