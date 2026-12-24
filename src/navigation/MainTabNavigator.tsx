// src/navigation/MainTabNavigator.tsx — Kickday-Kit 탭바 (docs/kickday-kit/native/Kickday.ts TabBar + web/theme.css .foot)
// 바닥 고정 평면 바, 아이콘+라벨 5개: 홈·경기·팀·정산·내 정보 (tokens.tabs 순서).
// 월간 일정(Attendance)·매치데이는 탭바에 없는 라우트다 — 홈 버튼과 푸시(screen 이름)가 그대로 들어온다.
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { Icon, type IconName } from '../kickday/Icon';
import { color, tabs, type KickTab } from '../kickday/tokens';

const Tab = createBottomTabNavigator();

// 탭 라벨(tokens.tabs) → 라우트·아이콘 (web/prototype.js nav: house·calendar-check·users·wallet·user-round)
const BAR: Record<KickTab, { route: string; icon: IconName }> = {
  홈: { route: 'Home', icon: 'house' },
  경기: { route: 'Discover', icon: 'calendar-check' },
  팀: { route: 'Team', icon: 'users' },
  정산: { route: 'Settlement', icon: 'wallet' },
  '내 정보': { route: 'Profile', icon: 'user-round' },
};

// 팀장은 관리 화면이 탭의 첫 화면이다: 팀=82, 정산=85·86. 팀원은 54·46
const ADMIN: Record<string, string> = { Team: 'Club', Settlement: 'Costs' };
// 탭바에 없는 화면에서 켜 둘 탭 (web/prototype.js: calendar→경기, match→팀)
const PARENT: Record<string, string> = { Attendance: 'Discover', Matchday: 'Team', Club: 'Team', Costs: 'Settlement' };

function KickdayTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const isAdmin = useTeamStore((s) => s.activeTeam?.role === 'admin');
  const unpaid = useSettlementStore((s) => dueCount(s, isAdmin));
  const current = state.routes[state.index].name;
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: Math.max(8, insets.bottom) }]}>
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
            <View>
              <Icon name={icon} size={22} color={tint} strokeWidth={focused ? 2.3 : 2} fill={focused ? '#45f5a522' : 'none'} />
              {showBadge && (
                <View style={styles.badge}>
                  <Text maxFontSizeMultiplier={1} style={styles.badgeText}>{unpaid > 99 ? '99+' : unpaid}</Text>
                </View>
              )}
            </View>
            <Text maxFontSizeMultiplier={1.3} style={[styles.label, { color: tint }, focused && styles.labelOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MainTabNavigator() {
  useTeamRealtime();
  const still = useReduceMotion();
  return (
    <Tab.Navigator
      tabBar={(props) => <KickdayTabBar {...props} />}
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

const styles = StyleSheet.create({
  // .foot: 배경 #131719, 위 선 #262E30, 위 7→8 · 아래 12→8(안전 영역이 더 크면 그만큼)
  bar: { flexDirection: 'row', backgroundColor: color.tab, borderTopWidth: 1, borderTopColor: '#262E30', paddingTop: 8, paddingHorizontal: '2%' },
  item: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  labelOn: { fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.danger,
    borderWidth: 1.5,
    borderColor: color.tab,
  },
  badgeText: { color: '#1A0505', fontSize: 10, lineHeight: 12, fontWeight: '800' },
});
