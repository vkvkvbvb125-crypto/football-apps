// 화면 20개 기준 — 새로 만들거나 채운 화면 캡처용 웹 미리보기 진입점. 앱 번들에는 들어가지 않는다 (앱 진입점은 index.ts).
// 실제 화면 컴포넌트를 샘플 데이터로 띄운다. 스토어의 불러오기 함수는 아무것도 안 하게 바꿔 네트워크·DB 를 쓰지 않는다.
// ?screen=loading|onboarding|signup|forgot|reset|teamstart|teamsettings|login|permissions|mypage|settings|error|offline|notifications|notifications-error|members|team
// 실행 방법: scripts/screens-preview/capture.mjs 참고.
import { registerRootComponent } from 'expo';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainTabNavigator } from '../../src/navigation/MainTabNavigator';
import { colors } from '../../src/theme';
import { useAppFonts } from '../../src/lib/fonts';
import { useTeamStore } from '../../src/features/team/stores/teamStore';
import { useAuthStore } from '../../src/features/auth/stores/authStore';
import { useAttendanceStore } from '../../src/features/attendance/stores/attendanceStore';
import { useAssignmentStore } from '../../src/features/assignment/stores/assignmentStore';
import { useSettlementStore } from '../../src/features/settlement/stores/settlementStore';
import { useNotificationsStore } from '../../src/features/notifications/stores/notificationsStore';
import { useBookingStore } from '../../src/features/booking/bookingStore';
import { useAnnouncementsStore } from '../../src/features/announcements/stores/announcementsStore';
import { usePollsStore } from '../../src/features/polls/stores/pollsStore';
import { useMatchdayStore } from '../../src/features/matchday/stores/matchdayStore';
import { PermissionsScreen } from '../../src/features/permissions/PermissionsScreen';
import { MyPageScreen } from '../../src/features/account/MyPageScreen';
import { SettingsScreen } from '../../src/features/account/SettingsScreen';
import { TeamSettingsScreen } from '../../src/features/team/screens/TeamSettingsScreen';
import { ErrorScreen } from '../../src/components/ErrorBoundary';
import { OfflineBanner } from '../../src/components/OfflineBanner';
import { LoginScreen } from '../../src/features/auth/screens/LoginScreen';
import { SignUpScreen } from '../../src/features/auth/screens/SignUpScreen';
import { ForgotPasswordScreen } from '../../src/features/auth/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../../src/features/auth/screens/ResetPasswordScreen';
import { OnboardingScreen } from '../../src/features/onboarding/screens/OnboardingScreen';
import { TeamStartScreen } from '../../src/features/team/screens/TeamStartScreen';
import { ActivityIndicator } from 'react-native';
import { PlaceDetailModal } from '../../src/features/attendance/components/PlaceDetailModal';
import { ScreenBackground } from '../../src/components/ScreenBackground';

const screen = new URLSearchParams(globalThis.location?.search ?? '').get('screen') ?? 'mypage';
const noop = async () => {};
const now = Date.now();
const iso = (t: number) => new Date(t).toISOString();

// 샘플 데이터 — 캡처 전용
const NAMES = ['김민준', '이서준', '박도윤', '최예준', '정시우', '강하준', '조지호', '윤주원'];
const members = NAMES.map((n, i) => ({
  id: `m${i + 1}`, userId: `u${i + 1}`, role: i === 0 ? ('admin' as const) : ('member' as const),
  skillTag: (['상', '중', '하'] as const)[i % 3], position: null, displayName: n, avatarUrl: null,
}));
const team = { id: 't1', name: 'FC 샘플유나이티드', invite_code: 'SAMPLE-01', home_place_name: null, home_address: null, home_latitude: null, home_longitude: null, sport: 'futsal' as const, created_by: 'u1', created_at: iso(now) };
const team2 = { ...team, id: 't2', name: '샘플 조기축구회', sport: 'football' as const };
const memberships = [{ membershipId: 'm1', role: 'admin' as const, team }, { membershipId: 'x2', role: 'member' as const, team: team2 }];

