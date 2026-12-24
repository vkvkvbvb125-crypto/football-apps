import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { DarkTheme, NavigationContainer, StackActions, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuthStore } from '../features/auth/stores/authStore';
import { LoginScreen } from '../features/auth/screens/LoginScreen';
import { EmailLoginScreen } from '../features/auth/screens/EmailLoginScreen';
import { SocialLoginScreen } from '../features/auth/screens/SocialLoginScreen';
import { SignUpScreen } from '../features/auth/screens/SignUpScreen';
import { ForgotPasswordScreen } from '../features/auth/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../features/auth/screens/ResetPasswordScreen';
import { useHandoff } from '../lib/handoff';
import { LoginHandoff } from '../features/auth/LoginHandoff';
import { onAccessLost, useTeamStore } from '../features/team/stores/teamStore';
import { TeamStartScreen } from '../features/team/screens/TeamStartScreen';
import { useOnboardingStore } from '../features/onboarding/stores/onboardingStore';
import { OnboardingScreen } from '../features/onboarding/screens/OnboardingScreen';
import { PermissionsScreen } from '../features/onboarding/screens/PermissionsScreen';
import { clearInvite, usePendingInvite } from '../features/team/stores/pendingInviteStore';
import { MainScreen } from '../features/tour/MainScreen';
import { RosterScreen } from '../features/attendance/screens/RosterScreen';
import { MatchDetailScreen } from '../features/attendance/screens/MatchDetailScreen';
import { MatchFormScreen } from '../features/attendance/screens/MatchFormScreen';
import { BookingScreen } from '../features/booking/BookingScreen';
import { OpenMatchScreen } from '../features/discover/screens/OpenMatchScreen';
import { PublishMatchScreen } from '../features/discover/screens/PublishMatchScreen';
import { openMatches } from '../features/discover/openMatchService';
import { ApplicationsScreen } from '../features/recruit/ApplicationsScreen';
import { HiringScreen } from '../features/recruit/HiringScreen';
import { SettlementFormScreen } from '../features/settlement/screens/SettlementFormScreen';
import { SettlementAccountScreen } from '../features/settlement/screens/SettlementAccountScreen';
import { PastSettlementsScreen } from '../features/settlement/screens/PastSettlementsScreen';
import { TeamSettingsScreen } from '../features/team/screens/TeamSettingsScreen';
import { MembersScreen } from '../features/team/screens/MembersScreen';
import { RegionScreen } from '../features/team/screens/RegionScreen';
import { AnnouncementsScreen } from '../features/announcements/screens/AnnouncementsScreen';
import { AnnouncementScreen } from '../features/announcements/screens/AnnouncementScreen';
import { registerForPushNotifications, subscribeToPushEvents } from '../features/notifications/services/pushService';
import { useNotificationsStore } from '../features/notifications/stores/notificationsStore';
import { usePushNavigation } from '../features/notifications/usePushNavigation';
import { NotificationsScreen } from '../features/notifications/NotificationsScreen';
import { MyPageScreen } from '../features/profile/MyPageScreen';
import { RecordsScreen } from '../features/profile/RecordsScreen';
import { AppSettingsScreen } from '../features/account/AppSettingsScreen';
import { ConnectionErrorScreen } from '../features/offline/ConnectionErrorScreen';
import { SavedScheduleScreen } from '../features/offline/SavedScheduleScreen';
import { reconnect } from '../features/offline/reconnect';
import { probe, useOnline } from '../lib/online';
import { clearSchedule, keepScheduleIf } from '../lib/savedSchedule';
import '../lib/sessionCleanup'; // 계정이 바뀌는 순간 이전 사람의 자료를 비우는 구독
import { LoadingScreen } from '../components/LoadingScreen';
import { colors } from '../theme';
import { useReduceMotion } from '../lib/motion';
import { showToast, tell } from '../components/Toast';

const SLOW_MS = 5000;
const Stack = createNativeStackNavigator();
const navRef = createNavigationContainerRef<any>();

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot },
};

// 저장된 일정은 teamId 를 받는 화면이라 라우트용으로 감싼다
const SavedSchedule = () => <SavedScheduleScreen />;
const LinkChecking = () => <LoadingScreen label="재설정 링크를 확인하고 있어요" />;
const TeamLoading = () => <LoadingScreen label="팀 일정을 불러오고 있어요" />;

