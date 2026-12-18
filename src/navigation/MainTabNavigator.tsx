// src/navigation/MainTabNavigator.tsx — 리디자인 적용판
// 떠 있는 알약 탭바 + 가운데 공 버튼(경기운영).
// tabBarLabel은 문자열 대신 렌더 함수를 쓴다 — React Navigation 기본 라벨은 Text를
// 직접 그려서 nativeText 래퍼(Pretendard 폰트 주입)를 타지 않기 때문.
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../components/nativeText';
import { HomeScreen } from '../features/home/screens/HomeScreen';
import { AttendanceScreen } from '../features/attendance/screens/AttendanceScreen';
import { AssignmentScreen } from '../features/assignment/screens/AssignmentScreen';
import { SettlementScreen } from '../features/settlement/screens/SettlementScreen';
import { TeamHomeScreen } from '../features/team/screens/TeamHomeScreen';
import { colors, alpha } from '../theme';
import { useTeamRealtime } from '../lib/useTeamRealtime';

const Tab = createBottomTabNavigator();

const ACTIVE = colors.greenNav;
const IDLE = colors.tabIdle;

function tabLabel(title: string) {
  return ({ color }: { color: string }) => <Text maxFontSizeMultiplier={1.15} style={[styles.label, { color }]}>{title}</Text>;
}

type TabGlyph = 'home-outline' | 'calendar-outline' | 'ball' | 'card-outline' | 'people-outline';

function tabIcon(name: TabGlyph) {
  return ({ color, focused }: { color: string; focused: boolean }) => (
    <View style={[styles.glyph, name === 'ball' && styles.ring, focused && styles.lit]}>
      {name === 'ball' ? (
        <Image source={require('../../assets/nav-ball.png')} style={styles.ball} resizeMode="contain" />
      ) : (
        <Ionicons name={name} size={22} color={color} />
      )}
    </View>
  );
}

export function MainTabNavigator() {
  useTeamRealtime();
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        tabBarLabelPosition: 'below-icon',
        tabBarIconStyle: styles.iconArea,
        tabBarActiveTintColor: ACTIVE,
        tabBarInactiveTintColor: IDLE,
        tabBarStyle: [styles.bar, { bottom: Math.max(12, insets.bottom) }],
        tabBarItemStyle: styles.item,
        // 화면이 탭바 뒤로 스크롤되도록 — 각 화면은 contentContainer에 size.tabBarClearance 적용
        tabBarBackground: () => <View style={styles.barBg} />,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: tabLabel('홈'),
          tabBarIcon: tabIcon('home-outline'),
        }}
      />
      <Tab.Screen
        name="Attendance"
        component={AttendanceScreen}
        options={{
          tabBarLabel: tabLabel('일정'),
          tabBarIcon: tabIcon('calendar-outline'),
        }}
      />
      <Tab.Screen
        name="Assignment"
        component={AssignmentScreen}
        options={{
          tabBarLabel: tabLabel('경기'),
          tabBarAccessibilityLabel: '경기 운영',
          tabBarIcon: tabIcon('ball'),
        }}
      />
      <Tab.Screen
        name="Settlement"
        component={SettlementScreen}
        options={{
          tabBarLabel: tabLabel('정산'),
          tabBarIcon: tabIcon('card-outline'),
        }}
      />
      <Tab.Screen
        name="Team"
        component={TeamHomeScreen}
        options={{
          tabBarLabel: tabLabel('팀'),
          tabBarIcon: tabIcon('people-outline'),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    start: 14,
    end: 14,
    height: 76,
    paddingVertical: 0,
    paddingBottom: 0,
    paddingHorizontal: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.borderControl,
    backgroundColor: 'transparent',
    elevation: 0,
    shadowColor: '#000',
    shadowOpacity: 0.42,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  barBg: { ...StyleSheet.absoluteFill, borderRadius: 20, backgroundColor: alpha(colors.cardAlt, 0.97) },
  item: { flex: 1, minWidth: 44, minHeight: 44, justifyContent: 'center' },
  // The caption is out of flow. The icon area fills the symmetric tab button
  // padding so each glyph, including the ring, is centered in the bar itself.
  iconArea: { flex: 1, width: 32 },
  glyph: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  ring: {
    borderWidth: 1.5,
    borderColor: colors.green,
    backgroundColor: colors.greenTint,
    boxShadow: '0 0 10px rgba(87,238,154,0.28)',
  },
  ball: { width: 26, height: 26 },
  label: { position: 'absolute', bottom: 3, lineHeight: 15, fontSize: 11, fontWeight: '700' },
  lit: {
    backgroundColor: colors.greenSoft,
    boxShadow: '0 0 14px rgba(87,238,154,0.45)',
  },
});
