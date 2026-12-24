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
import { EvenIcon, navDraft } from '../kickday/navDraft';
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
  const draft = navDraft.on;
  const raised = draft === 'raised';
  return (
    <View accessibilityRole="tablist" pointerEvents={raised ? 'box-none' : 'auto'} style={[styles.bar, raised && styles.barRaised, { paddingBottom: Math.max(8, insets.bottom) }]}>
      {raised && <View style={styles.barFace} />}
      {tabs.map((label) => {
        const { route, icon } = BAR[label];
        const target = state.routes.find((r) => r.name === route);
        if (!target) return null;
        const focused = (PARENT[current] ?? current) === route;
        const tint = focused ? color.accent : color.secondary;
        const showBadge = route === 'Settlement' && unpaid > 0;
        const badge = showBadge && (
          <View style={[styles.badge, draft && [styles.badgeDraft, { width: unpaid > 99 ? 29 : unpaid > 9 ? 21 : 17 }]]}>
            <Text maxFontSizeMultiplier={1} style={styles.badgeText}>{unpaid > 99 ? '99+' : unpaid}</Text>
          </View>
        );
        const center = !!draft && route === 'Team';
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
            style={[styles.item, draft && styles.itemDraft, center && raised && styles.itemRaised]}
          >
            {center && !raised && <View style={[styles.tile, focused && styles.centerOn]} />}
            {draft ? (
              <View style={center && raised && [styles.circle, focused && styles.centerOn]}>
                <EvenIcon name={route === 'Discover' ? 'shirt' : icon} color={center ? (focused ? color.onAccent : color.text) : tint} fill={focused && !center ? '#45f5a522' : 'none'} />
                {badge}
              </View>
            ) : (
              <View>
                <Icon name={icon} size={22} color={tint} strokeWidth={focused ? 2.3 : 2} fill={focused ? '#45f5a522' : 'none'} />
                {badge}
              </View>
            )}
            <Text maxFontSizeMultiplier={1.3} style={[styles.label, { color: center && !raised ? (focused ? color.onAccent : color.text) : tint }, focused && styles.labelOn]}>{label}</Text>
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

// 시안 raised: 예전 앱의 가운데 버튼 값(고리 48, 위로 14)
const CIRCLE = 48;
const LIFT = 14;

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
  // 아래는 시안(navDraft)에서만 쓴다
  // 바깥 상자를 위로 LIFT 만큼 넓혀 솟은 부분도 눌리게 한다(Android 는 부모 밖을 누를 수 없다). 화면 높이는 그대로다
  barRaised: { marginTop: -LIFT, paddingTop: LIFT + 9, borderTopWidth: 0, backgroundColor: 'transparent' },
  barFace: { position: 'absolute', top: LIFT, bottom: 0, left: 0, right: 0, backgroundColor: color.tab, borderTopWidth: 1, borderTopColor: '#262E30' },
  itemDraft: { justifyContent: 'flex-start', paddingTop: 3 },
  itemRaised: { marginTop: -LIFT - 9, paddingTop: 0 },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: color.selected, borderWidth: 2, borderColor: '#2FA673', boxShadow: `0 0 0 3px ${color.tab}` }, // 바 색 테: 뒤로 민트 버튼이 지나가도 붙어 보이지 않게
  tile: { position: 'absolute', top: -2, bottom: -2, width: 60, borderRadius: 15, backgroundColor: color.selected, borderWidth: 1.5, borderColor: '#2FA673' },
  centerOn: { backgroundColor: color.accent, borderColor: color.accent },
  // 왼쪽을 고정해 두 자리·99+ 는 바깥으로 자란다 — 지갑을 덮지 않는다
  badgeDraft: { right: undefined, left: 15, top: -6 },
  badgeText: { color: '#1A0505', fontSize: 10, lineHeight: 12, fontWeight: '800' },
});