export function RootNavigator() {
  const session = useAuthStore((s) => s.session);
  const authInitialized = useAuthStore((s) => s.initialized);
  // 비밀번호 재설정 링크로 세션이 선 상태 — 새 비밀번호를 정할 때까지 재설정 화면을 붙잡아 둔다
  const recovery = useAuthStore((s) => s.recovery);
  const notice = useAuthStore((s) => s.notice);
  const unreachable = useAuthStore((s) => s.unreachable);
  const online = useOnline((s) => s.online);

  const teamLoaded = useTeamStore((s) => s.loaded);
  const activeTeam = useTeamStore((s) => s.activeTeam);
  const membershipsFailed = useTeamStore((s) => s.membershipsFailed);
  const loadMemberships = useTeamStore((s) => s.loadMemberships);

  const onboardingLoaded = useOnboardingStore((s) => s.loaded);
  const onboardingSeen = useOnboardingStore((s) => s.seen);
  const checkOnboardingSeen = useOnboardingStore((s) => s.checkSeen);
  const markOnboardingSeen = useOnboardingStore((s) => s.markSeen);
  const askPermissions = useOnboardingStore((s) => s.askPermissions);
  const invite = usePendingInvite();

  useEffect(() => {
    checkOnboardingSeen();
  }, []);

  // 세션 객체가 아니라 user id 가 바뀔 때만 (토큰 갱신마다 다시 부르지 않게)
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    void keepScheduleIf((s) => s.userId === userId); // 다른 계정이 남긴 일정은 지운다
    loadMemberships();
    // 이미 허용한 알림만 조용히 등록한다. 기기 설정에서 켜고 돌아오면 그때 등록한다
    let done = false;
    const register = async () => { if (!done) done = await registerForPushNotifications(userId); };
    void register();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void register(); });
    return () => sub.remove();
  }, [userId]);

  // 로그인 확인이나 팀 목록부터 막혔다 — 로그인 화면이나 '팀 만들기'로 보내지 않고 연결 오류(71)를 보여 준다
  // 끊긴 것이 확인되면 서버 라이브러리가 스스로 다시 시도하는 동안(약 7초)에도 기다리지 않는다
  const waiting = !authInitialized || (!!session && !teamLoaded);
  const stuck = unreachable || (waiting && !online) || (!!session && !activeTeam && membershipsFailed);
  // 오래 걸리면 느린 것인지 끊긴 것인지 확인한다 — 답이 오면 느린 것이니 계속 기다린다
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => void probe(), SLOW_MS);
    return () => clearTimeout(t);
  }, [waiting]);
  // 연결이 돌아오면 누르지 않아도 멈춘 데부터 다시 불러온다
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) void reconnect();
    wasOnline.current = online;
  }, [online]);
  // 앱을 열었더니 로그아웃된 상태 — 앞사람의 일정을 기기에 남기지 않는다 (연결이 안 돼 모르는 것이면 둔다)
  useEffect(() => {
    if (authInitialized && !session && !unreachable) void clearSchedule();
  }, [authInitialized, session, unreachable]);

  // 푸시를 받거나 누르면 알림벨 목록·배지를 바로 새로 불러온다
  useEffect(() => {
    if (!userId) return;
    return subscribeToPushEvents(() => useNotificationsStore.getState().load());
  }, [userId]);

  // 다른 기기에서 팀장이 아니게 되거나 내보내지면 열려 있던 관리 화면을 닫고 알린다
  useEffect(() => onAccessLost((name, removed) => {
    if (navRef.current?.getRootState()?.index) navRef.current.dispatch(StackActions.popToTop());
    showToast({ message: removed ? `${name}에서 나오게 됐어요` : '이제 팀장이 아니에요. 관리 화면을 닫았어요', duration: 3500 });
  }), []);

  const [navReady, setNavReady] = useState(false);
  // 앞으로 들어가는 화면(회원가입·비밀번호 찾기·팀 설정)은 옆에서 밀려 들어오고, 상태 전환(로그인↔메인)은 페이드.
  // 로그인 성공 때는 LoginHandoff 하나만 움직인다.
  const still = useReduceMotion();
  const changing = useHandoff(s => s.active);
  const push = { animation: still ? 'fade' : 'ios_from_right' } as const;
  // Main 화면이 실제로 떠 있을 때만 (팀 로딩 중엔 TeamLoading 화면이라 이동할 곳이 없다)
  const inApp = !!session && !recovery && onboardingSeen && !askPermissions && !stuck && teamLoaded && !!activeTeam;
  usePushNavigation(navRef, navReady, inApp ? activeTeam.team.id : null);

  // 이미 팀이 있는 사람이 초대 링크를 눌렀다 — 코드를 채운 팀 참여 화면을 연다 (팀이 없으면 첫 화면이 곧 그 화면이다)
  useEffect(() => {
    if (inApp && invite && navReady && navRef.current?.getCurrentRoute()?.name !== 'JoinTeam') navRef.current?.navigate('JoinTeam');
  }, [inApp, invite, navReady]);
  // 로그인한 채로 만료된 메일 링크를 눌렀다 — 보여 줄 로그인 화면이 없으니 잠깐 알린다
  useEffect(() => {
    if (!inApp || !notice) return;
    tell(notice);
    useAuthStore.setState({ notice: null });
  }, [inApp, notice]);

  if ((!authInitialized && !stuck) || !onboardingLoaded) {
    return <LoadingScreen />;
  }

  const showLogin = !recovery && onboardingSeen && !stuck && !session;
  const login = (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: !changing }}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="EmailLogin" options={push} component={EmailLoginScreen} />
        <Stack.Screen name="SocialLogin" options={push} component={SocialLoginScreen} />
        <Stack.Screen name="SignUp" options={push} component={SignUpScreen} />
        <Stack.Screen name="ForgotPassword" options={push} component={ForgotPasswordScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
  return (
    <LoginHandoff showLogin={showLogin} login={login}>
    <NavigationContainer ref={navRef} theme={navTheme} onReady={() => setNavReady(true)}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: still || changing ? 'none' : 'fade' }}>
        {recovery === 'checking' ? (
          <Stack.Screen name="LinkChecking" component={LinkChecking} />
        ) : recovery ? (
          <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
        ) : !onboardingSeen ? (
          <Stack.Screen name="Onboarding">{() => <OnboardingScreen onDone={markOnboardingSeen} />}</Stack.Screen>
        ) : stuck ? (
          <>
            <Stack.Screen name="ConnectionError" component={ConnectionErrorScreen} />
            <Stack.Screen name="SavedSchedule" options={push} component={SavedSchedule} />
          </>
        ) : askPermissions ? (
          <Stack.Screen name="Permissions" component={PermissionsScreen} />
        ) : !teamLoaded ? ( // 처음 한 번만. 다시 불러올 때도 화면을 내리면 보던 곳을 잃고 홈부터 다시 열린다
          <Stack.Screen name="TeamLoading" component={TeamLoading} />
        ) : !activeTeam ? (
          <Stack.Screen name="TeamOnboarding" component={TeamStartScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainScreen} />
            <Stack.Screen name="TeamSettings" options={push} component={TeamSettingsScreen} />
            <Stack.Screen name="Members" options={push} component={MembersScreen} />
            <Stack.Screen name="JoinTeam" options={push} component={TeamStartScreen} listeners={{ beforeRemove: clearInvite }} />
            <Stack.Screen name="Region" options={push} component={RegionScreen} />
            <Stack.Screen name="Announcements" options={push} component={AnnouncementsScreen} />
            <Stack.Screen name="Announcement" options={push} component={AnnouncementScreen} />
            <Stack.Screen name="Roster" options={push} component={RosterScreen} />
            <Stack.Screen name="MatchDetail" options={push} component={MatchDetailScreen} />
            <Stack.Screen name="MatchForm" options={push} component={MatchFormScreen} />
            <Stack.Screen name="Booking" options={push} component={BookingScreen} />
            <Stack.Screen name="SettlementForm" options={push} component={SettlementFormScreen} />
            <Stack.Screen name="SettlementAccount" options={push} component={SettlementAccountScreen} />
            <Stack.Screen name="PastSettlements" options={push} component={PastSettlementsScreen} />
            <Stack.Screen name="Notifications" options={push} component={NotificationsScreen} />
            <Stack.Screen name="MyPage" options={push} component={MyPageScreen} />
            <Stack.Screen name="Records" options={push} component={RecordsScreen} />
            <Stack.Screen name="AppSettings" options={push} component={AppSettingsScreen} />
            <Stack.Screen name="Hiring" options={push} component={HiringScreen} />
            <Stack.Screen name="Applications" options={push} component={ApplicationsScreen} />
            {/* 서버가 준비되기 전에는 이름부터 없다 — 이동, 알림, 링크, 복원된 상태 어느 길로도 열리지 않는다 */}
            {openMatches.ready && (
              <>
                <Stack.Screen name="OpenMatch" options={push} component={OpenMatchScreen} />
                <Stack.Screen name="PublishMatch" options={push} component={PublishMatchScreen} />
              </>
            )}
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
    </LoginHandoff>
  );
}