const sampleSession = { user: { id: 'u1', email: 'sample@example.com', app_metadata: { provider: 'kakao' }, user_metadata: {} } } as any;
useAuthStore.setState({ initialized: true, session: sampleSession });
// 서버가 없어 supabase 세션 확인이 세션을 비운다 — 샘플 세션을 다시 넣는다
useAuthStore.subscribe((s) => { if (!s.session) useAuthStore.setState({ session: sampleSession }); });
useTeamStore.setState({ memberships, activeTeam: memberships[0], members, loaded: true, loadMembers: noop, loadMemberships: noop });
useAttendanceStore.setState({ teamId: 't1', matches: [], loaded: true, loadMatches: noop });
useAssignmentStore.setState({ assignments: [], loaded: true, loadAssignments: noop });
useSettlementStore.setState({ load: noop, loaded: true, current: null, past: [] });
useAnnouncementsStore.setState({ loaded: true, loadAnnouncements: noop, announcements: [] });
usePollsStore.setState({ loaded: true, loadPolls: noop, polls: [] });
useBookingStore.setState({ load: noop });
useMatchdayStore.setState({ load: noop });
const n = (id: string, title: string, body: string, h: number, is_read = false) =>
  ({ id, user_id: 'u1', team_id: 't1', title, body, is_read, created_at: iso(now - h * 3600_000) }) as any;
useNotificationsStore.setState({
  load: noop,
  markAllRead: noop,
  loaded: true,
  error: screen === 'notifications-error',
  notifications: screen === 'notifications'
    ? [n('n1', '[샘플] 토요일 경기 참석 투표', '금요일 밤 10시에 마감돼요', 2), n('n2', '[샘플] 정산 요청', '12월 구장비 15,000원', 26, true)]
    : [],
});

const Stack = createNativeStackNavigator();
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } };
const initial: Record<string, string> = { mypage: 'MyPage', settings: 'AppSettings', teamsettings: 'TeamSettings' };

function Preview() {
  useAppFonts();
  let body;
  if (screen === 'permissions') body = <PermissionsScreen onDone={() => {}} />;
  else if (screen === 'error') body = <ErrorScreen onRetry={() => {}} />;
  else if (screen === 'login') body = <LoginScreen navigation={{ navigate: () => {} }} />;
  else if (screen === 'signup') body = <SignUpScreen navigation={{ navigate: () => {}, goBack: () => {} }} />;
  else if (screen === 'forgot') body = <ForgotPasswordScreen navigation={{ navigate: () => {}, goBack: () => {} }} />;
  else if (screen === 'reset') body = <ResetPasswordScreen />;
  else if (screen === 'onboarding') body = <OnboardingScreen onDone={() => {}} />;
  else if (screen === 'teamstart') body = <TeamStartScreen />;
  else if (screen === 'placedetail')
    body = <PlaceDetailModal visible onClose={() => {}} name="[샘플] 잠실 풋살파크 A구장" category="스포츠,레저 > 풋살장" address="서울 송파구 올림픽로 25" latitude={37.5146} longitude={127.0736} />;
  // 로딩(스플래시 뒤·팀 불러오는 중) — RootNavigator 의 LoadingScreen 과 같은 구성
  else if (screen === 'loading')
    body = (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgScreen }}>
        <ScreenBackground />
        <ActivityIndicator size="large" color={colors.green} />
      </View>
    );
  else
    body = (
      <NavigationContainer theme={theme}>
        <Stack.Navigator initialRouteName={initial[screen] ?? 'Main'} screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Main" component={MainTabNavigator} initialParams={{ screen: screen === 'offline' ? 'Home' : 'Team' }} />
          <Stack.Screen name="MyPage" component={MyPageScreen} />
          <Stack.Screen name="AppSettings" component={SettingsScreen} />
          <Stack.Screen name="TeamSettings" component={TeamSettingsScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    );
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bgRoot }}>
        {body}
        {screen === 'offline' && <OfflineBanner force />}
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
